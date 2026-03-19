import { useMemo, useCallback } from "react";
import { useProject } from "@/store/ProjectContext";
import { collectAddresses } from "@/lib/simulationEngine";
import { Play, Pause, SkipForward, Square, RotateCcw } from "lucide-react";

// ─────────────────────────────────────────────
// Section header with engineering-software look
// ─────────────────────────────────────────────
function SectionHeader({ title, hint, count }) {
  return (
    <div className="sim-section-header">
      <span className="sim-section-title">{title}</span>
      {count !== undefined && <span className="sim-section-count">{count}</span>}
      {hint && <span className="sim-section-hint">{hint}</span>}
    </div>
  );
}

// ─────────────────────────────────────────────
// Toggle switch for digital inputs
// ─────────────────────────────────────────────
function DigitalToggle({ addr, isOn, disabled, onToggle }) {
  return (
    <div
      className={`sim-digital-toggle ${isOn ? "on" : ""} ${disabled ? "disabled" : ""}`}
      onClick={() => !disabled && onToggle(addr)}
      data-testid={`sim-input-${addr}`}
    >
      <div className="sim-toggle-track">
        <div className="sim-toggle-thumb" />
      </div>
      <span className="sim-toggle-label">{addr}</span>
      <span className={`sim-toggle-state ${isOn ? "on" : ""}`}>{isOn ? "1" : "0"}</span>
    </div>
  );
}

