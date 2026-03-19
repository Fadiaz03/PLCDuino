// ═══════════════════════════════════════════════════════════
// PLCDuino — Arduino Code Generator (v2)
// Generates realistic Arduino C++ from ladder diagram data.
//
// Architecture:
//   1. analyze()     → intermediate representation (IR)
//   2. generateXxx() → string output per file/section
//
// The IR decouples diagram structure from code rendering,
// so a future full-compiler pass can reuse the same analysis.
// ═══════════════════════════════════════════════════════════

import { BOARD_TARGETS } from "@/lib/projectSchema";

// ── Pin mapping by board ──────────────────────────────────

const BOARD_PIN_MAPS = {
  uno: {
    inputStart: 2,   inputCount: 8,   // D2-D9
    outputStart: 10,  outputCount: 4,   // D10-D13
    analogStart: 0,   analogCount: 6,   // A0-A5
  },
  mega: {
    inputStart: 22,  inputCount: 16,  // D22-D37
    outputStart: 38,  outputCount: 16,  // D38-D53
    analogStart: 0,   analogCount: 16,  // A0-A15
  },
  nano: {
    inputStart: 2,   inputCount: 8,
    outputStart: 10,  outputCount: 4,
    analogStart: 0,   analogCount: 8,
  },
  leonardo: {
    inputStart: 2,   inputCount: 10,
    outputStart: 12,  outputCount: 8,
    analogStart: 0,   analogCount: 12,
  },
};

function getPinMap(boardTarget) {
  return BOARD_PIN_MAPS[boardTarget] || BOARD_PIN_MAPS.uno;
}

function arduinoPin(address, pinMap) {
  const prefix = address.charAt(0).toUpperCase();
  const num = parseInt(address.substring(1), 10);
  if (prefix === "X") return pinMap.inputStart + num;
  if (prefix === "Y") return pinMap.outputStart + num;
  if (prefix === "A") return `A${pinMap.analogStart + num}`;
  return null;
}

// ── Intermediate Analysis ─────────────────────────────────

function analyzeProject(project) {
  const inputs = new Map();      // addr → { pin, usedIn: [rungNums] }
  const outputs = new Map();
  const analogs = new Map();
  const memory = new Set();
  const timers = new Map();      // addr → { preset, timeBase, usedIn }
  const counters = new Map();    // addr → { preset, usedIn }
  const dataRegs = new Set();
  const unsupported = [];
  const pinMap = getPinMap(project.boardTarget || "uno");

  for (const rung of project.rungs || []) {
    if (!rung.cells) continue;
    for (const el of Object.values(rung.cells)) {
      const addr = (el.address || "").toUpperCase();
      if (!addr) continue;
      const prefix = addr.charAt(0);

      if (prefix === "X") {
        if (!inputs.has(addr)) inputs.set(addr, { pin: arduinoPin(addr, pinMap), usedIn: [] });
        inputs.get(addr).usedIn.push(rung.number);
      } else if (prefix === "Y") {
        if (!outputs.has(addr)) outputs.set(addr, { pin: arduinoPin(addr, pinMap), usedIn: [] });
        outputs.get(addr).usedIn.push(rung.number);
      } else if (prefix === "A") {
        if (!analogs.has(addr)) analogs.set(addr, { pin: arduinoPin(addr, pinMap), usedIn: [] });
        analogs.get(addr).usedIn.push(rung.number);
      } else if (prefix === "M") {
        memory.add(addr);
      } else if (prefix === "T") {
        if (!timers.has(addr)) {
          const p = el.params || {};
          timers.set(addr, { preset: p.preset || 10, timeBase: p.timeBase || 100, usedIn: [] });
        }
        timers.get(addr).usedIn.push(rung.number);
      } else if (prefix === "C") {
        if (!counters.has(addr)) {
          const p = el.params || {};
          counters.set(addr, { preset: p.preset || 10, usedIn: [] });
        }
        counters.get(addr).usedIn.push(rung.number);
      } else if (prefix === "D") {
        dataRegs.add(addr);
      }
    }
  }

  const rungAnalyses = (project.rungs || []).map((rung) => analyzeRung(rung));

  return {
    inputs: sortedMap(inputs),
    outputs: sortedMap(outputs),
    analogs: sortedMap(analogs),
    memory: [...memory].sort(),
    timers: sortedMap(timers),
    counters: sortedMap(counters),
    dataRegs: [...dataRegs].sort(),
    unsupported,
    rungAnalyses,
    pinMap,
    board: project.boardTarget || "uno",
    boardLabel: (BOARD_TARGETS[project.boardTarget] || BOARD_TARGETS.uno).label,
  };
}

