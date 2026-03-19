import { useMemo } from "react";
import { useProject } from "@/store/ProjectContext";
import { collectAddresses } from "@/lib/simulationEngine";
import { ScrollArea } from "@/components/ui/scroll-area";

export const SimulatorPanel = () => {
  const { state, dispatch } = useProject();
  const { currentProject, simState, simMode } = state;

  const addresses = useMemo(
    () => (currentProject ? collectAddresses(currentProject.rungs) : { inputs: [], outputs: [], memory: [], timers: [], counters: [] }),
    [currentProject]
  );

  // Add default inputs X0-X7 if not in project
  const inputAddresses = useMemo(() => {
    const defaults = ["X0", "X1", "X2", "X3", "X4", "X5", "X6", "X7"];
    const all = new Set([...defaults, ...addresses.inputs]);
    return [...all].sort();
  }, [addresses.inputs]);

  const outputAddresses = useMemo(() => {
    const defaults = ["Y0", "Y1", "Y2", "Y3"];
    const all = new Set([...defaults, ...addresses.outputs]);
    return [...all].sort();
  }, [addresses.outputs]);

  const handleToggleInput = (addr) => {
    if (simMode === "stopped") return;
    dispatch({ type: "TOGGLE_INPUT", payload: addr });
  };

  return (
    <ScrollArea className="h-full" data-testid="simulator-panel">
      <div className="space-y-4">
        {/* Inputs */}
        <div>
          <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
            Digital Inputs (Click to toggle)
          </p>
          <div className="sim-io-grid">
            {inputAddresses.map((addr) => {
              const isOn = !!simState.inputs[addr];
              return (
                <div
                  key={addr}
                  className={`sim-io-item ${isOn ? "on" : ""}`}
                  onClick={() => handleToggleInput(addr)}
                  data-testid={`sim-input-${addr}`}
                >
                  <div className="io-indicator" />
                  <span className="text-[10px] font-semibold">{addr}</span>
                  <span className="text-[9px] text-gray-400">{isOn ? "ON" : "OFF"}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Outputs */}
        <div>
          <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
            Digital Outputs
          </p>
          <div className="sim-io-grid">
            {outputAddresses.map((addr) => {
              const isOn = !!simState.outputs[addr];
              return (
                <div
                  key={addr}
                  className={`sim-io-item ${isOn ? "on" : ""}`}
                  data-testid={`sim-output-${addr}`}
                >
                  <div className="io-indicator" />
                  <span className="text-[10px] font-semibold">{addr}</span>
                  <span className="text-[9px] text-gray-400">{isOn ? "ON" : "OFF"}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Memory */}
        {addresses.memory.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
              Internal Relays (M)
            </p>
            <div className="sim-io-grid">
              {addresses.memory.map((addr) => {
                const isOn = !!simState.memory[addr];
                return (
                  <div key={addr} className={`sim-io-item ${isOn ? "on" : ""}`} data-testid={`sim-memory-${addr}`}>
                    <div className="io-indicator" />
                    <span className="text-[10px] font-semibold">{addr}</span>
                    <span className="text-[9px] text-gray-400">{isOn ? "ON" : "OFF"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Timers */}
        {addresses.timers.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
              Timers (T)
            </p>
            <div className="space-y-1">
              {addresses.timers.map((addr) => {
                const t = simState.timers[addr] || { value: 0, preset: 0, done: false };
                return (
                  <div key={addr} className="flex items-center gap-3 px-2 py-1 bg-white border border-gray-200 text-xs" data-testid={`sim-timer-${addr}`}>
                    <span className="font-mono font-semibold w-8">{addr}</span>
                    <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full transition-[width] duration-200"
                        style={{ width: `${t.preset > 0 ? (t.value / t.preset) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-gray-500 w-16 text-right">
                      {t.value}/{t.preset}
                    </span>
                    <div className={`w-2 h-2 rounded-full ${t.done ? "bg-green-500" : "bg-gray-300"}`} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Counters */}
        {addresses.counters.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
              Counters (C)
            </p>
            <div className="space-y-1">
              {addresses.counters.map((addr) => {
                const c = simState.counters[addr] || { value: 0, preset: 0, done: false };
                return (
                  <div key={addr} className="flex items-center gap-3 px-2 py-1 bg-white border border-gray-200 text-xs" data-testid={`sim-counter-${addr}`}>
                    <span className="font-mono font-semibold w-8">{addr}</span>
                    <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-[width] duration-200"
                        style={{ width: `${c.preset > 0 ? (c.value / c.preset) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-gray-500 w-16 text-right">
                      {c.value}/{c.preset}
                    </span>
                    <div className={`w-2 h-2 rounded-full ${c.done ? "bg-blue-500" : "bg-gray-300"}`} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {simMode === "stopped" && (
          <p className="text-[10px] text-gray-400 italic">
            Start the simulation to interact with inputs and see outputs.
          </p>
        )}
      </div>
    </ScrollArea>
  );
};
