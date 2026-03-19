import React, { createContext, useContext, useReducer, useCallback, useEffect, useRef } from "react";
import {
  CURRENT_SCHEMA_VERSION,
  BOARD_TARGETS,
  createProjectShell,
  migrateProject,
  validateProjectSchema,
  toExportJSON,
} from "@/lib/projectSchema";
import {
  loadAllProjects,
  saveAllProjects,
  loadCurrentId,
  saveCurrentId,
  addRecentProject,
  removeRecentProject,
  getRecentProjects,
} from "@/lib/persistence";

const ProjectContext = createContext(null);

const genId = () => Math.random().toString(36).substring(2, 10);

const ELEMENT_TYPES = {
  NO: { label: "NO Contact", category: "contact" },
  NC: { label: "NC Contact", category: "contact" },
  COIL: { label: "Coil", category: "output" },
  SET: { label: "Set (Latch)", category: "output" },
  RESET: { label: "Reset (Unlatch)", category: "output" },
  KEEP: { label: "Keep", category: "output" },
  TIMER: { label: "Timer (TON)", category: "output" },
  COUNTER: { label: "Counter (CTU)", category: "output" },
};

const NUM_COLS = 7;

function createDefaultRung(number) {
  return {
    id: genId(),
    number,
    comment: "",
    cells: {},
    numBranches: 0,
    branchConnections: [],
  };
}

function createElement(type, address = "", col = 0, row = 0) {
  const el = {
    id: genId(),
    type,
    address,
    label: "",
    col,
    row,
    params: {},
  };
  if (type === "TIMER") {
    el.params = { preset: 10, timeBase: 100 };
  }
  if (type === "COUNTER") {
    el.params = { preset: 10 };
  }
  return el;
}

function getDefaultAddress(type) {
  const map = {
    NO: "X0", NC: "X0", COIL: "Y0", SET: "Y0",
    RESET: "Y0", KEEP: "Y0", TIMER: "T0", COUNTER: "C0",
  };
  return map[type] || "X0";
}

function createDefaultProject(name = "New Project", boardTarget = "uno") {
  const shell = createProjectShell(name, boardTarget);

  // Seed with example rungs so the editor never starts empty.
  const rung0 = createDefaultRung(0);
  rung0.comment = "Start button AND safety";
  rung0.cells = {
    "0-0": createElement("NO", "X0", 0, 0),
    "0-1": createElement("NO", "X1", 1, 0),
    "0-6": createElement("COIL", "Y0", 6, 0),
  };

  const rung1 = createDefaultRung(1);
  rung1.comment = "Motor control OR";
  rung1.numBranches = 1;
  rung1.branchConnections = [{ startCol: 0, endCol: 1, branchRow: 1 }];
  rung1.cells = {
    "0-0": createElement("NO", "X2", 0, 0),
    "0-6": createElement("COIL", "Y1", 6, 0),
    "1-0": createElement("NO", "X3", 0, 1),
  };

  const rung2 = createDefaultRung(2);
  rung2.comment = "E-stop latch";
  rung2.cells = {
    "0-0": createElement("NC", "X0", 0, 0),
    "0-6": createElement("SET", "M0", 6, 0),
  };

  const rung3 = createDefaultRung(3);

  shell.rungs = [rung0, rung1, rung2, rung3];
  shell.savedAt = Date.now(); // newly created = saved
  return shell;
}

// ═══════════════════════════════════════
// State
// ═══════════════════════════════════════

const initialState = {
  projects: loadAllProjects(),
  currentProject: null,
  isDirty: false,
  selectedTool: null,
  selectedElementId: null,
  selectedRungId: null,
  simMode: "stopped",
  simState: {
    inputs: {},
    outputs: {},
    analogs: {},
    memory: {},
    timers: {},
    counters: {},
    registers: {},
  },
  prevSimPower: {},
  scanCount: 0,
  errors: [],
  consoleMessages: [
    { type: "info", text: "PLCDuino ready.", time: Date.now() },
  ],
};

// ═══════════════════════════════════════
// Helpers for reducer
// ═══════════════════════════════════════

/** Persist project list and return new projects array + updated currentProject */
function persistAndReturn(state, updated) {
  const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
  saveAllProjects(projects);
  return { projects, currentProject: updated };
}

// ═══════════════════════════════════════
// Reducer
// ═══════════════════════════════════════