function sortedMap(map) {
  return new Map([...map.entries()].sort((a, b) => a[0].localeCompare(b[0])));
}

/** Analyze a single rung into contacts / outputs / branch info. */
function analyzeRung(rung) {
  const cells = rung.cells || {};
  const contacts = [];   // { type, address, col, row }
  const outputEls = [];  // { type, address, col, row, params }

  for (const el of Object.values(cells)) {
    if (!el || !el.type) continue;
    const entry = { type: el.type, address: (el.address || "").toUpperCase(), col: el.col, row: el.row, params: el.params || {} };
    if (["NO", "NC"].includes(el.type)) {
      contacts.push(entry);
    } else {
      outputEls.push(entry);
    }
  }

  // Sort contacts by row then col for correct series/parallel ordering
  contacts.sort((a, b) => a.row - b.row || a.col - b.col);
  outputEls.sort((a, b) => a.col - b.col);

  const hasBranches = (rung.branchConnections || []).length > 0;

  return {
    number: rung.number,
    comment: rung.comment || "",
    contacts,
    outputEls,
    hasBranches,
    branchConnections: rung.branchConnections || [],
    isEmpty: contacts.length === 0 && outputEls.length === 0,
  };
}

// ── Condition expression builder ──────────────────────────

function contactExpr(c) {
  const v = c.address.toLowerCase();
  // Timer done contact
  if (c.address.charAt(0) === "T") {
    return c.type === "NC" ? `!${v}.done` : `${v}.done`;
  }
  // Counter done contact
  if (c.address.charAt(0) === "C") {
    return c.type === "NC" ? `!${v}.done` : `${v}.done`;
  }
  // Memory relay
  if (c.address.charAt(0) === "M") {
    return c.type === "NC" ? `!${v}` : v;
  }
  return c.type === "NC" ? `!${v}` : v;
}

function buildCondition(ra) {
  const { contacts, hasBranches } = ra;
  if (contacts.length === 0) return "true";

  if (!hasBranches) {
    // Pure series: all contacts AND'd
    return contacts.map(contactExpr).join(" && ");
  }

  // Split by row: row 0 = main path, rows > 0 = branches
  const byRow = {};
  for (const c of contacts) {
    const r = c.row;
    if (!byRow[r]) byRow[r] = [];
    byRow[r].push(c);
  }

  const paths = Object.keys(byRow)
    .sort((a, b) => +a - +b)
    .map((r) => {
      const rowContacts = byRow[r];
      if (rowContacts.length === 1) return contactExpr(rowContacts[0]);
      return `(${rowContacts.map(contactExpr).join(" && ")})`;
    });

  if (paths.length === 1) return paths[0];
  return paths.join(" || ");
}

// ── ASCII mini-diagram in comments ────────────────────────

