// PLCDuino Arduino Code Generator
// Generates realistic Arduino C++ code from ladder diagram

const PIN_MAP = {
  X0: 2, X1: 3, X2: 4, X3: 5, X4: 6, X5: 7, X6: 8, X7: 9,
  Y0: 10, Y1: 11, Y2: 12, Y3: 13, Y4: "A0", Y5: "A1",
  A0: "A0", A1: "A1", A2: "A2", A3: "A3",
};

function getArduinoPin(address) {
  const prefix = address.charAt(0).toUpperCase();
  const num = parseInt(address.substring(1), 10);
  if (prefix === "X") return 2 + num;
  if (prefix === "Y") return 10 + num;
  if (prefix === "A") return `A${num}`;
  return null;
}

export function generateCode(project) {
  if (!project || !project.rungs) return "// No project loaded";

  const inputs = new Set();
  const outputs = new Set();
  const memory = new Set();
  const timers = {};
  const counters = {};

  // Collect all addresses
  for (const rung of project.rungs) {
    if (!rung.cells) continue;
    for (const el of Object.values(rung.cells)) {
      const addr = el.address;
      if (!addr) continue;
      const prefix = addr.charAt(0).toUpperCase();
      if (prefix === "X") inputs.add(addr);
      else if (prefix === "Y") outputs.add(addr);
      else if (prefix === "M") memory.add(addr);
      else if (prefix === "T") timers[addr] = el.params || { preset: 10, timeBase: 100 };
      else if (prefix === "C") counters[addr] = el.params || { preset: 10 };
    }
  }

  const sortedInputs = [...inputs].sort();
  const sortedOutputs = [...outputs].sort();
  const sortedMemory = [...memory].sort();
  const sortedTimers = Object.keys(timers).sort();
  const sortedCounters = Object.keys(counters).sort();

  let code = "";
  code += `// ============================================\n`;
  code += `// PLCDuino - Generated Arduino Sketch\n`;
  code += `// Project: ${project.name}\n`;
  code += `// Generated: ${new Date().toISOString().split("T")[0]}\n`;
  code += `// ============================================\n\n`;

  // Pin definitions
  code += `// --- Pin Definitions ---\n`;
  for (const addr of sortedInputs) {
    const pin = getArduinoPin(addr);
    code += `const int PIN_${addr} = ${pin};  // Digital Input\n`;
  }
  for (const addr of sortedOutputs) {
    const pin = getArduinoPin(addr);
    code += `const int PIN_${addr} = ${pin};  // Digital Output\n`;
  }
  code += `\n`;

  // Variables
  code += `// --- Variables ---\n`;
  for (const addr of sortedInputs) code += `bool ${addr.toLowerCase()} = false;\n`;
  for (const addr of sortedOutputs) code += `bool ${addr.toLowerCase()} = false;\n`;
  for (const addr of sortedMemory) code += `bool ${addr.toLowerCase()} = false;  // Internal Relay\n`;
  code += `\n`;

  // Timer variables
  if (sortedTimers.length > 0) {
    code += `// --- Timer Variables ---\n`;
    for (const addr of sortedTimers) {
      const t = timers[addr];
      const ms = (t.preset || 10) * (t.timeBase || 100);
      code += `unsigned long ${addr.toLowerCase()}_start = 0;\n`;
      code += `const unsigned long ${addr.toLowerCase()}_preset = ${ms};  // ms\n`;
      code += `bool ${addr.toLowerCase()}_done = false;\n`;
      code += `bool ${addr.toLowerCase()}_running = false;\n`;
    }
    code += `\n`;
  }

  // Counter variables
  if (sortedCounters.length > 0) {
    code += `// --- Counter Variables ---\n`;
    for (const addr of sortedCounters) {
      const c = counters[addr];
      code += `int ${addr.toLowerCase()}_count = 0;\n`;
      code += `const int ${addr.toLowerCase()}_preset = ${c.preset || 10};\n`;
      code += `bool ${addr.toLowerCase()}_done = false;\n`;
      code += `bool ${addr.toLowerCase()}_prev = false;\n`;
    }
    code += `\n`;
  }

  // Setup
  code += `void setup() {\n`;
  code += `  Serial.begin(9600);\n`;
  for (const addr of sortedInputs) code += `  pinMode(PIN_${addr}, INPUT);\n`;
  for (const addr of sortedOutputs) code += `  pinMode(PIN_${addr}, OUTPUT);\n`;
  code += `}\n\n`;

  // Loop
  code += `void loop() {\n`;
  code += `  // --- Read Inputs ---\n`;
  for (const addr of sortedInputs) {
    code += `  ${addr.toLowerCase()} = digitalRead(PIN_${addr});\n`;
  }
  code += `\n`;

  // Rung logic
  for (const rung of project.rungs) {
    if (!rung.cells || Object.keys(rung.cells).length === 0) continue;
    code += `  // Rung ${rung.number}`;
    if (rung.comment) code += `: ${rung.comment}`;
    code += `\n`;
    code += generateRungCode(rung, "  ");
    code += `\n`;
  }

  // Timer processing
  for (const addr of sortedTimers) {
    const al = addr.toLowerCase();
    code += `  // Timer ${addr} processing\n`;
    code += `  if (${al}_running) {\n`;
    code += `    if (millis() - ${al}_start >= ${al}_preset) {\n`;
    code += `      ${al}_done = true;\n`;
    code += `    }\n`;
    code += `  }\n\n`;
  }

  // Write outputs
  code += `  // --- Write Outputs ---\n`;
  for (const addr of sortedOutputs) {
    code += `  digitalWrite(PIN_${addr}, ${addr.toLowerCase()});\n`;
  }
  code += `\n`;
  code += `  delay(10);  // Scan cycle delay\n`;
  code += `}\n`;

  return code;
}