function reducer(state, action) {
  switch (action.type) {

    // ── Project CRUD ──

    case "SET_PROJECTS":
      return { ...state, projects: action.payload };

    case "CREATE_PROJECT": {
      const { name, boardTarget } = action.payload || {};
      const proj = createDefaultProject(name || "New Project", boardTarget || "uno");
      const projects = [...state.projects, proj];
      saveAllProjects(projects);
      addRecentProject(proj);
      return { ...state, projects, currentProject: proj, isDirty: false };
    }

    case "OPEN_PROJECT": {
      const proj = state.projects.find((p) => p.id === action.payload);
      if (!proj) return state;
      saveCurrentId(proj.id);
      addRecentProject(proj);
      return {
        ...state,
        currentProject: { ...proj },
        isDirty: false,
        selectedElementId: null,
        selectedRungId: null,
        simMode: "stopped",
        simState: initialState.simState,
      };
    }

    case "DELETE_PROJECT": {
      const projects = state.projects.filter((p) => p.id !== action.payload);
      saveAllProjects(projects);
      removeRecentProject(action.payload);
      const cp = state.currentProject?.id === action.payload ? null : state.currentProject;
      return { ...state, projects, currentProject: cp, isDirty: cp ? state.isDirty : false };
    }

    // ── Explicit Save ──

    case "SAVE_PROJECT": {
      if (!state.currentProject) return state;
      const now = Date.now();
      const updated = { ...state.currentProject, savedAt: now, updatedAt: now };
      const { projects, currentProject } = persistAndReturn(state, updated);
      addRecentProject(currentProject);
      return { ...state, projects, currentProject, isDirty: false };
    }

    case "SAVE_PROJECT_AS": {
      if (!state.currentProject) return state;
      const { name, description } = action.payload || {};
      const now = Date.now();
      const newProj = {
        ...state.currentProject,
        id: genId(),
        name: name || state.currentProject.name + " (Copy)",
        description: description ?? state.currentProject.description,
        createdAt: now,
        updatedAt: now,
        savedAt: now,
      };
      const projects = [...state.projects, newProj];
      saveAllProjects(projects);
      saveCurrentId(newProj.id);
      addRecentProject(newProj);
      return { ...state, projects, currentProject: newProj, isDirty: false };
    }

    // ── Project Metadata ──

    case "UPDATE_PROJECT_META": {
      if (!state.currentProject) return state;
      const changes = action.payload || {};
      const updated = { ...state.currentProject, ...changes, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      addRecentProject(currentProject);
      return { ...state, projects, currentProject, isDirty: true };
    }

    case "UPDATE_PROJECT": {
      if (!state.currentProject) return state;
      const updated = { ...state.currentProject, ...action.payload, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true };
    }

    // ── Rungs ──

    case "SET_RUNGS": {
      if (!state.currentProject) return state;
      const updated = { ...state.currentProject, rungs: action.payload, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true };
    }

    case "ADD_RUNG": {
      if (!state.currentProject) return state;
      const rungs = [...state.currentProject.rungs];
      const idx = action.payload?.afterIndex ?? rungs.length - 1;
      const newRung = createDefaultRung(rungs.length);
      rungs.splice(idx + 1, 0, newRung);
      rungs.forEach((r, i) => (r.number = i));
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true, selectedRungId: newRung.id };
    }

    case "DELETE_RUNG": {
      if (!state.currentProject) return state;
      let rungs = state.currentProject.rungs.filter((r) => r.id !== action.payload);
      if (rungs.length === 0) rungs = [createDefaultRung(0)];
      rungs.forEach((r, i) => (r.number = i));
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true, selectedRungId: null, selectedElementId: null };
    }

    case "MOVE_RUNG": {
      if (!state.currentProject) return state;
      const { rungId, direction } = action.payload;
      const rungs = [...state.currentProject.rungs];
      const idx = rungs.findIndex((r) => r.id === rungId);
      if (idx < 0) return state;
      const newIdx = idx + direction;
      if (newIdx < 0 || newIdx >= rungs.length) return state;
      [rungs[idx], rungs[newIdx]] = [rungs[newIdx], rungs[idx]];
      rungs.forEach((r, i) => (r.number = i));
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true };
    }

    // ── Elements ──

    case "PLACE_ELEMENT": {
      if (!state.currentProject) return state;
      const { rungId, col, row, type } = action.payload;
      const rungs = state.currentProject.rungs.map((r) => {
        if (r.id !== rungId) return r;
        const key = `${row}-${col}`;
        const addr = getDefaultAddress(type);
        const el = createElement(type, addr, col, row);
        return { ...r, cells: { ...r.cells, [key]: el } };
      });
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      const rung = rungs.find((r) => r.id === rungId);
      const key = `${row}-${col}`;
      return { ...state, projects, currentProject, isDirty: true, selectedElementId: rung?.cells[key]?.id || null, selectedTool: null };
    }

    case "REMOVE_ELEMENT": {
      if (!state.currentProject) return state;
      const { rungId, cellKey } = action.payload;
      const rungs = state.currentProject.rungs.map((r) => {
        if (r.id !== rungId) return r;
        const newCells = { ...r.cells };
        delete newCells[cellKey];
        return { ...r, cells: newCells };
      });
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true, selectedElementId: null };
    }

    case "UPDATE_ELEMENT": {
      if (!state.currentProject) return state;
      const { rungId, cellKey, changes } = action.payload;
      const rungs = state.currentProject.rungs.map((r) => {
        if (r.id !== rungId) return r;
        const el = r.cells[cellKey];
        if (!el) return r;
        return { ...r, cells: { ...r.cells, [cellKey]: { ...el, ...changes } } };
      });
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true };
    }

    case "UPDATE_RUNG_COMMENT": {
      if (!state.currentProject) return state;
      const { rungId, comment } = action.payload;
      const rungs = state.currentProject.rungs.map((r) =>
        r.id === rungId ? { ...r, comment } : r
      );
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true };
    }

    case "ADD_BRANCH": {
      if (!state.currentProject) return state;
      const { rungId, startCol, endCol } = action.payload;
      const rungs = state.currentProject.rungs.map((r) => {
        if (r.id !== rungId) return r;
        const branchRow = r.numBranches + 1;
        return {
          ...r,
          numBranches: branchRow,
          branchConnections: [...r.branchConnections, { startCol, endCol, branchRow }],
        };
      });
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const { projects, currentProject } = persistAndReturn(state, updated);
      return { ...state, projects, currentProject, isDirty: true };
    }

    // ── Selection / UI ──

    case "SELECT_TOOL":
      return { ...state, selectedTool: action.payload, selectedElementId: null };

    case "SELECT_ELEMENT":
      return { ...state, selectedElementId: action.payload, selectedTool: null };

    case "SELECT_RUNG":
      return { ...state, selectedRungId: action.payload };

    // ── Simulation ──

    case "SET_SIM_MODE":
      return { ...state, simMode: action.payload };

    case "SET_SIM_STATE":
      return { ...state, simState: action.payload, scanCount: state.scanCount + 1 };

    case "SET_PREV_SIM_POWER":
      return { ...state, prevSimPower: action.payload };

    case "TOGGLE_INPUT": {
      const addr = action.payload;
      const inputs = { ...state.simState.inputs };
      inputs[addr] = !inputs[addr];
      return { ...state, simState: { ...state.simState, inputs } };
    }

    case "SET_ANALOG_INPUT": {
      const { address, value } = action.payload;
      const analogs = { ...state.simState.analogs, [address]: value };
      return { ...state, simState: { ...state.simState, analogs } };
    }

    case "SET_REGISTER": {
      const { address: regAddr, value: regVal } = action.payload;
      const registers = { ...state.simState.registers, [regAddr]: regVal };
      return { ...state, simState: { ...state.simState, registers } };
    }

    // ── Errors / Console ──

    case "SET_ERRORS":
      return { ...state, errors: action.payload };

    case "ADD_CONSOLE_MSG":
      return {
        ...state,
        consoleMessages: [...state.consoleMessages, { ...action.payload, time: Date.now() }].slice(-200),
      };

    case "CLEAR_CONSOLE":
      return { ...state, consoleMessages: [] };

    // ── Import ──

    case "IMPORT_PROJECT": {
      const proj = migrateProject(action.payload);
      proj.id = genId(); // always new id on import
      proj.updatedAt = Date.now();
      proj.savedAt = Date.now();
      const projects = [...state.projects, proj];
      saveAllProjects(projects);
      addRecentProject(proj);
      return { ...state, projects, currentProject: proj, isDirty: false };
    }

    default:
      return state;
  }
}