function rungAsciiComment(ra) {
  const { contacts, outputEls, hasBranches } = ra;
  if (contacts.length === 0 && outputEls.length === 0) return "";

  const mainContacts = contacts.filter((c) => c.row === 0);
  const branchContacts = contacts.filter((c) => c.row > 0);

  let line = "  //   ";

  for (const c of mainContacts) {
    const sym = c.type === "NC" ? `|/${c.address}|` : `|${c.address}|`;
    line += `${sym}--`;
  }

  // Add output
  for (const o of outputEls) {
    if (o.type === "COIL") line += `( ${o.address} )`;
    else if (o.type === "SET") line += `[S ${o.address}]`;
    else if (o.type === "RESET") line += `[R ${o.address}]`;
    else if (o.type === "KEEP") line += `[K ${o.address}]`;
    else if (o.type === "TIMER") line += `[TON ${o.address}]`;
    else if (o.type === "COUNTER") line += `[CTU ${o.address}]`;
    else line += `(${o.address})`;
  }

  let result = line + "\n";

  if (hasBranches && branchContacts.length > 0) {
    // Group by row
    const byRow = {};
    for (const c of branchContacts) {
      if (!byRow[c.row]) byRow[c.row] = [];
      byRow[c.row].push(c);
    }
    for (const row of Object.keys(byRow).sort((a, b) => +a - +b)) {
      let br = "  //   ";
      for (const c of byRow[row]) {
        const sym = c.type === "NC" ? `|/${c.address}|` : `|${c.address}|`;
        br += `${sym}--`;
      }
      br += "┘";
      result += br + "\n";
    }
  }

  return result;
}

// ═══════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════

/**
 * Generate the main Arduino .ino sketch.
 */
