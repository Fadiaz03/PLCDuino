import { useState, useMemo, useEffect } from "react";
import { useProject } from "@/store/ProjectContext";
import { generateCode } from "@/lib/codeGenerator";
import { validateProject } from "@/lib/validation";
import { SimulatorPanel } from "@/components/editor/SimulatorPanel";
import { Terminal, Activity, Code, AlertTriangle, Copy } from "lucide-react";
import { toast } from "sonner";

const TABS = [
  { id: "console", label: "Console", icon: Terminal },
  { id: "simulator", label: "Simulator", icon: Activity },
  { id: "code", label: "Code Preview", icon: Code },
  { id: "errors", label: "Errors", icon: AlertTriangle },
];

export const BottomPanel = () => {
  const [activeTab, setActiveTab] = useState("console");
  const { state, dispatch } = useProject();
  const { currentProject, consoleMessages, simMode } = state;

  const code = useMemo(() => generateCode(currentProject), [currentProject]);
  const validation = useMemo(() => validateProject(currentProject), [currentProject]);

  // Auto-switch to simulator tab when simulation starts
  useEffect(() => {
    if (simMode === "running" || simMode === "paused") setActiveTab("simulator");
  }, [simMode]);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    toast.success("Code copied to clipboard");
  };

  return (
    <div className="editor-bottom-panel" data-testid="bottom-panel">
      <div className="bottom-tabs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const errCount = tab.id === "errors" ? validation.errors.length : 0;
          return (
            <button
              key={tab.id}
              className={`bottom-tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              data-testid={`tab-${tab.id}`}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
              {errCount > 0 && (
                <span className="inline-flex items-center justify-center w-4 h-4 text-[9px] font-bold text-white bg-red-500 rounded-full">
                  {errCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="bottom-content">
        {activeTab === "console" && (
          <div data-testid="console-content">
            {consoleMessages.length === 0 ? (
              <p className="text-xs text-gray-400">No messages.</p>
            ) : (
              <div className="space-y-0.5">
                {consoleMessages.map((msg, i) => (
                  <div key={i} className={`console-msg ${msg.type}`}>
                    <span className="text-gray-400 mr-2">
                      {new Date(msg.time).toLocaleTimeString()}
                    </span>
                    {msg.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "simulator" && <SimulatorPanel />}

        {activeTab === "code" && (
          <div data-testid="code-preview-content">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] text-gray-400 uppercase font-heading tracking-wider">
                Arduino Sketch Preview
              </span>
              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-700"
                data-testid="btn-copy-code"
              >
                <Copy size={12} />
                Copy
              </button>
            </div>
            <pre className="code-preview" data-testid="code-preview-block">
              {code}
            </pre>
          </div>
        )}

        {activeTab === "errors" && (
          <div data-testid="errors-content">
            {validation.errors.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-green-600">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                No errors or warnings
              </div>
            ) : (
              <div className="space-y-1">
                {validation.errors.map((err, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 text-xs py-1 border-b border-gray-100 ${
                      err.level === "error" ? "text-red-600" : "text-yellow-600"
                    }`}
                  >
                    <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
                    <span>{err.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
