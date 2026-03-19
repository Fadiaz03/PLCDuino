import { createContext, useContext, useReducer, useCallback, useEffect, useRef } from "react";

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

function createDefaultProject(name = "New Project") {
  // Seed with example rungs so the editor never starts empty.
  // Rung 0: X0 AND X1 → Y0  (series AND logic)
  const rung0 = createDefaultRung(0);
  rung0.comment = "Start button AND safety";
  rung0.cells = {
    "0-0": createElement("NO", "X0", 0, 0),
    "0-1": createElement("NO", "X1", 1, 0),
    "0-6": createElement("COIL", "Y0", 6, 0),
  };

  // Rung 1: X2 → Y1 with parallel branch X3 (OR logic)
  const rung1 = createDefaultRung(1);
  rung1.comment = "Motor control OR";
  rung1.numBranches = 1;
  rung1.branchConnections = [{ startCol: 0, endCol: 1, branchRow: 1 }];
  rung1.cells = {
    "0-0": createElement("NO", "X2", 0, 0),
    "0-6": createElement("COIL", "Y1", 6, 0),
    "1-0": createElement("NO", "X3", 0, 1),
  };

  // Rung 2: NC X0 → SET M0 (latch example)
  const rung2 = createDefaultRung(2);
  rung2.comment = "E-stop latch";
  rung2.cells = {
    "0-0": createElement("NC", "X0", 0, 0),
    "0-6": createElement("SET", "M0", 6, 0),
  };

  // Rung 3: empty — ready for editing
  const rung3 = createDefaultRung(3);

  return {
    id: genId(),
    name,
    description: "",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    rungs: [rung0, rung1, rung2, rung3],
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

const STORAGE_KEY = "plcduino_projects";
const CURRENT_KEY = "plcduino_current";

function loadProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveProjects(projects) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

function loadCurrentId() {
  return localStorage.getItem(CURRENT_KEY) || null;
}

function saveCurrentId(id) {
  if (id) localStorage.setItem(CURRENT_KEY, id);
}

const initialState = {
  projects: loadProjects(),
  currentProject: null,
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

function reducer(state, action) {
  switch (action.type) {
    case "SET_PROJECTS":
      return { ...state, projects: action.payload };

    case "CREATE_PROJECT": {
      const proj = createDefaultProject(action.payload || "New Project");
      const projects = [...state.projects, proj];
      saveProjects(projects);
      return { ...state, projects, currentProject: proj };
    }

    case "OPEN_PROJECT": {
      const proj = state.projects.find((p) => p.id === action.payload);
      if (!proj) return state;
      saveCurrentId(proj.id);
      return {
        ...state,
        currentProject: { ...proj },
        selectedElementId: null,
        selectedRungId: null,
        simMode: "stopped",
        simState: initialState.simState,
      };
    }

    case "DELETE_PROJECT": {
      const projects = state.projects.filter((p) => p.id !== action.payload);
      saveProjects(projects);
      const cp = state.currentProject?.id === action.payload ? null : state.currentProject;
      return { ...state, projects, currentProject: cp };
    }

    case "UPDATE_PROJECT": {
      if (!state.currentProject) return state;
      const updated = { ...state.currentProject, ...action.payload, updatedAt: Date.now() };
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated };
    }

    case "SET_RUNGS": {
      if (!state.currentProject) return state;
      const updated = { ...state.currentProject, rungs: action.payload, updatedAt: Date.now() };
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated };
    }

    case "ADD_RUNG": {
      if (!state.currentProject) return state;
      const rungs = [...state.currentProject.rungs];
      const idx = action.payload?.afterIndex ?? rungs.length - 1;
      const newRung = createDefaultRung(rungs.length);
      rungs.splice(idx + 1, 0, newRung);
      rungs.forEach((r, i) => (r.number = i));
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated, selectedRungId: newRung.id };
    }

    case "DELETE_RUNG": {
      if (!state.currentProject) return state;
      let rungs = state.currentProject.rungs.filter((r) => r.id !== action.payload);
      if (rungs.length === 0) rungs = [createDefaultRung(0)];
      rungs.forEach((r, i) => (r.number = i));
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated, selectedRungId: null, selectedElementId: null };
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
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated };
    }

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
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      const rung = rungs.find((r) => r.id === rungId);
      const key = `${row}-${col}`;
      return { ...state, projects, currentProject: updated, selectedElementId: rung?.cells[key]?.id || null, selectedTool: null };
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
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated, selectedElementId: null };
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
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated };
    }

    case "UPDATE_RUNG_COMMENT": {
      if (!state.currentProject) return state;
      const { rungId, comment } = action.payload;
      const rungs = state.currentProject.rungs.map((r) =>
        r.id === rungId ? { ...r, comment } : r
      );
      const updated = { ...state.currentProject, rungs, updatedAt: Date.now() };
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated };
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
      const projects = state.projects.map((p) => (p.id === updated.id ? updated : p));
      saveProjects(projects);
      return { ...state, projects, currentProject: updated };
    }

    case "SELECT_TOOL":
      return { ...state, selectedTool: action.payload, selectedElementId: null };

    case "SELECT_ELEMENT":
      return { ...state, selectedElementId: action.payload, selectedTool: null };

    case "SELECT_RUNG":
      return { ...state, selectedRungId: action.payload };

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

    case "SET_ERRORS":
      return { ...state, errors: action.payload };

    case "ADD_CONSOLE_MSG":
      return {
        ...state,
        consoleMessages: [...state.consoleMessages, { ...action.payload, time: Date.now() }].slice(-200),
      };

    case "CLEAR_CONSOLE":
      return { ...state, consoleMessages: [] };

    case "IMPORT_PROJECT": {
      const proj = action.payload;
      proj.id = genId();
      proj.updatedAt = Date.now();
      const projects = [...state.projects, proj];
      saveProjects(projects);
      return { ...state, projects, currentProject: proj };
    }

    default:
      return state;
  }
}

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

  const value = {
    state,
    dispatch,
    startSimulation,
    stopSimulation,
    pauseSimulation,
    simIntervalRef,
    ELEMENT_TYPES,
    NUM_COLS,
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