// ─────────────────────────────────────────────
// Analog slider for A addresses
// ─────────────────────────────────────────────
function AnalogSlider({ addr, value, disabled, onChange }) {
  return (
    <div className="sim-analog-slider" data-testid={`sim-analog-${addr}`}>
      <div className="flex items-center justify-between mb-0.5">
        <span className="sim-toggle-label">{addr}</span>
        <span className="font-mono text-[10px] text-gray-500 w-10 text-right">{value}</span>
      </div>
      <input
        type="range"
        min="0"
        max="1023"
        value={value}
        onChange={(e) => onChange(addr, parseInt(e.target.value, 10))}
        disabled={disabled}
        className="sim-range-input"
        data-testid={`sim-analog-slider-${addr}`}
      />
      <div className="flex justify-between text-[8px] text-gray-400 font-mono mt-px">
        <span>0</span>
        <span>1023</span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// LED indicator for outputs / memory
// ─────────────────────────────────────────────
function LEDIndicator({ addr, isOn, color = "green", testId }) {
  return (
    <div className="sim-led-item" data-testid={testId || `sim-output-${addr}`}>
      <div className={`sim-led ${isOn ? `on ${color}` : ""}`} />
      <span className="sim-led-label">{addr}</span>
      <span className={`sim-led-state ${isOn ? "on" : ""}`}>{isOn ? "1" : "0"}</span>
    </div>
  );
}

// ─────────────────────────────────────────────
// Timer detail panel
// ─────────────────────────────────────────────
function TimerPanel({ addr, timer }) {
  const pct = timer.preset > 0 ? Math.min((timer.value / timer.preset) * 100, 100) : 0;
  return (
    <div className="sim-tc-panel" data-testid={`sim-timer-${addr}`}>
      <div className="sim-tc-header">
        <span className="font-mono font-bold text-[11px]">{addr}</span>
        <span className="text-[9px] text-gray-400 font-heading">TON</span>
        <div className={`sim-tc-done-badge ${timer.done ? "done" : ""}`}>
          {timer.done ? "DN" : "--"}
        </div>
      </div>
      <div className="sim-tc-bar-track">
        <div
          className="sim-tc-bar-fill timer"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="sim-tc-values">
        <div>
          <span className="sim-tc-label">CV</span>
          <span className="sim-tc-value">{timer.value}</span>
        </div>
        <div>
          <span className="sim-tc-label">PT</span>
          <span className="sim-tc-value">{timer.preset}</span>
        </div>
        <div>
          <span className="sim-tc-label">EN</span>
          <span className={`sim-tc-bit ${timer.running ? "on" : ""}`}>{timer.running ? "1" : "0"}</span>
        </div>
        <div>
          <span className="sim-tc-label">DN</span>
          <span className={`sim-tc-bit ${timer.done ? "on" : ""}`}>{timer.done ? "1" : "0"}</span>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Counter detail panel
// ─────────────────────────────────────────────
function CounterPanel({ addr, counter }) {
  const pct = counter.preset > 0 ? Math.min((counter.value / counter.preset) * 100, 100) : 0;
  return (
    <div className="sim-tc-panel" data-testid={`sim-counter-${addr}`}>
      <div className="sim-tc-header">
        <span className="font-mono font-bold text-[11px]">{addr}</span>
        <span className="text-[9px] text-gray-400 font-heading">CTU</span>
        <div className={`sim-tc-done-badge ${counter.done ? "done" : ""}`}>
          {counter.done ? "DN" : "--"}
        </div>
      </div>
      <div className="sim-tc-bar-track">
        <div
          className="sim-tc-bar-fill counter"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="sim-tc-values">
        <div>
          <span className="sim-tc-label">CV</span>
          <span className="sim-tc-value">{counter.value}</span>
        </div>
        <div>
          <span className="sim-tc-label">PV</span>
          <span className="sim-tc-value">{counter.preset}</span>
        </div>
        <div>
          <span className="sim-tc-label">DN</span>
          <span className={`sim-tc-bit ${counter.done ? "on" : ""}`}>{counter.done ? "1" : "0"}</span>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Data register editable field
// ─────────────────────────────────────────────
function RegisterField({ addr, value, disabled, onChange }) {
  return (
    <div className="sim-reg-item" data-testid={`sim-register-${addr}`}>
      <span className="font-mono font-bold text-[10px] w-8">{addr}</span>
      <input
        type="number"
        className="sim-reg-input"
        value={value}
        onChange={(e) => onChange(addr, parseInt(e.target.value, 10) || 0)}
        disabled={disabled}
        data-testid={`sim-register-input-${addr}`}
      />
    </div>
  );
}

// ═════════════════════════════════════════════
// Main Simulator Panel
// ═════════════════════════════════════════════
export const SimulatorPanel = () => {
  const { state, dispatch, startSimulation, stopSimulation, pauseSimulation } = useProject();
  const { currentProject, simState, simMode, scanCount } = state;

  const addresses = useMemo(
    () =>
      currentProject
        ? collectAddresses(currentProject.rungs)
        : { inputs: [], outputs: [], analogs: [], memory: [], timers: [], counters: [], registers: [] },
    [currentProject]
  );

  // Only show addresses that are actually used in the project (plus a small default set)
  const inputAddrs = useMemo(() => {
    const used = new Set(addresses.inputs);
    ["X0", "X1", "X2", "X3"].forEach((a) => used.add(a));
    return [...used].sort();
  }, [addresses.inputs]);

  const outputAddrs = useMemo(() => {
    const used = new Set(addresses.outputs);
    ["Y0", "Y1"].forEach((a) => used.add(a));
    return [...used].sort();
  }, [addresses.outputs]);

  const analogAddrs = useMemo(() => [...new Set(addresses.analogs)].sort(), [addresses.analogs]);
  const memoryAddrs = useMemo(() => [...new Set(addresses.memory)].sort(), [addresses.memory]);
  const timerAddrs = useMemo(() => [...new Set(addresses.timers)].sort(), [addresses.timers]);
  const counterAddrs = useMemo(() => [...new Set(addresses.counters)].sort(), [addresses.counters]);
  const registerAddrs = useMemo(() => [...new Set(addresses.registers)].sort(), [addresses.registers]);

  const isRunning = simMode === "running";
  const isStopped = simMode === "stopped";
  const disabled = isStopped;

  const handleToggle = useCallback(
    (addr) => dispatch({ type: "TOGGLE_INPUT", payload: addr }),
    [dispatch]
  );
  const handleAnalog = useCallback(
    (addr, val) => dispatch({ type: "SET_ANALOG_INPUT", payload: { address: addr, value: val } }),
    [dispatch]
  );
  const handleRegister = useCallback(
    (addr, val) => dispatch({ type: "SET_REGISTER", payload: { address: addr, value: val } }),
    [dispatch]
  );
  const handleStep = useCallback(() => {
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Step executed." } });
    // The actual step is done in EditorPage — this just logs
  }, [dispatch]);

  return (
    <div className="sim-panel" data-testid="simulator-panel">
      {/* ── Top control bar ── */}
      <div className="sim-control-bar" data-testid="sim-control-bar">
        <div className="flex items-center gap-1">
          <button
            className={`sim-ctrl-btn ${isRunning ? "active-run" : ""}`}
            onClick={startSimulation}
            disabled={isRunning}
            data-testid="sim-btn-run"
          >
            <Play size={12} />
            <span>Run</span>
          </button>
          <button
            className="sim-ctrl-btn"
            onClick={pauseSimulation}
            disabled={!isRunning}
            data-testid="sim-btn-pause"
          >
            <Pause size={12} />
            <span>Pause</span>
          </button>
          <button
            className="sim-ctrl-btn"
            onClick={handleStep}
            disabled={isRunning}
            data-testid="sim-btn-step"
          >
            <SkipForward size={12} />
            <span>Step</span>
          </button>
          <button
            className="sim-ctrl-btn stop"
            onClick={stopSimulation}
            disabled={isStopped}
            data-testid="sim-btn-stop"
          >
            <Square size={12} />
            <span>Stop</span>
          </button>
          <button
            className="sim-ctrl-btn"
            onClick={stopSimulation}
            data-testid="sim-btn-reset"
          >
            <RotateCcw size={12} />
          </button>
        </div>
        <div className="sim-status-area">
          <div className={`sim-status-dot ${isRunning ? "running" : isStopped ? "" : "paused"}`} />
          <span className="sim-status-text" data-testid="sim-mode-label">
            {isRunning ? "RUNNING" : isStopped ? "STOPPED" : "PAUSED"}
          </span>
          <span className="sim-scan-counter" data-testid="sim-scan-count">
            Scan: {scanCount}
          </span>
        </div>
      </div>

      {/* ── I/O sections — horizontal scroll ── */}
      <div className="sim-io-sections">
        {/* Digital Inputs */}
        <div className="sim-section">
          <SectionHeader title="DIGITAL INPUTS" hint="Toggle" count={inputAddrs.length} />
          <div className="sim-io-row">
            {inputAddrs.map((addr) => (
              <DigitalToggle
                key={addr}
                addr={addr}
                isOn={!!simState.inputs[addr]}
                disabled={disabled}
                onToggle={handleToggle}
              />
            ))}
          </div>
        </div>

        {/* Analog Inputs */}
        {analogAddrs.length > 0 && (
          <div className="sim-section">
            <SectionHeader title="ANALOG INPUTS" hint="0–1023" count={analogAddrs.length} />
            <div className="sim-analog-row">
              {analogAddrs.map((addr) => (
                <AnalogSlider
                  key={addr}
                  addr={addr}
                  value={simState.analogs?.[addr] || 0}
                  disabled={disabled}
                  onChange={handleAnalog}
                />
              ))}
            </div>
          </div>
        )}

        {/* Digital Outputs */}
        <div className="sim-section">
          <SectionHeader title="DIGITAL OUTPUTS" count={outputAddrs.length} />
          <div className="sim-io-row">
            {outputAddrs.map((addr) => (
              <LEDIndicator
                key={addr}
                addr={addr}
                isOn={!!simState.outputs[addr]}
                color="green"
              />
            ))}
          </div>
        </div>

        {/* Internal Relays */}
        {memoryAddrs.length > 0 && (
          <div className="sim-section">
            <SectionHeader title="RELAYS (M)" count={memoryAddrs.length} />
            <div className="sim-io-row">
              {memoryAddrs.map((addr) => (
                <LEDIndicator
                  key={addr}
                  addr={addr}
                  isOn={!!simState.memory[addr]}
                  color="amber"
                  testId={`sim-memory-${addr}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Timers */}
        {timerAddrs.length > 0 && (
          <div className="sim-section">
            <SectionHeader title="TIMERS (T)" count={timerAddrs.length} />
            <div className="sim-tc-row">
              {timerAddrs.map((addr) => (
                <TimerPanel
                  key={addr}
                  addr={addr}
                  timer={simState.timers[addr] || { value: 0, preset: 0, done: false, running: false }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Counters */}
        {counterAddrs.length > 0 && (
          <div className="sim-section">
            <SectionHeader title="COUNTERS (C)" count={counterAddrs.length} />
            <div className="sim-tc-row">
              {counterAddrs.map((addr) => (
                <CounterPanel
                  key={addr}
                  addr={addr}
                  counter={simState.counters[addr] || { value: 0, preset: 0, done: false }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Data Registers */}
        {registerAddrs.length > 0 && (
          <div className="sim-section">
            <SectionHeader title="DATA REGISTERS (D)" count={registerAddrs.length} />
            <div className="sim-reg-row">
              {registerAddrs.map((addr) => (
                <RegisterField
                  key={addr}
                  addr={addr}
                  value={simState.registers[addr] || 0}
                  disabled={disabled}
                  onChange={handleRegister}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
