// PLCDuino Simulation Engine
// Evaluates ladder logic rungs and manages I/O state

const NUM_COLS = 7;

function getAddressValue(address, simState) {
  if (!address) return false;
  const prefix = address.charAt(0).toUpperCase();
  switch (prefix) {
    case "X": return !!simState.inputs[address];
    case "Y": return !!simState.outputs[address];
    case "M": return !!simState.memory[address];
    case "T": return !!simState.timers[address]?.done;
    case "C": return !!simState.counters[address]?.done;
    default: return false;
  }
}

function evaluateContact(element, simState) {
  if (!element) return true; // empty cell = wire = always true
  const { type, address } = element;
  if (type === "NO") return getAddressValue(address, simState);
  if (type === "NC") return !getAddressValue(address, simState);
  // Output types always pass through (they are destinations, not gates)
  if (["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(type)) return true;
  return true;
}

export function evaluateRung(rung, simState) {
  const { cells, branchConnections } = rung;
  if (!cells || Object.keys(cells).length === 0) return false;

  // Build sorted branch info
  const branches = [...(branchConnections || [])].sort((a, b) => a.startCol - b.startCol);

  let power = true;
  let col = 0;

  while (col < NUM_COLS && power) {
    const branch = branches.find((b) => b.startCol === col);

    if (branch) {
      // Evaluate parallel section
      let mainPower = true;
      let branchPower = true;
      let hasMainPath = false;
      let hasBranchPath = false;

      for (let c = branch.startCol; c <= Math.min(branch.endCol, NUM_COLS - 1); c++) {
        const mainEl = cells[`0-${c}`];
        const brEl = cells[`${branch.branchRow}-${c}`];

        if (mainEl) hasMainPath = true;
        if (brEl) hasBranchPath = true;

        mainPower = mainPower && evaluateContact(mainEl, simState);
        branchPower = branchPower && evaluateContact(brEl, simState);
      }

      // If no elements on a path, treat as wire (true)
      if (!hasMainPath) mainPower = true;
      if (!hasBranchPath) branchPower = true;

      power = power && (mainPower || branchPower);
      col = branch.endCol + 1;
    } else {
      const mainEl = cells[`0-${col}`];
      power = power && evaluateContact(mainEl, simState);
      col++;
    }
  }

  return power;
}

function findOutputElements(rung) {
  const outputs = [];
  const { cells } = rung;
  if (!cells) return outputs;
  for (const [key, el] of Object.entries(cells)) {
    if (["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(el.type)) {
      outputs.push({ key, element: el });
    }
  }
  return outputs;
}

export function runScan(rungs, simState, prevPower = {}) {
  const newState = {
    inputs: { ...simState.inputs },
    outputs: { ...simState.outputs },
    memory: { ...simState.memory },
    timers: { ...simState.timers },
    counters: { ...simState.counters },
    registers: { ...simState.registers },
  };

  const rungPower = {};
  const newPrevPower = {};

  for (const rung of rungs) {
    const power = evaluateRung(rung, { ...simState, ...newState });
    rungPower[rung.id] = power;
    const outputs = findOutputElements(rung);

    for (const { element } of outputs) {
      const addr = element.address;
      if (!addr) continue;
      const prefix = addr.charAt(0).toUpperCase();

      switch (element.type) {
        case "COIL": {
          if (prefix === "Y") newState.outputs[addr] = power;
          else if (prefix === "M") newState.memory[addr] = power;
          break;
        }
        case "SET": {
          if (power) {
            if (prefix === "Y") newState.outputs[addr] = true;
            else if (prefix === "M") newState.memory[addr] = true;
          }
          break;
        }
        case "RESET": {
          if (power) {
            if (prefix === "Y") newState.outputs[addr] = false;
            else if (prefix === "M") newState.memory[addr] = false;
          }
          break;
        }
        case "KEEP": {
          // Keep maintains last state, toggles on power
          if (power) {
            if (prefix === "Y") newState.outputs[addr] = !simState.outputs[addr];
            else if (prefix === "M") newState.memory[addr] = !simState.memory[addr];
          }
          break;
        }
        case "TIMER": {
          const timerKey = addr;
          const preset = element.params?.preset || 10;
          let timer = newState.timers[timerKey] || { value: 0, preset, done: false, running: false };
          timer = { ...timer, preset };

          if (power) {
            timer.running = true;
            timer.value = Math.min(timer.value + 1, preset);
            timer.done = timer.value >= preset;
          } else {
            timer.running = false;
            timer.value = 0;
            timer.done = false;
          }
          newState.timers[timerKey] = timer;
          break;
        }
        case "COUNTER": {
          const ctrKey = addr;
          const preset = element.params?.preset || 10;
          let ctr = newState.counters[ctrKey] || { value: 0, preset, done: false };
          ctr = { ...ctr, preset };

          const prevPow = prevPower[`${rung.id}-${addr}`] || false;
          const risingEdge = power && !prevPow;

          if (risingEdge) {
            ctr.value = ctr.value + 1;
            ctr.done = ctr.value >= preset;
          }
          newPrevPower[`${rung.id}-${addr}`] = power;
          newState.counters[ctrKey] = ctr;
          break;
        }
        default:
          break;
      }
    }
  }

  return { newState, rungPower, newPrevPower: { ...prevPower, ...newPrevPower } };
}

export function collectAddresses(rungs) {
  const addresses = { inputs: new Set(), outputs: new Set(), memory: new Set(), timers: new Set(), counters: new Set(), analogs: new Set(), registers: new Set() };
  for (const rung of rungs) {
    if (!rung.cells) continue;
    for (const el of Object.values(rung.cells)) {
      const addr = el.address;
      if (!addr) continue;
      const prefix = addr.charAt(0).toUpperCase();
      if (prefix === "X") addresses.inputs.add(addr);
      else if (prefix === "Y") addresses.outputs.add(addr);
      else if (prefix === "A") addresses.analogs.add(addr);
      else if (prefix === "M") addresses.memory.add(addr);
      else if (prefix === "T") addresses.timers.add(addr);
      else if (prefix === "C") addresses.counters.add(addr);
      else if (prefix === "D") addresses.registers.add(addr);
    }
  }
  return {
    inputs: [...addresses.inputs].sort(),
    outputs: [...addresses.outputs].sort(),
    analogs: [...addresses.analogs].sort(),
    memory: [...addresses.memory].sort(),
    timers: [...addresses.timers].sort(),
    counters: [...addresses.counters].sort(),
    registers: [...addresses.registers].sort(),
  };
}
