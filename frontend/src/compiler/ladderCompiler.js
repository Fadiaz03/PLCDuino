// ═══════════════════════════════════════════════════════════
// PLCDuino Compiler — Ladder → IR Transformation
//
// Walks the ladder project model and produces a structured
// Program IR suitable for code emission.
//
// Pipeline:  project  →  compile()  →  Program
// ═══════════════════════════════════════════════════════════

import {
  AddrType,
  AddressEntry,
  CondTrue,
  CondContact,
  CondAnd,
  CondOr,
  OutputInstr,
  OutputKind,
  CompiledRung,
  EmptyRung,
  ReadInputsPhase,
  ExecuteLogicPhase,
  WriteOutputsPhase,
  Program,
} from "@/compiler/compilerIR";
import {
  resolvePin,
  classifyAddress,
  getBoardMeta,
  timerPresetMs,
  counterPresetValue,
} from "@/compiler/runtimeModel";

// ═══════════════════════════════════════════════════════════
// PUBLIC: compile(project) → Program
// ═══════════════════════════════════════════════════════════

export function compile(project) {
  if (!project || !Array.isArray(project.rungs)) {
    return Program(
      { name: "(none)", board: "uno", boardLabel: "Arduino Uno", schemaVersion: 2, generatedAt: new Date().toISOString() },
      new Map(),
      { readInputs: ReadInputsPhase([]), executeLogic: ExecuteLogicPhase([]), writeOutputs: WriteOutputsPhase([]) },
      { warnings: ["No project data."], unsupported: [] }
    );
  }

  const board = project.boardTarget || "uno";
  const boardMeta = getBoardMeta(board);
  const diagnostics = { warnings: [], unsupported: [] };

  // ── 1. Build address table ───────────────────────────
  const addressTable = buildAddressTable(project, board, diagnostics);

  // ── 2. Compile rungs ─────────────────────────────────
  const compiledRungs = (project.rungs || []).map((rung) =>
    compileRung(rung, addressTable, diagnostics)
  );

  // ── 3. Build scan cycle phases ───────────────────────
  const readInputs = buildReadInputsPhase(addressTable);
  const executeLogic = ExecuteLogicPhase(compiledRungs);
  const writeOutputs = buildWriteOutputsPhase(addressTable);

  const scanCycle = { readInputs, executeLogic, writeOutputs };

  const meta = {
    name: project.name || "Untitled",
    description: project.description || "",
    board,
    boardLabel: boardMeta.label,
    schemaVersion: project.schemaVersion || 2,
    generatedAt: new Date().toISOString(),
  };

  return Program(meta, addressTable, scanCycle, diagnostics);
}

// ═══════════════════════════════════════════════════════════
// Address Table Builder
// ═══════════════════════════════════════════════════════════

function buildAddressTable(project, board, diagnostics) {
  const table = new Map();

  for (const rung of project.rungs || []) {
    if (!rung.cells) continue;
    for (const el of Object.values(rung.cells)) {
      const addr = (el.address || "").toUpperCase();
      if (!addr || addr.length < 2) continue;

      if (!table.has(addr)) {
        const addrType = classifyAddress(addr);
        if (!addrType) {
          diagnostics.warnings.push(`Unknown address prefix: ${addr}`);
          continue;
        }
        const resolved = resolvePin(addr, board);
        const entry = AddressEntry(addr, addrType, resolved?.pin ?? null);

        // Attach timer/counter params on first encounter
        if (addrType === AddrType.TIMER) {
          entry.timerPresetMs = timerPresetMs(el.params);
          entry.timerParams = { preset: el.params?.preset ?? 10, timeBase: el.params?.timeBase ?? 100 };
        }
        if (addrType === AddrType.COUNTER) {
          entry.counterPreset = counterPresetValue(el.params);
        }

        table.set(addr, entry);
      }

      // Track usage
      const entry = table.get(addr);
      if (!entry.usedInRungs.includes(rung.number)) {
        entry.usedInRungs.push(rung.number);
      }
    }
  }

  // Check pin range warnings
  for (const [addr, entry] of table) {
    if (
      (entry.type === AddrType.DIGITAL_IN || entry.type === AddrType.DIGITAL_OUT || entry.type === AddrType.ANALOG_IN) &&
      entry.pin === null
    ) {
      diagnostics.warnings.push(`${addr}: address exceeds ${board} pin range.`);
    }
  }

  return table;
}

// ═══════════════════════════════════════════════════════════
// Rung Compiler
// ═══════════════════════════════════════════════════════════

