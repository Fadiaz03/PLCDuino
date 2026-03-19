// ═══════════════════════════════════════════════════════════
// PLCDuino Compiler — Arduino C++ Emitter
//
// Transforms the compiler IR (Program) into Arduino C++
// source text. Produces three outputs:
//   1. Main sketch (.ino)
//   2. Runtime header (plcduino_runtime.h)
//   3. Diagnostics / notes (text)
//
// The emitter is purely functional: Program → string.
// ═══════════════════════════════════════════════════════════

import { CondKind, OutputKind, AddrType } from "@/compiler/compilerIR";

const HR = (ch, n = 56) => ch.repeat(n);
const pad = (n) => (n > 0 ? " ".repeat(n) : " ");
const escC = (s) => (s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');

// ═══════════════════════════════════════════════════════════
// 1. MAIN SKETCH
// ═══════════════════════════════════════════════════════════

export function emitSketch(program) {
  const { meta, addressTable, scanCycle, diagnostics } = program;
  const date = meta.generatedAt.split("T")[0];
  const hasTimers = hasType(addressTable, AddrType.TIMER);
  const hasCounters = hasType(addressTable, AddrType.COUNTER);
  const hasTimersOrCounters = hasTimers || hasCounters;

  let s = "";

  // ── File header ──
  s += `// ${HR("=")}\n`;
  s += `// PLCDuino — Generated Arduino Sketch\n`;
  s += `// Project : ${meta.name}\n`;
  if (meta.description) s += `// Desc    : ${meta.description}\n`;
  s += `// Board   : ${meta.boardLabel}\n`;
  s += `// Date    : ${date}\n`;
  s += `// Schema  : v${meta.schemaVersion}\n`;
  s += `// ${HR("=")}\n`;
  s += `//\n`;
  s += `// NOTE: This is generated code. Verify pin assignments\n`;
  s += `// and timing constants before uploading to hardware.\n`;

  if (diagnostics.warnings.length > 0) {
    s += `//\n`;
    for (const w of diagnostics.warnings) {
      s += `// WARNING: ${w}\n`;
    }
  }
  s += `\n`;

  // ── Includes ──
  s += `#include <Arduino.h>\n`;
  if (hasTimersOrCounters) {
    s += `#include "plcduino_runtime.h"\n`;
  }
  s += `\n`;

  // ── Pin constants ──
  s += emitPinConstants(addressTable);

  // ── State variables ──
  s += emitStateVariables(addressTable);

  // ── Scan bookkeeping ──
  s += `// ${HR("─")}\n`;
  s += `unsigned long _scanCount = 0;\n`;
  if (hasTimersOrCounters) {
    s += `unsigned long _now = 0;\n`;
  }
  s += `\n`;

  // ── setup() ──
  s += emitSetup(program);

  // ── loop() ──
  s += emitLoop(program);

  return s;
}

// ── Pin constants ──────────────────────────────────────────

function emitPinConstants(table) {
  let s = "";
  const digitals = getByType(table, AddrType.DIGITAL_IN);
  const outputs = getByType(table, AddrType.DIGITAL_OUT);
  const analogs = getByType(table, AddrType.ANALOG_IN);

  if (digitals.length + outputs.length + analogs.length === 0) return "";

  s += `// ${HR("─")} Pin Configuration\n`;
  if (digitals.length > 0) {
    s += `// Digital Inputs (X)\n`;
    for (const [addr, e] of digitals) {
      s += `const uint8_t PIN_${addr} = ${e.pin};`;
      s += `${pad(20 - addr.length)}// Rungs ${e.usedInRungs.join(", ")}\n`;
    }
  }
  if (outputs.length > 0) {
    s += `// Digital Outputs (Y)\n`;
    for (const [addr, e] of outputs) {
      s += `const uint8_t PIN_${addr} = ${e.pin};`;
      s += `${pad(20 - addr.length)}// Rungs ${e.usedInRungs.join(", ")}\n`;
    }
  }
  if (analogs.length > 0) {
    s += `// Analog Inputs (A)\n`;
    for (const [addr, e] of analogs) {
      s += `const uint8_t PIN_${addr} = ${e.pin};`;
      s += `${pad(20 - addr.length)}// Rungs ${e.usedInRungs.join(", ")}\n`;
    }
  }
  s += `\n`;
  return s;
}

// ── State variables ───────────────────────────────────────

function emitStateVariables(table) {
  let s = `// ${HR("─")} State Variables\n`;

  for (const [addr] of getByType(table, AddrType.DIGITAL_IN)) {
    s += `bool ${v(addr)} = false;\n`;
  }
  for (const [addr] of getByType(table, AddrType.DIGITAL_OUT)) {
    s += `bool ${v(addr)} = false;\n`;
  }

  const relays = getByType(table, AddrType.RELAY);
  if (relays.length > 0) {
    s += `// Internal Relays (M)\n`;
    for (const [addr] of relays) s += `bool ${v(addr)} = false;\n`;
  }

  const timers = getByType(table, AddrType.TIMER);
  if (timers.length > 0) {
    s += `// Timers (TON)\n`;
    for (const [addr, e] of timers) {
      s += `PLCTimer ${v(addr)};  // PT=${e.timerParams?.preset ?? "?"} × ${e.timerParams?.timeBase ?? "?"}ms = ${e.timerPresetMs ?? "?"}ms\n`;
    }
  }

  const counters = getByType(table, AddrType.COUNTER);
  if (counters.length > 0) {
    s += `// Counters (CTU)\n`;
    for (const [addr, e] of counters) {
      s += `PLCCounter ${v(addr)};  // PV=${e.counterPreset ?? "?"}\n`;
    }
  }

  const analogs = getByType(table, AddrType.ANALOG_IN);
  if (analogs.length > 0) {
    s += `// Analog Inputs\n`;
    for (const [addr] of analogs) {
      s += `int ${v(addr)} = 0;  // 0-1023\n`;
    }
  }

  const regs = getByType(table, AddrType.REGISTER);
  if (regs.length > 0) {
    s += `// Data Registers\n`;
    for (const [addr] of regs) {
      s += `int16_t ${v(addr)} = 0;\n`;
    }
  }

  s += `\n`;
  return s;
}

// ── setup() ───────────────────────────────────────────────

function emitSetup(program) {
  const { meta, addressTable } = program;
  const timers = getByType(addressTable, AddrType.TIMER);
  const counters = getByType(addressTable, AddrType.COUNTER);

  let s = `// ${HR("─")}\n`;
  s += `void setup() {\n`;
  s += `  Serial.begin(9600);\n`;
  s += `  Serial.println(F("PLCDuino: ${escC(meta.name)}"));\n\n`;

  // Configure pins
  for (const [addr, e] of getByType(addressTable, AddrType.DIGITAL_IN)) {
    s += `  pinMode(PIN_${addr}, INPUT);${pad(16 - addr.length)}// ${addr} → D${e.pin}\n`;
  }
  for (const [addr, e] of getByType(addressTable, AddrType.DIGITAL_OUT)) {
    s += `  pinMode(PIN_${addr}, OUTPUT);${pad(15 - addr.length)}// ${addr} → D${e.pin}\n`;
  }

  // Initialize timers
  if (timers.length > 0) {
    s += `\n  // Timer presets\n`;
    for (const [addr, e] of timers) {
      s += `  ${v(addr)}.preset = ${e.timerPresetMs ?? 1000};  // ms\n`;
    }
  }

  // Initialize counters
  if (counters.length > 0) {
    s += `\n  // Counter presets\n`;
    for (const [addr, e] of counters) {
      s += `  ${v(addr)}.preset = ${e.counterPreset ?? 10};\n`;
    }
  }

  s += `}\n\n`;
  return s;
}

// ── loop() ────────────────────────────────────────────────

function emitLoop(program) {
  const { addressTable, scanCycle } = program;
  const hasTimers = hasType(addressTable, AddrType.TIMER);
  const hasCounters = hasType(addressTable, AddrType.COUNTER);

  let s = `// ${HR("─")}\n`;
  s += `void loop() {\n`;

  if (hasTimers || hasCounters) {
    s += `  _now = millis();\n\n`;
  }

  // Phase 1: Read Inputs
  const reads = scanCycle.readInputs.reads;
  if (reads.length > 0) {
    s += `  // ── READ INPUTS ${HR("─", 38)}\n`;
    for (const r of reads) {
      s += `  ${v(r.address)} = ${r.fn}(PIN_${r.address});\n`;
    }
    s += `\n`;
  }

  // Phase 2: Execute Logic
  s += `  // ── LADDER LOGIC ${HR("─", 38)}\n\n`;
  for (const rung of scanCycle.executeLogic.rungs) {
    s += emitRung(rung);
  }

  // Phase 3: Write Outputs
  const writes = scanCycle.writeOutputs.writes;
  if (writes.length > 0) {
    s += `  // ── WRITE OUTPUTS ${HR("─", 37)}\n`;
    for (const w of writes) {
      s += `  ${w.fn}(PIN_${w.address}, ${v(w.address)});\n`;
    }
    s += `\n`;
  }

  // Scan end
  s += `  // ── SCAN END ${HR("─", 41)}\n`;
  s += `  _scanCount++;\n`;
  s += `  delay(10);  // ~100 Hz scan rate\n`;
  s += `}\n`;

  return s;
}

// ── Single rung emitter ───────────────────────────────────

function emitRung(rung) {
  let s = "";

  s += `  // Rung ${String(rung.number).padStart(3, "0")}`;
  if (rung.comment) s += `: ${rung.comment}`;
  s += `\n`;

  if (rung.isEmpty) {
    s += `  // (empty)\n\n`;
    return s;
  }

  // Emit ASCII diagram as comment
  s += emitAsciiDiagram(rung);

  // Emit condition variable
  const condExpr = emitCondition(rung.condition);

  // Emit output instructions
  for (const out of rung.outputs) {
    s += emitOutputInstruction(out, condExpr);
  }

  s += `\n`;
  return s;
}

// ── Condition tree → C++ expression ───────────────────────

function emitCondition(node) {
  switch (node.kind) {
    case CondKind.TRUE:
      return "true";
    case CondKind.CONTACT:
      return emitContactExpr(node);
    case CondKind.AND: {
      const l = emitCondition(node.left);
      const r = emitCondition(node.right);
      return `${wrapIfOr(node.left, l)} && ${wrapIfOr(node.right, r)}`;
    }
    case CondKind.OR: {
      const l = emitCondition(node.left);
      const r = emitCondition(node.right);
      return `${l} || ${r}`;
    }
    default:
      return "/* unknown condition */";
  }
}

/** Wrap in parens if the child is an OR (for correct precedence in AND context). */
function wrapIfOr(node, expr) {
  return node.kind === CondKind.OR ? `(${expr})` : expr;
}

function emitContactExpr(node) {
  const addr = node.address;
  const prefix = addr.charAt(0);

  // Timer/counter contacts read the .done flag
  if (prefix === "T" || prefix === "C") {
    const base = v(addr);
    return node.inverted ? `!${base}.done` : `${base}.done`;
  }

  const varName = v(addr);
  return node.inverted ? `!${varName}` : varName;
}

// ── Output instruction → C++ statement ────────────────────

function emitOutputInstruction(out, condExpr) {
  const addr = v(out.address);

  switch (out.kind) {
    case OutputKind.COIL:
      return `  ${addr} = ${condExpr};\n`;

    case OutputKind.SET:
      return `  if (${condExpr}) ${addr} = true;   // SET latch\n`;

    case OutputKind.RESET:
      return `  if (${condExpr}) ${addr} = false;  // RESET unlatch\n`;

    case OutputKind.KEEP:
      return (
        `  // KEEP — toggle on condition (add edge detection for production)\n` +
        `  // TODO: replace with rising-edge guarded toggle\n` +
        `  if (${condExpr}) ${addr} = !${addr};\n`
      );

    case OutputKind.TIMER_UPDATE:
      return `  ${addr}.update(${condExpr}, _now);\n`;

    case OutputKind.COUNTER_UPDATE:
      return `  ${addr}.update(${condExpr});\n`;

    case OutputKind.UNSUPPORTED:
      return `  // TODO: unsupported instruction '${out.params.originalType}' at ${out.address}\n`;

    default:
      return `  // unknown output kind: ${out.kind}\n`;
  }
}

// ── ASCII mini-diagram ────────────────────────────────────

function emitAsciiDiagram(rung) {
  // Reconstruct a compact ASCII ladder comment from the IR
  const { condition, outputs } = rung;

  // Collect leaf contacts from condition tree
  const contacts = [];
  collectContacts(condition, contacts);

  if (contacts.length === 0 && outputs.length === 0) return "";

  // Build output symbols
  const outSyms = outputs.map((o) => {
    switch (o.kind) {
      case OutputKind.COIL:           return `( ${o.address} )`;
      case OutputKind.SET:            return `[S ${o.address}]`;
      case OutputKind.RESET:          return `[R ${o.address}]`;
      case OutputKind.KEEP:           return `[K ${o.address}]`;
      case OutputKind.TIMER_UPDATE:   return `[TON ${o.address}]`;
      case OutputKind.COUNTER_UPDATE: return `[CTU ${o.address}]`;
      default:                        return `(${o.address})`;
    }
  }).join(" ");

  // Simple flat rendering: show the condition expression symbolically
  const condStr = contacts.map((c) =>
    c.inverted ? `|/${c.address}|` : `|${c.address}|`
  ).join("──");

  let s = `  //   ${condStr}──${outSyms}\n`;

  // If the condition has OR nodes, indicate branches
  if (hasOrNode(condition)) {
    s += `  //   (parallel branch — see OR expression below)\n`;
  }

  return s;
}

function collectContacts(node, out) {
  if (!node) return;
  if (node.kind === CondKind.CONTACT) { out.push(node); return; }
  if (node.left) collectContacts(node.left, out);
  if (node.right) collectContacts(node.right, out);
}

function hasOrNode(node) {
  if (!node) return false;
  if (node.kind === CondKind.OR) return true;
  return hasOrNode(node.left) || hasOrNode(node.right);
}

// ═══════════════════════════════════════════════════════════
// 2. RUNTIME HEADER
// ═══════════════════════════════════════════════════════════

export function emitRuntimeHeader(program) {
  const { addressTable } = program;
  const hasTimers = hasType(addressTable, AddrType.TIMER);
  const hasCounters = hasType(addressTable, AddrType.COUNTER);

  let s = "";
  s += `// ${HR("=")}\n`;
  s += `// plcduino_runtime.h\n`;
  s += `// PLCDuino Runtime — Timer & Counter Structures\n`;
  s += `// ${HR("=")}\n`;
  s += `//\n`;
  s += `// Include alongside your main .ino sketch.\n`;
  s += `// These structs emulate PLC timer/counter behavior\n`;
  s += `// using Arduino millis()-based non-blocking timing.\n`;
  s += `//\n\n`;
  s += `#ifndef PLCDUINO_RUNTIME_H\n`;
  s += `#define PLCDUINO_RUNTIME_H\n\n`;
  s += `#include <Arduino.h>\n\n`;

  if (hasTimers) {
    s += `// ${HR("─")} PLCTimer (TON — On-Delay Timer)\n`;
    s += `//\n`;
    s += `// enable HIGH → timer starts counting via millis().\n`;
    s += `// elapsed >= preset → done = true.\n`;
    s += `// enable LOW → reset.\n`;
    s += `//\n`;
    s += `struct PLCTimer {\n`;
    s += `  unsigned long preset;     // target ms\n`;
    s += `  unsigned long elapsed;    // current ms\n`;
    s += `  unsigned long startTime;  // millis() at start\n`;
    s += `  bool running;\n`;
    s += `  bool done;\n`;
    s += `\n`;
    s += `  PLCTimer() : preset(0), elapsed(0), startTime(0),\n`;
    s += `              running(false), done(false) {}\n`;
    s += `\n`;
    s += `  void update(bool enable, unsigned long now) {\n`;
    s += `    if (enable) {\n`;
    s += `      if (!running) { startTime = now; running = true; }\n`;
    s += `      elapsed = now - startTime;\n`;
    s += `      if (elapsed >= preset) { done = true; elapsed = preset; }\n`;
    s += `    } else {\n`;
    s += `      running = false; elapsed = 0; done = false;\n`;
    s += `    }\n`;
    s += `  }\n`;
    s += `\n`;
    s += `  void reset() { elapsed = 0; running = false; done = false; }\n`;
    s += `};\n\n`;
  }

  if (hasCounters) {
    s += `// ${HR("─")} PLCCounter (CTU — Count Up)\n`;
    s += `//\n`;
    s += `// Rising edge on input → value++.\n`;
    s += `// value >= preset → done = true.\n`;
    s += `//\n`;
    s += `struct PLCCounter {\n`;
    s += `  int value;\n`;
    s += `  int preset;\n`;
    s += `  bool done;\n`;
    s += `  bool prevInput;\n`;
    s += `\n`;
    s += `  PLCCounter() : value(0), preset(0),\n`;
    s += `                done(false), prevInput(false) {}\n`;
    s += `\n`;
    s += `  void update(bool input) {\n`;
    s += `    if (input && !prevInput) {  // rising edge\n`;
    s += `      value++;\n`;
    s += `      if (value >= preset) done = true;\n`;
    s += `    }\n`;
    s += `    prevInput = input;\n`;
    s += `  }\n`;
    s += `\n`;
    s += `  void reset() { value = 0; done = false; }\n`;
    s += `};\n\n`;
  }

  if (!hasTimers && !hasCounters) {
    s += `// No timers or counters in this project.\n`;
    s += `// Header included for forward compatibility.\n\n`;
  }

  s += `#endif // PLCDUINO_RUNTIME_H\n`;
  return s;
}

// ═══════════════════════════════════════════════════════════
// 3. DIAGNOSTICS / NOTES
// ═══════════════════════════════════════════════════════════

export function emitDiagnostics(program) {
  const { meta, addressTable, scanCycle, diagnostics } = program;

  let s = "";
  s += `PLCDuino Compiler Output — Diagnostics\n`;
  s += `${HR("─", 50)}\n\n`;

  // Address summary
  s += `ADDRESS TABLE\n`;
  const types = [
    [AddrType.DIGITAL_IN,  "Digital Inputs  (X)"],
    [AddrType.DIGITAL_OUT, "Digital Outputs (Y)"],
    [AddrType.ANALOG_IN,   "Analog Inputs   (A)"],
    [AddrType.RELAY,       "Internal Relays (M)"],
    [AddrType.TIMER,       "Timers          (T)"],
    [AddrType.COUNTER,     "Counters        (C)"],
    [AddrType.REGISTER,    "Data Registers  (D)"],
  ];
  for (const [type, label] of types) {
    const entries = getByType(addressTable, type);
    s += `  ${label}:  ${entries.length} used`;
    if (entries.length > 0) {
      s += `  [${entries.map(([a]) => a).join(", ")}]`;
    }
    s += `\n`;
  }
  s += `\n`;

  // Board + pin map
  s += `BOARD: ${meta.boardLabel}\n`;
  const allReads = scanCycle.readInputs.reads;
  const allWrites = scanCycle.writeOutputs.writes;
  if (allReads.length > 0 || allWrites.length > 0) {
    s += `PIN ASSIGNMENTS\n`;
    for (const r of allReads)  s += `  ${r.address}  →  ${typeof r.pin === "string" ? r.pin : "D" + r.pin}  (${r.fn})\n`;
    for (const w of allWrites) s += `  ${w.address}  →  D${w.pin}  (${w.fn})\n`;
  }
  s += `\n`;

  // Rung summary
  const allRungs = scanCycle.executeLogic.rungs;
  const nonEmpty = allRungs.filter((r) => !r.isEmpty);
  const withOr = allRungs.filter((r) => hasOrNode(r.condition));
  s += `COMPILATION SUMMARY\n`;
  s += `  Total rungs compiled:  ${allRungs.length}\n`;
  s += `  With logic:            ${nonEmpty.length}\n`;
  s += `  Empty:                 ${allRungs.length - nonEmpty.length}\n`;
  s += `  With parallel (OR):    ${withOr.length}\n`;
  s += `\n`;

  // Instruction coverage
  s += `INSTRUCTION TRANSLATION\n`;
  const instrMap = [
    ["NO",      "CondContact(inverted=false)",  true],
    ["NC",      "CondContact(inverted=true)",   true],
    ["COIL",    "OutputInstr(COIL)",            true],
    ["SET",     "OutputInstr(SET)",             true],
    ["RESET",   "OutputInstr(RESET)",           true],
    ["KEEP",    "OutputInstr(KEEP)",            true],
    ["TIMER",   "OutputInstr(TIMER_UPDATE)",    true],
    ["COUNTER", "OutputInstr(COUNTER_UPDATE)",  true],
  ];
  for (const [name, irName, ok] of instrMap) {
    s += `  ${ok ? "✓" : "✗"} ${name.padEnd(10)} → ${irName}\n`;
  }
  s += `\n`;

  // Compiler warnings
  if (diagnostics.warnings.length > 0) {
    s += `WARNINGS\n`;
    for (const w of diagnostics.warnings) s += `  ⚠ ${w}\n`;
    s += `\n`;
  }
  if (diagnostics.unsupported.length > 0) {
    s += `UNSUPPORTED\n`;
    for (const u of diagnostics.unsupported) s += `  ✗ ${u}\n`;
    s += `\n`;
  }

  // Scan cycle structure
  s += `SCAN CYCLE STRUCTURE\n`;
  s += `  1. Read Inputs     (${allReads.length} reads)\n`;
  s += `  2. Execute Logic   (${allRungs.length} rungs)\n`;
  s += `  3. Write Outputs   (${allWrites.length} writes)\n`;
  s += `  4. Scan End        (increment counter, delay 10ms)\n`;
  s += `\n`;

  // Future
  s += `FUTURE PHASES\n`;
  s += `  • Full compilable output with hardware-verified pin maps\n`;
  s += `  • TOF (Off-Delay) and TP (Pulse) timer types\n`;
  s += `  • Arithmetic / comparison / data movement blocks\n`;
  s += `  • Web Serial flashing from browser\n`;
  s += `  • Serial monitor integration\n`;
  s += `  • Nested parallel branches\n`;
  s += `  • Multiple program pages (subroutines)\n`;

  return s;
}

// ═══════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════

/** Address → C variable name (lowercase). */
function v(addr) {
  return (addr || "x0").toLowerCase();
}

function hasType(table, type) {
  for (const [, e] of table) { if (e.type === type) return true; }
  return false;
}

function getByType(table, type) {
  return [...table.entries()].filter(([, e]) => e.type === type);
}
