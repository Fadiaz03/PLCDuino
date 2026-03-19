import { useState } from "react";
import { useProject } from "@/store/ProjectContext";
import { ChevronDown, ChevronRight, GitBranch } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

function ContactNOIcon({ size = 28 }) {
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 40 26">
      <line x1="0" y1="13" x2="12" y2="13" stroke="#333" strokeWidth="2" />
      <line x1="12" y1="4" x2="12" y2="22" stroke="#333" strokeWidth="2" />
      <line x1="28" y1="4" x2="28" y2="22" stroke="#333" strokeWidth="2" />
      <line x1="28" y1="13" x2="40" y2="13" stroke="#333" strokeWidth="2" />
    </svg>
  );
}

function ContactNCIcon({ size = 28 }) {
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 40 26">
      <line x1="0" y1="13" x2="12" y2="13" stroke="#333" strokeWidth="2" />
      <line x1="12" y1="4" x2="12" y2="22" stroke="#333" strokeWidth="2" />
      <line x1="28" y1="4" x2="28" y2="22" stroke="#333" strokeWidth="2" />
      <line x1="12" y1="22" x2="28" y2="4" stroke="#333" strokeWidth="2" />
      <line x1="28" y1="13" x2="40" y2="13" stroke="#333" strokeWidth="2" />
    </svg>
  );
}

function CoilIcon({ size = 28, letter = "" }) {
  return (
    <svg width={size} height={size * 0.65} viewBox="0 0 40 26">
      <line x1="0" y1="13" x2="10" y2="13" stroke="#333" strokeWidth="2" />
      <path d="M 10,4 A 9,9 0 0,0 10,22" fill="none" stroke="#333" strokeWidth="2" />
      <path d="M 30,4 A 9,9 0 0,1 30,22" fill="none" stroke="#333" strokeWidth="2" />
      <line x1="30" y1="13" x2="40" y2="13" stroke="#333" strokeWidth="2" />
      {letter && <text x="20" y="17" textAnchor="middle" fontSize="10" fontWeight="600" fill="#333">{letter}</text>}
    </svg>
  );
}

function BlockIcon({ size = 28, letter = "T" }) {
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 40 30">
      <line x1="0" y1="15" x2="6" y2="15" stroke="#333" strokeWidth="2" />
      <rect x="6" y="2" width="28" height="26" fill="white" stroke="#333" strokeWidth="2" />
      <text x="20" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#333">{letter}</text>
      <line x1="34" y1="15" x2="40" y2="15" stroke="#333" strokeWidth="2" />
    </svg>
  );
}

const TOOL_ITEMS = [
  { type: "NO", label: "NO Contact", desc: "Normally Open", icon: ContactNOIcon, category: "contact" },
  { type: "NC", label: "NC Contact", desc: "Normally Closed", icon: ContactNCIcon, category: "contact" },
  { type: "COIL", label: "Coil", desc: "Output Coil", icon: () => <CoilIcon />, category: "output" },
  { type: "SET", label: "Set (S)", desc: "Latch Output", icon: () => <CoilIcon letter="S" />, category: "output" },
  { type: "RESET", label: "Reset (R)", desc: "Unlatch Output", icon: () => <CoilIcon letter="R" />, category: "output" },
  { type: "KEEP", label: "Keep (K)", desc: "Toggle Latch", icon: () => <CoilIcon letter="K" />, category: "output" },
  { type: "TIMER", label: "Timer (TON)", desc: "On-Delay Timer", icon: () => <BlockIcon letter="T" />, category: "function" },
  { type: "COUNTER", label: "Counter (CTU)", desc: "Count Up", icon: () => <BlockIcon letter="C" />, category: "function" },
];

export const LeftSidebar = () => {
  const { state, dispatch } = useProject();
  const { currentProject, selectedTool, selectedRungId } = state;
  const [projectOpen, setProjectOpen] = useState(true);
  const [toolboxOpen, setToolboxOpen] = useState(true);

  const handleSelectTool = (type) => {
    dispatch({ type: "SELECT_TOOL", payload: state.selectedTool === type ? null : type });
  };

  const handleRungClick = (rungId) => {
    dispatch({ type: "SELECT_RUNG", payload: rungId });
  };

  const handleAddBranch = (rungId) => {
    dispatch({
      type: "ADD_BRANCH",
      payload: { rungId, startCol: 0, endCol: 5 },
    });
  };

  const contacts = TOOL_ITEMS.filter((t) => t.category === "contact");
  const outputs = TOOL_ITEMS.filter((t) => t.category === "output");
  const functions = TOOL_ITEMS.filter((t) => t.category === "function");

  return (
    <div className="editor-left-sidebar" data-testid="left-sidebar">
      <ScrollArea className="h-full">
        {/* Project Explorer */}
        <div className="sidebar-section">
          <div className="sidebar-header" onClick={() => setProjectOpen(!projectOpen)}>
            <span>Project Explorer</span>
            {projectOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </div>
          {projectOpen && (
            <div className="sidebar-content">
              {currentProject?.rungs?.map((rung) => (
                <div
                  key={rung.id}
                  className={`flex items-center justify-between px-2 py-1.5 text-xs cursor-pointer border-l-2 ${
                    selectedRungId === rung.id
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-transparent hover:bg-gray-50"
                  }`}
                  onClick={() => handleRungClick(rung.id)}
                  data-testid={`rung-tree-${rung.number}`}
                >
                  <span className="font-mono">
                    Rung {String(rung.number).padStart(3, "0")}
                  </span>
                  <button
                    className="text-gray-400 hover:text-blue-500 p-0.5"
                    onClick={(e) => { e.stopPropagation(); handleAddBranch(rung.id); }}
                    title="Add parallel branch"
                    data-testid={`btn-add-branch-${rung.number}`}
                  >
                    <GitBranch size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <Separator />

        {/* Instruction Toolbox */}
        <div className="sidebar-section">
          <div className="sidebar-header" onClick={() => setToolboxOpen(!toolboxOpen)}>
            <span>Instruction Toolbox</span>
            {toolboxOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </div>
          {toolboxOpen && (
            <div className="sidebar-content">
              <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-1 px-1">
                Contacts
              </p>
              {contacts.map((tool) => (
                <ToolItem
                  key={tool.type}
                  tool={tool}
                  selected={selectedTool === tool.type}
                  onClick={() => handleSelectTool(tool.type)}
                />
              ))}

              <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mt-3 mb-1 px-1">
                Outputs
              </p>
              {outputs.map((tool) => (
                <ToolItem
                  key={tool.type}
                  tool={tool}
                  selected={selectedTool === tool.type}
                  onClick={() => handleSelectTool(tool.type)}
                />
              ))}

              <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mt-3 mb-1 px-1">
                Function Blocks
              </p>
              {functions.map((tool) => (
                <ToolItem
                  key={tool.type}
                  tool={tool}
                  selected={selectedTool === tool.type}
                  onClick={() => handleSelectTool(tool.type)}
                />
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};

function ToolItem({ tool, selected, onClick }) {
  const Icon = tool.icon;
  return (
    <div
      className={`toolbox-item ${selected ? "selected" : ""}`}
      onClick={onClick}
      data-testid={`tool-${tool.type.toLowerCase()}`}
    >
      <div className="toolbox-icon">
        <Icon />
      </div>
      <div>
        <div className="text-xs font-medium">{tool.label}</div>
        <div className="text-[10px] text-gray-400">{tool.desc}</div>
      </div>
    </div>
  );
}