// ═══════════════════════════════════════
// Provider
// ═══════════════════════════════════════

export function ProjectProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const simIntervalRef = useRef(null);

  // Auto-open last project
  useEffect(() => {
    const lastId = loadCurrentId();
    if (lastId && state.projects.find((p) => p.id === lastId) && !state.currentProject) {
      dispatch({ type: "OPEN_PROJECT", payload: lastId });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Simulation controls ──

  const startSimulation = useCallback(() => {
    dispatch({ type: "SET_SIM_MODE", payload: "running" });
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Simulation started." } });
  }, []);

  const stopSimulation = useCallback(() => {
    dispatch({ type: "SET_SIM_MODE", payload: "stopped" });
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    dispatch({
      type: "SET_SIM_STATE",
      payload: { inputs: {}, outputs: {}, analogs: {}, memory: {}, timers: {}, counters: {}, registers: {} },
    });
    dispatch({ type: "SET_PREV_SIM_POWER", payload: {} });
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Simulation stopped. Scan count reset." } });
  }, []);

  const pauseSimulation = useCallback(() => {
    dispatch({ type: "SET_SIM_MODE", payload: "paused" });
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Simulation paused." } });
  }, []);

  // ── Save helpers ──

  const saveProject = useCallback(() => {
    dispatch({ type: "SAVE_PROJECT" });
  }, []);

  const saveProjectAs = useCallback((name, description) => {
    dispatch({ type: "SAVE_PROJECT_AS", payload: { name, description } });
  }, []);

  const value = {
    state,
    dispatch,
    startSimulation,
    stopSimulation,
    pauseSimulation,
    saveProject,
    saveProjectAs,
    simIntervalRef,
    ELEMENT_TYPES,
    NUM_COLS,
    BOARD_TARGETS,
    createDefaultProject,
    createElement,
    getDefaultAddress,
    createDefaultRung,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be inside ProjectProvider");
  return ctx;
}

// Re-export schema utilities for convenience
export { validateProjectSchema, toExportJSON, CURRENT_SCHEMA_VERSION } from "@/lib/projectSchema";