export function generateMainSketch(project) {
  if (!project || !project.rungs) return "// No project loaded\n";

  const ir = analyzeProject(project);
  const { inputs, outputs, analogs, memory, timers, counters, dataRegs, rungAnalyses, boardLabel } = ir;
  const now = new Date().toISOString().split("T")[0];

  let s = "";

  // ── Header ──
  s += `// ${"=".repeat(56)}\n`;
  s += `// PLCDuino — Generated Arduino Sketch\n`;
  s += `// Project : ${project.name}\n`;
  if (project.description) s += `// Desc    : ${project.description}\n`;
  s += `// Board   : ${boardLabel}\n`;
  s += `// Date    : ${now}\n`;
  s += `// Schema  : v${project.schemaVersion || 2}\n`;
  s += `// ${"=".repeat(56)}\n`;
  s += `//\n`;
  s += `// NOTE: This is a preview sketch. Verify pin assignments\n`;
  s += `// and timing constants before uploading to hardware.\n`;
  s += `//\n\n`;

  // ── Includes ──
  s += `#include <Arduino.h>\n`;
  if (timers.size > 0 || counters.size > 0) {
    s += `#include "plcduino_runtime.h"  // Timer & Counter structs\n`;
  }
  s += `\n`;

  // ── Pin Configuration ──
  s += `// ── Pin Configuration ──────────────────────────────────\n`;
  if (inputs.size > 0) {
    s += `// Digital Inputs (X)\n`;
    for (const [addr, info] of inputs) {
      s += `const uint8_t PIN_${addr} = ${info.pin};`;
      s += `${pad(20 - addr.length)}// ${addr} → Rungs ${info.usedIn.join(", ")}\n`;
    }
  }
  if (outputs.size > 0) {
    s += `// Digital Outputs (Y)\n`;
    for (const [addr, info] of outputs) {
      s += `const uint8_t PIN_${addr} = ${info.pin};`;
      s += `${pad(20 - addr.length)}// ${addr} → Rungs ${info.usedIn.join(", ")}\n`;
    }
  }
  if (analogs.size > 0) {
    s += `// Analog Inputs (A)\n`;
    for (const [addr, info] of analogs) {
      s += `const uint8_t PIN_${addr} = ${info.pin};`;
      s += `${pad(20 - addr.length)}// ${addr}\n`;
    }
  }
  s += `\n`;

  // ── State Variables ──
  s += `// ── State Variables ────────────────────────────────────\n`;
  if (inputs.size > 0) {
    for (const [addr] of inputs) s += `bool ${addr.toLowerCase()} = false;\n`;
  }
  if (outputs.size > 0) {
    for (const [addr] of outputs) s += `bool ${addr.toLowerCase()} = false;\n`;
  }
  if (memory.length > 0) {
    s += `\n// Internal Relays (M)\n`;
    for (const addr of memory) s += `bool ${addr.toLowerCase()} = false;\n`;
  }
  s += `\n`;

  // ── Timers ──
  if (timers.size > 0) {
    s += `// ── Timers (TON — On-Delay) ────────────────────────\n`;
    for (const [addr, info] of timers) {
      const ms = info.preset * info.timeBase;
      s += `PLCTimer ${addr.toLowerCase()};  // PT=${info.preset} × ${info.timeBase}ms = ${ms}ms\n`;
    }
    s += `\n`;
  }

  // ── Counters ──
  if (counters.size > 0) {
    s += `// ── Counters (CTU — Count Up) ──────────────────────\n`;
    for (const [addr, info] of counters) {
      s += `PLCCounter ${addr.toLowerCase()};  // PV=${info.preset}\n`;
    }
    s += `\n`;
  }

  // ── Data Registers ──
  if (dataRegs.length > 0) {
    s += `// ── Data Registers ─────────────────────────────────\n`;
    for (const addr of dataRegs) {
      s += `int16_t ${addr.toLowerCase()} = 0;\n`;
    }
    s += `\n`;
  }

  // ── Analog state ──
  if (analogs.size > 0) {
    s += `// ── Analog State ───────────────────────────────────\n`;
    for (const [addr] of analogs) {
      s += `int ${addr.toLowerCase()} = 0;  // 0-1023\n`;
    }
    s += `\n`;
  }

  // ── Scan bookkeeping ──
  s += `// ── Scan Bookkeeping ───────────────────────────────\n`;
  s += `unsigned long scanCount = 0;\n`;
  s += `\n`;

  // ════════ setup() ════════
  s += `// ${"─".repeat(56)}\n`;
  s += `void setup() {\n`;
  s += `  Serial.begin(9600);\n`;
  s += `  Serial.println(F("PLCDuino: ${escapeCStr(project.name)}"));\n`;
  s += `\n`;

  if (inputs.size > 0) {
    s += `  // Configure inputs\n`;
    for (const [addr, info] of inputs) {
      s += `  pinMode(PIN_${addr}, INPUT);${pad(18 - addr.length)}// pin ${info.pin}\n`;
    }
  }
  if (outputs.size > 0) {
    s += `  // Configure outputs\n`;
    for (const [addr, info] of outputs) {
      s += `  pinMode(PIN_${addr}, OUTPUT);${pad(17 - addr.length)}// pin ${info.pin}\n`;
    }
  }

  // Initialize timers
  if (timers.size > 0) {
    s += `\n  // Initialize timers\n`;
    for (const [addr, info] of timers) {
      const ms = info.preset * info.timeBase;
      s += `  ${addr.toLowerCase()}.preset = ${ms};\n`;
    }
  }

  // Initialize counters
  if (counters.size > 0) {
    s += `\n  // Initialize counters\n`;
    for (const [addr, info] of counters) {
      s += `  ${addr.toLowerCase()}.preset = ${info.preset};\n`;
    }
  }

  s += `}\n\n`;

  // ════════ loop() ════════
  s += `// ${"─".repeat(56)}\n`;
  s += `void loop() {\n`;
  s += `  unsigned long now = millis();\n`;
  s += `\n`;

  // Read inputs
  if (inputs.size > 0) {
    s += `  // ── READ INPUTS ──────────────────────────────────\n`;
    for (const [addr] of inputs) {
      s += `  ${addr.toLowerCase()} = digitalRead(PIN_${addr});\n`;
    }
    s += `\n`;
  }

  // Read analogs
  if (analogs.size > 0) {
    s += `  // ── READ ANALOG INPUTS ───────────────────────────\n`;
    for (const [addr] of analogs) {
      s += `  ${addr.toLowerCase()} = analogRead(PIN_${addr});\n`;
    }
    s += `\n`;
  }

  // ── LADDER LOGIC ──
  s += `  // ── LADDER LOGIC ────────────────────────────────────\n`;
  s += `\n`;

  for (const ra of rungAnalyses) {
    if (ra.isEmpty) {
      s += `  // Rung ${String(ra.number).padStart(3, "0")}: (empty)\n\n`;
      continue;
    }

    s += `  // Rung ${String(ra.number).padStart(3, "0")}`;
    if (ra.comment) s += `: ${ra.comment}`;
    s += `\n`;
    s += rungAsciiComment(ra);

    const condition = buildCondition(ra);

    for (const o of ra.outputEls) {
      const addr = o.address.toLowerCase();
      switch (o.type) {
        case "COIL":
          s += `  ${addr} = ${condition};\n`;
          break;
        case "SET":
          s += `  if (${condition}) ${addr} = true;   // SET latch\n`;
          break;
        case "RESET":
          s += `  if (${condition}) ${addr} = false;  // RESET unlatch\n`;
          break;
        case "KEEP":
          s += `  // KEEP — toggle on rising edge (simplified)\n`;
          s += `  // TODO: add edge detection for production use\n`;
          s += `  if (${condition}) ${addr} = !${addr};\n`;
          break;
        case "TIMER":
          s += `  ${addr}.update(${condition}, now);\n`;
          break;
        case "COUNTER":
          s += `  ${addr}.update(${condition});\n`;
          break;
        default:
          s += `  // TODO: unsupported instruction '${o.type}' at ${o.address}\n`;
          break;
      }
    }
    s += `\n`;
  }

  // ── WRITE OUTPUTS ──
  if (outputs.size > 0) {
    s += `  // ── WRITE OUTPUTS ───────────────────────────────\n`;
    for (const [addr] of outputs) {
      s += `  digitalWrite(PIN_${addr}, ${addr.toLowerCase()});\n`;
    }
    s += `\n`;
  }

  // ── Scan end ──
  s += `  // ── SCAN END ──────────────────────────────────────\n`;
  s += `  scanCount++;\n`;
  s += `  delay(10);  // ~100 Hz scan rate\n`;
  s += `}\n`;

  return s;
}

