// PLCDuino Project Schema — v2
// Defines the canonical project structure, validation, and migration.

export const CURRENT_SCHEMA_VERSION = 2;

export const BOARD_TARGETS = {
  uno:      { label: "Arduino Uno",      digital: 14, analog: 6,  pwm: 6  },
  mega:     { label: "Arduino Mega 2560", digital: 54, analog: 16, pwm: 15 },
  nano:     { label: "Arduino Nano",     digital: 14, analog: 8,  pwm: 6  },
  leonardo: { label: "Arduino Leonardo", digital: 20, analog: 12, pwm: 7  },
};

export const VALID_ELEMENT_TYPES = [
  "NO", "NC", "COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER",
];

const genId = () => Math.random().toString(36).substring(2, 10);

// ─── Factory ────────────────────────────────────────────

export function createProjectShell(name = "New Project", boardTarget = "uno") {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: genId(),
    name,
    description: "",
    boardTarget,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    savedAt: null,
    rungs: [],
  };
}

// ─── Validation ─────────────────────────────────────────

export function validateProjectSchema(data) {
  const errors = [];

  if (!data || typeof data !== "object") {
    return { valid: false, errors: ["Project data is not a valid object."], warnings: [] };
  }

  // Name
  if (typeof data.name !== "string" || !data.name.trim()) {
    errors.push("Missing or empty project name.");
  }

  // Rungs
  if (!Array.isArray(data.rungs)) {
    errors.push("Missing 'rungs' array.");
  } else {
    for (let i = 0; i < data.rungs.length; i++) {
      const rung = data.rungs[i];
      if (!rung || typeof rung !== "object") {
        errors.push(`Rung ${i}: not a valid object.`);
        continue;
      }
      if (typeof rung.id !== "string") {
        errors.push(`Rung ${i}: missing id.`);
      }
      if (rung.cells && typeof rung.cells === "object") {
        for (const [key, el] of Object.entries(rung.cells)) {
          if (!el || typeof el !== "object") {
            errors.push(`Rung ${i}, cell ${key}: not a valid object.`);
            continue;
          }
          if (!VALID_ELEMENT_TYPES.includes(el.type)) {
            errors.push(`Rung ${i}, cell ${key}: unknown type '${el.type}'.`);
          }
          if (typeof el.address !== "string") {
            errors.push(`Rung ${i}, cell ${key}: missing address.`);
          }
        }
      }
    }
  }

  // Warnings (non-blocking)
  const warnings = [];
  if (!data.schemaVersion || data.schemaVersion < CURRENT_SCHEMA_VERSION) {
    warnings.push(`Older schema (v${data.schemaVersion || 1}). Will be migrated to v${CURRENT_SCHEMA_VERSION}.`);
  }
  if (data.boardTarget && !BOARD_TARGETS[data.boardTarget]) {
    warnings.push(`Unknown board target '${data.boardTarget}'. Defaulting to 'uno'.`);
  }

  return { valid: errors.length === 0, errors, warnings };
}

// ─── Migration ──────────────────────────────────────────

export function migrateProject(data) {
  if (!data || typeof data !== "object") return data;

  const project = { ...data };

  // v1 → v2: add schemaVersion, boardTarget, savedAt
  if (!project.schemaVersion || project.schemaVersion < 2) {
    project.schemaVersion = CURRENT_SCHEMA_VERSION;
    project.boardTarget = project.boardTarget || "uno";
    project.savedAt = project.savedAt ?? project.updatedAt ?? Date.now();
  }

  // Ensure required fields exist
  project.id = project.id || genId();
  project.name = project.name || "Untitled";
  project.description = project.description ?? "";
  project.createdAt = project.createdAt || Date.now();
  project.updatedAt = project.updatedAt || Date.now();

  // Normalize rungs
  project.rungs = (project.rungs || []).map((rung, i) => ({
    id: rung.id || genId(),
    number: typeof rung.number === "number" ? rung.number : i,
    comment: rung.comment || "",
    cells: rung.cells || {},
    numBranches: rung.numBranches || 0,
    branchConnections: Array.isArray(rung.branchConnections) ? rung.branchConnections : [],
  }));

  // Normalize cells inside rungs
  for (const rung of project.rungs) {
    for (const [key, el] of Object.entries(rung.cells)) {
      rung.cells[key] = {
        id: el.id || genId(),
        type: el.type || "NO",
        address: el.address || "X0",
        label: el.label || "",
        col: typeof el.col === "number" ? el.col : 0,
        row: typeof el.row === "number" ? el.row : 0,
        params: el.params || {},
      };
    }
  }

  return project;
}

// ─── Export helpers ─────────────────────────────────────

/** Produce a clean JSON-safe copy of a project for export. */
export function toExportJSON(project) {
  return {
    schemaVersion: project.schemaVersion || CURRENT_SCHEMA_VERSION,
    name: project.name,
    description: project.description || "",
    boardTarget: project.boardTarget || "uno",
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    rungs: (project.rungs || []).map((rung) => ({
      id: rung.id,
      number: rung.number,
      comment: rung.comment || "",
      cells: rung.cells || {},
      numBranches: rung.numBranches || 0,
      branchConnections: rung.branchConnections || [],
    })),
  };
}