function compileRung(rung, addressTable, diagnostics) {
  const cells = rung.cells || {};
  const entries = Object.values(cells).filter((el) => el && el.type);

  if (entries.length === 0) {
    return EmptyRung(rung.number, rung.comment || "");
  }

  // Separate contacts from outputs
  const contacts = [];
  const outputEls = [];

  for (const el of entries) {
    const entry = {
      type: el.type,
      address: (el.address || "").toUpperCase(),
      col: el.col,
      row: el.row,
      params: el.params || {},
    };
    if (el.type === "NO" || el.type === "NC") {
      contacts.push(entry);
    } else {
      outputEls.push(entry);
    }
  }

  // Sort contacts: row ascending, then col ascending
  contacts.sort((a, b) => a.row - b.row || a.col - b.col);
  outputEls.sort((a, b) => a.col - b.col);

  // ── Build condition tree ──
  const hasBranches = (rung.branchConnections || []).length > 0;
  const condition = buildConditionTree(contacts, hasBranches);

  // ── Build output instructions ──
  const outputs = outputEls.map((el) => compileOutput(el, addressTable, diagnostics));

  return CompiledRung(rung.number, rung.comment || "", condition, outputs);
}

// ── Condition tree builder ────────────────────────────────

function buildConditionTree(contacts, hasBranches) {
  if (contacts.length === 0) return CondTrue();

  if (!hasBranches) {
    // Pure series: all contacts AND'd left-to-right
    return buildAndChain(contacts);
  }

  // Group contacts by row
  const byRow = new Map();
  for (const c of contacts) {
    const r = c.row;
    if (!byRow.has(r)) byRow.set(r, []);
    byRow.get(r).push(c);
  }

  const rows = [...byRow.keys()].sort((a, b) => a - b);

  // Each row is an AND chain; rows are OR'd together
  const rowConditions = rows.map((r) => {
    const rowContacts = byRow.get(r);
    return buildAndChain(rowContacts);
  });

  return buildOrChain(rowConditions);
}

function buildAndChain(contacts) {
  if (contacts.length === 0) return CondTrue();
  let node = contactToNode(contacts[0]);
  for (let i = 1; i < contacts.length; i++) {
    node = CondAnd(node, contactToNode(contacts[i]));
  }
  return node;
}

function buildOrChain(nodes) {
  if (nodes.length === 0) return CondTrue();
  if (nodes.length === 1) return nodes[0];
  let node = nodes[0];
  for (let i = 1; i < nodes.length; i++) {
    node = CondOr(node, nodes[i]);
  }
  return node;
}

function contactToNode(contact) {
  const inverted = contact.type === "NC";
  return CondContact(contact.address, inverted);
}

// ── Output instruction compiler ───────────────────────────

function compileOutput(el, addressTable, diagnostics) {
  const addr = el.address;

  switch (el.type) {
    case "COIL":
      return OutputInstr(OutputKind.COIL, addr);
    case "SET":
      return OutputInstr(OutputKind.SET, addr);
    case "RESET":
      return OutputInstr(OutputKind.RESET, addr);
    case "KEEP":
      return OutputInstr(OutputKind.KEEP, addr);
    case "TIMER": {
      const ms = timerPresetMs(el.params);
      return OutputInstr(OutputKind.TIMER_UPDATE, addr, { presetMs: ms });
    }
    case "COUNTER": {
      const pv = counterPresetValue(el.params);
      return OutputInstr(OutputKind.COUNTER_UPDATE, addr, { preset: pv });
    }
    default:
      diagnostics.unsupported.push(`Rung: instruction '${el.type}' at ${addr}`);
      return OutputInstr(OutputKind.UNSUPPORTED, addr, { originalType: el.type });
  }
}

// ═══════════════════════════════════════════════════════════
// Scan Phase Builders
// ═══════════════════════════════════════════════════════════

function buildReadInputsPhase(addressTable) {
  const reads = [];
  for (const [addr, entry] of addressTable) {
    if (entry.type === AddrType.DIGITAL_IN && entry.pin !== null) {
      reads.push({ address: addr, pin: entry.pin, fn: "digitalRead" });
    }
  }
  // Analog inputs
  for (const [addr, entry] of addressTable) {
    if (entry.type === AddrType.ANALOG_IN && entry.pin !== null) {
      reads.push({ address: addr, pin: entry.pin, fn: "analogRead" });
    }
  }
  return ReadInputsPhase(reads);
}

function buildWriteOutputsPhase(addressTable) {
  const writes = [];
  for (const [addr, entry] of addressTable) {
    if (entry.type === AddrType.DIGITAL_OUT && entry.pin !== null) {
      writes.push({ address: addr, pin: entry.pin, fn: "digitalWrite" });
    }
  }
  return WriteOutputsPhase(writes);
}