/**
 * Generate the runtime support header (plcduino_runtime.h).
 */
export function generateRuntimeHeader(project) {
  const ir = analyzeProject(project);
  const hasTimers = ir.timers.size > 0;
  const hasCounters = ir.counters.size > 0;

  let s = "";
  s += `// ${"=".repeat(56)}\n`;
  s += `// plcduino_runtime.h\n`;
  s += `// PLCDuino Runtime Support — Timer & Counter Structs\n`;
  s += `// ${"=".repeat(56)}\n`;
  s += `//\n`;
  s += `// Include this file alongside your main .ino sketch.\n`;
  s += `// These structs emulate PLC timer and counter behavior\n`;
  s += `// using Arduino millis()-based timing.\n`;
  s += `//\n\n`;
  s += `#ifndef PLCDUINO_RUNTIME_H\n`;
  s += `#define PLCDUINO_RUNTIME_H\n\n`;
  s += `#include <Arduino.h>\n\n`;

  // ── PLCTimer ──
  if (hasTimers) {
    s += `// ── PLCTimer (TON — On-Delay Timer) ──────────────────\n`;
    s += `//\n`;
    s += `// Behavior:\n`;
    s += `//   - When 'enable' goes HIGH, timer starts counting.\n`;
    s += `//   - When elapsed >= preset, 'done' goes HIGH.\n`;
    s += `//   - When 'enable' goes LOW, timer resets.\n`;
    s += `//\n`;
    s += `struct PLCTimer {\n`;
    s += `  unsigned long preset;     // Target duration (ms)\n`;
    s += `  unsigned long elapsed;    // Current elapsed (ms)\n`;
    s += `  unsigned long startTime;  // millis() when started\n`;
    s += `  bool running;\n`;
    s += `  bool done;\n`;
    s += `\n`;
    s += `  PLCTimer() : preset(0), elapsed(0), startTime(0),\n`;
    s += `              running(false), done(false) {}\n`;
    s += `\n`;
    s += `  void update(bool enable, unsigned long now) {\n`;
    s += `    if (enable) {\n`;
    s += `      if (!running) {\n`;
    s += `        startTime = now;\n`;
    s += `        running = true;\n`;
    s += `      }\n`;
    s += `      elapsed = now - startTime;\n`;
    s += `      if (elapsed >= preset) {\n`;
    s += `        done = true;\n`;
    s += `        elapsed = preset;  // clamp\n`;
    s += `      }\n`;
    s += `    } else {\n`;
    s += `      running = false;\n`;
    s += `      elapsed = 0;\n`;
    s += `      done = false;\n`;
    s += `    }\n`;
    s += `  }\n`;
    s += `\n`;
    s += `  void reset() {\n`;
    s += `    elapsed = 0;\n`;
    s += `    running = false;\n`;
    s += `    done = false;\n`;
    s += `  }\n`;
    s += `};\n\n`;
  }

  // ── PLCCounter ──
  if (hasCounters) {
    s += `// ── PLCCounter (CTU — Count Up) ──────────────────────\n`;
    s += `//\n`;
    s += `// Behavior:\n`;
    s += `//   - Increments 'value' on each rising edge of input.\n`;
    s += `//   - When value >= preset, 'done' goes HIGH.\n`;
    s += `//   - Call reset() to clear.\n`;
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
    s += `  void reset() {\n`;
    s += `    value = 0;\n`;
    s += `    done = false;\n`;
    s += `  }\n`;
    s += `};\n\n`;
  }

  if (!hasTimers && !hasCounters) {
    s += `// No timers or counters used in this project.\n`;
    s += `// This header is included for forward-compatibility.\n\n`;
  }

  s += `#endif // PLCDUINO_RUNTIME_H\n`;
  return s;
}

