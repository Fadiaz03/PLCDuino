// PLCDuino Address and Rung Validation

const ADDRESS_PATTERNS = {
  X: { pattern: /^X(\d+)$/, label: "Digital Input", maxNum: 13 },
  Y: { pattern: /^Y(\d+)$/, label: "Digital Output", maxNum: 13 },
  A: { pattern: /^A(\d+)$/, label: "Analog Input", maxNum: 5 },
  M: { pattern: /^M(\d+)$/, label: "Internal Relay", maxNum: 255 },
  T: { pattern: /^T(\d+)$/, label: "Timer", maxNum: 31 },
  C: { pattern: /^C(\d+)$/, label: "Counter", maxNum: 31 },
  D: { pattern: /^D(\d+)$/, label: "Data Register", maxNum: 255 },
};

export function validateAddress(address) {
  if (!address || typeof address !== "string") {
    return { valid: false, error: "Address is required" };
  }

  const addr = address.toUpperCase().trim();
  if (addr.length === 0) return { valid: false, error: "Address is empty" };

  const prefix = addr.charAt(0);
  const rule = ADDRESS_PATTERNS[prefix];

  if (!rule) {
    return { valid: false, error: `Invalid prefix '${prefix}'. Use X, Y, A, M, T, C, or D.` };
  }

  const match = addr.match(rule.pattern);
  if (!match) {
    return { valid: false, error: `Invalid ${rule.label} address format. Example: ${prefix}0` };
  }

  const num = parseInt(match[1], 10);
  if (num > rule.maxNum) {
    return { valid: false, error: `${rule.label} number ${num} exceeds max (${rule.maxNum})` };
  }

  return { valid: true, type: prefix, number: num, label: rule.label };
}

export function validateElementPlacement(type, col, NUM_COLS) {
  const outputCol = NUM_COLS - 1;
  const isOutput = ["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(type);
  const isInput = ["NO", "NC"].includes(type);

  if (isInput && col === outputCol) {
    return { valid: false, error: "Contacts must be placed in columns 0-5 (not the output column)" };
  }
  if (isOutput && col !== outputCol) {
    return { valid: false, error: "Output elements must be placed in the last column (output column)" };
  }
  return { valid: true };
}

export function validateRung(rung) {
  const errors = [];
  if (!rung.cells || Object.keys(rung.cells).length === 0) {
    return { valid: true, errors: [] }; // Empty rung is OK
  }

  const hasOutput = Object.values(rung.cells).some((el) =>
    ["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(el.type)
  );
  const hasInput = Object.values(rung.cells).some((el) =>
    ["NO", "NC"].includes(el.type)
  );

  if (hasInput && !hasOutput) {
    errors.push({ level: "warning", message: `Rung ${rung.number}: Has contacts but no output element` });
  }
  if (!hasInput && hasOutput) {
    errors.push({ level: "warning", message: `Rung ${rung.number}: Has output but no contacts (always energized)` });
  }

  // Validate addresses
  for (const [key, el] of Object.entries(rung.cells)) {
    const addrResult = validateAddress(el.address);
    if (!addrResult.valid) {
      errors.push({ level: "error", message: `Rung ${rung.number}, ${key}: ${addrResult.error}` });
    }
  }

  return { valid: errors.filter((e) => e.level === "error").length === 0, errors };
}

export function validateProject(project) {
  if (!project) return { valid: false, errors: [{ level: "error", message: "No project loaded" }] };
  const allErrors = [];
  for (const rung of project.rungs) {
    const { errors } = validateRung(rung);
    allErrors.push(...errors);
  }
  return { valid: allErrors.filter((e) => e.level === "error").length === 0, errors: allErrors };
}
