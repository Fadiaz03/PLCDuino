// ═══════════════════════════════════════════════════════════
// PLCDuino Compiler — Runtime Model
//
// Defines hardware-aware constants and runtime struct
// metadata used by both the compiler and the emitter.
// ═══════════════════════════════════════════════════════════

import { BOARD_TARGETS } from "@/lib/projectSchema";

// ── Board pin layout ──────────────────────────────────────

const PIN_LAYOUTS = {
  uno: {
    inputBase: 2,   inputMax: 8,     // D2-D9   → X0-X7
    outputBase: 10, outputMax: 4,    // D10-D13 → Y0-Y3
    analogBase: 0,  analogMax: 6,    // A0-A5
  },
  mega: {
    inputBase: 22,  inputMax: 16,    // D22-D37
    outputBase: 38, outputMax: 16,   // D38-D53
    analogBase: 0,  analogMax: 16,
  },
  nano: {
    inputBase: 2,   inputMax: 8,
    outputBase: 10, outputMax: 4,
    analogBase: 0,  analogMax: 8,
  },
  leonardo: {
    inputBase: 2,   inputMax: 10,
    outputBase: 12, outputMax: 8,
    analogBase: 0,  analogMax: 12,
  },
};

export function getPinLayout(boardKey) {
  return PIN_LAYOUTS[boardKey] || PIN_LAYOUTS.uno;
}

/**
 * Resolve an address to a hardware pin for a given board.
 * Returns { pin: number|string, fn: string } or null.
 */
export function resolvePin(address, boardKey) {
  const layout = getPinLayout(boardKey);
  const prefix = address.charAt(0).toUpperCase();
  const num = parseInt(address.substring(1), 10);

  if (prefix === "X") {
    if (num >= layout.inputMax) return null; // out of range
    return { pin: layout.inputBase + num, fn: "digitalRead" };
  }
  if (prefix === "Y") {
    if (num >= layout.outputMax) return null;
    return { pin: layout.outputBase + num, fn: "digitalWrite" };
  }
  if (prefix === "A") {
    if (num >= layout.analogMax) return null;
    return { pin: `A${layout.analogBase + num}`, fn: "analogRead" };
  }
  return null; // M, T, C, D have no hardware pin
}

/**
 * Classify an address prefix into an AddrType string.
 */
export function classifyAddress(address) {
  if (!address || address.length < 2) return null;
  const prefix = address.charAt(0).toUpperCase();
  switch (prefix) {
    case "X": return "DIGITAL_IN";
    case "Y": return "DIGITAL_OUT";
    case "A": return "ANALOG_IN";
    case "M": return "RELAY";
    case "T": return "TIMER";
    case "C": return "COUNTER";
    case "D": return "REGISTER";
    default:  return null;
  }
}

/**
 * Return board metadata for display.
 */
export function getBoardMeta(boardKey) {
  const bt = BOARD_TARGETS[boardKey] || BOARD_TARGETS.uno;
  const layout = getPinLayout(boardKey);
  return {
    key: boardKey,
    label: bt.label,
    digital: bt.digital,
    analog: bt.analog,
    pwm: bt.pwm,
    layout,
  };
}

// ── Timer/Counter presets ─────────────────────────────────

/**
 * Convert timer element params to milliseconds.
 */
export function timerPresetMs(params) {
  const preset = params?.preset ?? 10;
  const timeBase = params?.timeBase ?? 100;
  return preset * timeBase;
}

/**
 * Get counter preset value.
 */
export function counterPresetValue(params) {
  return params?.preset ?? 10;
}