/**
 * Generate notes/warnings about the code preview.
 */
export function generateNotes(project) {
  if (!project || !project.rungs) return "No project loaded.\n";

  const ir = analyzeProject(project);
  const board = BOARD_TARGETS[ir.board] || BOARD_TARGETS.uno;

  let s = "";
  s += `PLCDuino Code Preview — Notes & Coverage\n`;
  s += `${"─".repeat(50)}\n\n`;

  // ── Address Summary ──
  s += `ADDRESS SUMMARY\n`;
  s += `  Digital Inputs  (X):  ${ir.inputs.size} used\n`;
  s += `  Digital Outputs (Y):  ${ir.outputs.size} used\n`;
  s += `  Analog Inputs   (A):  ${ir.analogs.size} used\n`;
  s += `  Internal Relays (M):  ${ir.memory.length} used\n`;
  s += `  Timers          (T):  ${ir.timers.size} used\n`;
  s += `  Counters        (C):  ${ir.counters.size} used\n`;
  s += `  Data Registers  (D):  ${ir.dataRegs.length} used\n`;
  s += `\n`;

  // ── Board Info ──
  s += `BOARD TARGET\n`;
  s += `  ${board.label}\n`;
  s += `  Digital pins: ${board.digital}  |  Analog: ${board.analog}  |  PWM: ${board.pwm}\n`;
  s += `\n`;

  // ── Pin assignments ──
  s += `PIN ASSIGNMENTS\n`;
  if (ir.inputs.size > 0) {
    for (const [addr, info] of ir.inputs) s += `  ${addr}  →  D${info.pin}  (INPUT)\n`;
  }
  if (ir.outputs.size > 0) {
    for (const [addr, info] of ir.outputs) s += `  ${addr}  →  D${info.pin}  (OUTPUT)\n`;
  }
  if (ir.analogs.size > 0) {
    for (const [addr, info] of ir.analogs) s += `  ${addr}  →  ${info.pin}   (ANALOG IN)\n`;
  }
  if (ir.inputs.size === 0 && ir.outputs.size === 0 && ir.analogs.size === 0) {
    s += `  (no hardware I/O used)\n`;
  }
  s += `\n`;

  // ── Rung Summary ──
  const totalRungs = (project.rungs || []).length;
  const nonEmpty = ir.rungAnalyses.filter((r) => !r.isEmpty).length;
  const withBranches = ir.rungAnalyses.filter((r) => r.hasBranches).length;
  s += `RUNG SUMMARY\n`;
  s += `  Total rungs:           ${totalRungs}\n`;
  s += `  With logic:            ${nonEmpty}\n`;
  s += `  Empty:                 ${totalRungs - nonEmpty}\n`;
  s += `  With branches (OR):    ${withBranches}\n`;
  s += `\n`;

  // ── Instruction Coverage ──
  s += `INSTRUCTION COVERAGE\n`;
  const used = new Set();
  for (const ra of ir.rungAnalyses) {
    for (const c of ra.contacts) used.add(c.type);
    for (const o of ra.outputEls) used.add(o.type);
  }
  const all = [
    ["NO",      "Normally Open Contact",     true],
    ["NC",      "Normally Closed Contact",    true],
    ["COIL",    "Output Coil",               true],
    ["SET",     "Set (Latch)",               true],
    ["RESET",   "Reset (Unlatch)",           true],
    ["KEEP",    "Keep (Toggle)",             true],
    ["TIMER",   "Timer TON (On-Delay)",      true],
    ["COUNTER", "Counter CTU (Count Up)",    true],
  ];
  for (const [key, label, supported] of all) {
    const inUse = used.has(key);
    const mark = supported ? (inUse ? "USED" : "  ok") : "TODO";
    s += `  [${mark}]  ${key.padEnd(8)} ${label}\n`;
  }
  s += `\n`;

  // ── Limitations ──
  s += `LIMITATIONS & TODO\n`;
  s += `  • Parallel branches → OR logic (single level only)\n`;
  s += `  • KEEP → simplified toggle; needs edge detection for\n`;
  s += `    production use (add rising-edge flag variable)\n`;
  s += `  • Timer types TOF (Off-Delay) and TP (Pulse) are not\n`;
  s += `    yet implemented in the generator\n`;
  s += `  • Analog inputs are read but no scaling/comparison\n`;
  s += `    instructions are generated yet\n`;
  s += `  • Data registers (D) are declared but arithmetic\n`;
  s += `    operations (MOV, ADD, SUB, etc.) are not generated\n`;
  s += `  • Nested branches (multi-level parallel paths) are\n`;
  s += `    not supported in the current generator\n`;
  s += `  • KEEP instruction does not guard against repeated\n`;
  s += `    toggling — add edge detection for real hardware\n`;
  s += `\n`;

  // ── Future ──
  s += `FUTURE EXTENSIBILITY\n`;
  s += `  This generator produces a preview sketch. The next\n`;
  s += `  phases will add:\n`;
  s += `    1. Full compilable output with verified pin maps\n`;
  s += `    2. Web Serial flashing (upload to board from browser)\n`;
  s += `    3. Serial monitor integration for live debugging\n`;
  s += `    4. TOF / TP timer types\n`;
  s += `    5. Arithmetic / comparison / data movement blocks\n`;
  s += `    6. Multiple program pages (subroutines)\n`;
  s += `    7. Custom function blocks\n`;

  return s;
}

/**
 * Legacy API — returns just the main sketch string.
 * Used by any code that still calls generateCode(project).
 */
export function generateCode(project) {
  return generateMainSketch(project);
}

// ── Utilities ─────────────────────────────────────────────

function pad(n) {
  return n > 0 ? " ".repeat(n) : " ";
}

function escapeCStr(s) {
  return (s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