function generateRungCode(rung, indent) {
  const contacts = [];
  const output = [];

  for (const [key, el] of Object.entries(rung.cells)) {
    if (["NO", "NC"].includes(el.type)) {
      contacts.push(el);
    } else {
      output.push(el);
    }
  }

  if (contacts.length === 0 && output.length === 0) return "";

  // Build condition string
  let condition = "";
  if (contacts.length > 0) {
    const parts = contacts.map((el) => {
      const addr = el.address?.toLowerCase() || "false";
      if (el.type === "NC") return `!${addr}`;
      return addr;
    });
    condition = parts.join(" && ");

    // Handle branches (OR logic)
    if (rung.branchConnections?.length > 0) {
      const mainParts = [];
      const branchParts = [];
      for (const el of contacts) {
        if (el.row === 0) mainParts.push(el);
        else branchParts.push(el);
      }
      if (mainParts.length > 0 && branchParts.length > 0) {
        const mainCond = mainParts.map((e) => e.type === "NC" ? `!${e.address?.toLowerCase()}` : e.address?.toLowerCase()).join(" && ");
        const brCond = branchParts.map((e) => e.type === "NC" ? `!${e.address?.toLowerCase()}` : e.address?.toLowerCase()).join(" && ");
        condition = `(${mainCond}) || (${brCond})`;
      }
    }
  } else {
    condition = "true";
  }

  let code = "";
  for (const el of output) {
    const addr = el.address?.toLowerCase() || "y0";
    switch (el.type) {
      case "COIL":
        code += `${indent}${addr} = ${condition};\n`;
        break;
      case "SET":
        code += `${indent}if (${condition}) ${addr} = true;\n`;
        break;
      case "RESET":
        code += `${indent}if (${condition}) ${addr} = false;\n`;
        break;
      case "KEEP":
        code += `${indent}// Keep relay\n`;
        code += `${indent}if (${condition}) ${addr} = !${addr};\n`;
        break;
      case "TIMER": {
        const al = addr;
        code += `${indent}if (${condition}) {\n`;
        code += `${indent}  if (!${al}_running) { ${al}_start = millis(); ${al}_running = true; }\n`;
        code += `${indent}} else {\n`;
        code += `${indent}  ${al}_running = false; ${al}_done = false;\n`;
        code += `${indent}}\n`;
        break;
      }
      case "COUNTER": {
        const al = addr;
        code += `${indent}// Counter rising edge detect\n`;
        code += `${indent}if ((${condition}) && !${al}_prev) {\n`;
        code += `${indent}  ${al}_count++;\n`;
        code += `${indent}  if (${al}_count >= ${al}_preset) ${al}_done = true;\n`;
        code += `${indent}}\n`;
        code += `${indent}${al}_prev = (${condition});\n`;
        break;
      }
      default:
        break;
    }
  }
  return code;
}
