import React, { useState } from "react";
import { useProject } from "@/store/ProjectContext";
import { toExportJSON } from "@/lib/projectSchema";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Play, Pause, Square, SkipForward, Save, FolderOpen,
  Plus, Trash2, ArrowUp, ArrowDown, Download, Cpu, RotateCcw,
  Copy, Settings,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SaveAsDialog } from "@/components/editor/SaveAsDialog";
import { ProjectSettingsDialog } from "@/components/editor/ProjectSettingsDialog";

function ToolBtn({ icon: Icon, label, onClick, className = "", testId, disabled = false }) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            className={`toolbar-btn ${className}`}
            onClick={onClick}
            data-testid={testId}
            disabled={disabled}
            style={{ opacity: disabled ? 0.4 : 1 }}
          >
            <Icon size={15} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs">{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ToolBtnText({ icon: Icon, label, text, onClick, className = "", testId }) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button className={`toolbar-btn ${className}`} onClick={onClick} data-testid={testId}>
            <Icon size={14} />
            <span>{text}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs">{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export const Toolbar = ({ onStep }) => {
  const navigate = useNavigate();
  const { state, dispatch, saveProject, startSimulation, stopSimulation, pauseSimulation } = useProject();
  const { currentProject, simMode, selectedRungId, isDirty } = state;

  const [showSaveAs, setShowSaveAs] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // ── Save ──
  const handleSave = () => {
    if (!currentProject) return;
    saveProject();
    toast.success("Project saved");
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Project saved." } });
  };

  // ── Export ──
  const handleExport = () => {
    if (!currentProject) return;
    const exportData = toExportJSON(currentProject);
    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentProject.name.replace(/\s+/g, "_")}.plcduino.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Project exported");
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Project exported to JSON." } });
  };

  // ── Rung ops ──
  const handleAddRung = () => {
    const idx = currentProject?.rungs?.findIndex((r) => r.id === selectedRungId);
    dispatch({ type: "ADD_RUNG", payload: { afterIndex: idx >= 0 ? idx : (currentProject?.rungs?.length || 1) - 1 } });
  };

  const handleDeleteRung = () => {
    if (!selectedRungId) { toast.error("Select a rung first"); return; }
    dispatch({ type: "DELETE_RUNG", payload: selectedRungId });
  };

  const handleMoveRung = (dir) => {
    if (!selectedRungId) return;
    dispatch({ type: "MOVE_RUNG", payload: { rungId: selectedRungId, direction: dir } });
  };

  // ── Keyboard shortcut: Ctrl+S ──
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "S") {
        e.preventDefault();
        setShowSaveAs(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const isRunning = simMode === "running";
  const isPaused = simMode === "paused";
  const isStopped = simMode === "stopped";

  return (
    <>
      <div className="editor-toolbar" data-testid="editor-toolbar">
        {/* Brand */}
        <div className="flex items-center gap-2 mr-3 cursor-pointer" onClick={() => navigate("/")} data-testid="toolbar-home">
          <Cpu size={16} className="text-green-600" />
          <span className="font-heading font-bold text-xs tracking-tight">
            PLC<span className="text-green-600">Duino</span>
          </span>
        </div>

        <div className="toolbar-separator" />

        {/* File */}
        <div className="toolbar-group">
          <ToolBtn icon={FolderOpen} label="Open Project" onClick={() => navigate("/")} testId="btn-open-project" />
          <ToolBtn icon={Save} label="Save (Ctrl+S)" onClick={handleSave} testId="btn-save" />
          <ToolBtn icon={Copy} label="Save As (Ctrl+Shift+S)" onClick={() => setShowSaveAs(true)} testId="btn-save-as" />
          <ToolBtn icon={Download} label="Export JSON" onClick={handleExport} testId="btn-export" />
        </div>

        <div className="toolbar-separator" />

        {/* Edit - Rung operations */}
        <div className="toolbar-group">
          <ToolBtnText icon={Plus} label="Add Rung" text="Rung" onClick={handleAddRung} testId="btn-add-rung" />
          <ToolBtn icon={Trash2} label="Delete Rung" onClick={handleDeleteRung} testId="btn-delete-rung" />
          <ToolBtn icon={ArrowUp} label="Move Rung Up" onClick={() => handleMoveRung(-1)} testId="btn-move-rung-up" />
          <ToolBtn icon={ArrowDown} label="Move Rung Down" onClick={() => handleMoveRung(1)} testId="btn-move-rung-down" />
        </div>

        <div className="toolbar-separator" />

        {/* Simulation */}
        <div className="toolbar-group">
          <ToolBtn
            icon={Play}
            label="Run Simulation"
            onClick={startSimulation}
            className="sim-run"
            testId="btn-run-sim"
            disabled={isRunning}
          />
          <ToolBtn
            icon={Pause}
            label="Pause Simulation"
            onClick={pauseSimulation}
            testId="btn-pause-sim"
            disabled={!isRunning}
          />
          <ToolBtn
            icon={SkipForward}
            label="Step"
            onClick={onStep}
            testId="btn-step-sim"
            disabled={isRunning}
          />
          <ToolBtn
            icon={Square}
            label="Stop Simulation"
            onClick={stopSimulation}
            className="sim-stop"
            testId="btn-stop-sim"
            disabled={isStopped}
          />
          <ToolBtn
            icon={RotateCcw}
            label="Reset Simulation"
            onClick={stopSimulation}
            testId="btn-reset-sim"
          />
        </div>

        <div className="toolbar-separator" />

        {/* Sim status */}
        <div className="flex items-center gap-2 ml-2">
          <div
            className={`w-2 h-2 rounded-full ${
              isRunning ? "bg-green-500 animate-pulse" : isPaused ? "bg-yellow-500" : "bg-gray-300"
            }`}
          />
          <span className="text-xs text-gray-500 font-heading" data-testid="sim-status">
            {isRunning ? "RUN" : isPaused ? "PAUSE" : "STOP"}
          </span>
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* ── Save status + Project name ── */}
        <div className="flex items-center gap-2">
          {/* Save status indicator */}
          <div className="save-status-indicator" data-testid="save-status">
            <div className={`save-status-dot ${isDirty ? "unsaved" : "saved"}`} />
            <span className={`save-status-text ${isDirty ? "unsaved" : "saved"}`}>
              {isDirty ? "Unsaved" : "Saved"}
            </span>
          </div>

          {/* Project name — click to open settings */}
          <button
            className="toolbar-project-name"
            onClick={() => setShowSettings(true)}
            data-testid="project-name-toolbar"
            title="Project Settings"
          >
            <span className="truncate max-w-[180px]">
              {currentProject?.name || ""}
            </span>
            <Settings size={12} className="text-gray-400 flex-shrink-0" />
          </button>
        </div>
      </div>

      {/* Dialogs */}
      <SaveAsDialog open={showSaveAs} onClose={() => setShowSaveAs(false)} />
      <ProjectSettingsDialog open={showSettings} onClose={() => setShowSettings(false)} />
    </>
  );
};
