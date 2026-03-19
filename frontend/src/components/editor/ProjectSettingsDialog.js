import React, { useState, useEffect, useRef } from "react";
import { useProject } from "@/store/ProjectContext";
import { BOARD_TARGETS } from "@/lib/projectSchema";
import { X, Check } from "lucide-react";
import { toast } from "sonner";

export const ProjectSettingsDialog = ({ open, onClose }) => {
  const { state, dispatch } = useProject();
  const { currentProject } = state;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [boardTarget, setBoardTarget] = useState("uno");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open && currentProject) {
      setName(currentProject.name || "");
      setDescription(currentProject.description || "");
      setBoardTarget(currentProject.boardTarget || "uno");
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open, currentProject]);

  const handleApply = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Project name is required");
      return;
    }
    dispatch({
      type: "UPDATE_PROJECT_META",
      payload: { name: trimmed, description: description.trim(), boardTarget },
    });
    toast.success("Project settings updated");
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") handleApply();
    if (e.key === "Escape") onClose();
  };

  if (!open) return null;

  const boards = Object.entries(BOARD_TARGETS);

  return (
    <div className="plc-dialog-backdrop" onClick={onClose} data-testid="project-settings-dialog">
      <div
        className="plc-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 380 }}
        role="dialog"
        aria-modal="true"
        aria-label="Project Settings"
      >
        <div className="plc-dialog-header">
          <span>Project Settings</span>
          <button className="plc-dialog-close" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <div className="plc-dialog-body">
          {/* Name */}
          <div className="mb-3">
            <label className="plc-field-label">Name</label>
            <input
              ref={inputRef}
              className="plc-field-input w-full"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={120}
              spellCheck={false}
              data-testid="settings-name-input"
            />
          </div>

          {/* Description */}
          <div className="mb-3">
            <label className="plc-field-label">Description</label>
            <textarea
              className="plc-field-input w-full"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Optional"
              style={{ resize: "none", height: "auto", minHeight: 48 }}
              data-testid="settings-description-input"
            />
          </div>

          {/* Board Target */}
          <div className="mb-2">
            <label className="plc-field-label">Board Target</label>
            <div className="grid grid-cols-2 gap-1.5 mt-1">
              {boards.map(([key, board]) => (
                <button
                  key={key}
                  className={`plc-board-option ${boardTarget === key ? "selected" : ""}`}
                  onClick={() => setBoardTarget(key)}
                  data-testid={`board-option-${key}`}
                >
                  <span className="font-heading font-semibold text-[11px]">{board.label}</span>
                  <span className="text-[9px] text-gray-400 font-mono">
                    D:{board.digital} A:{board.analog}
                  </span>
                  {boardTarget === key && <Check size={12} className="plc-board-check" />}
                </button>
              ))}
            </div>
          </div>

          {/* Metadata */}
          {currentProject && (
            <div className="mt-3 pt-2 border-t border-gray-100">
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] text-gray-400">
                <div>Schema</div>
                <div className="font-mono">v{currentProject.schemaVersion || 1}</div>
                <div>Created</div>
                <div className="font-mono">{new Date(currentProject.createdAt).toLocaleDateString()}</div>
                <div>Updated</div>
                <div className="font-mono">{new Date(currentProject.updatedAt).toLocaleDateString()}</div>
                {currentProject.savedAt && (
                  <>
                    <div>Last Saved</div>
                    <div className="font-mono">{new Date(currentProject.savedAt).toLocaleString()}</div>
                  </>
                )}
                <div>Rungs</div>
                <div className="font-mono">{currentProject.rungs?.length || 0}</div>
              </div>
            </div>
          )}
        </div>
        <div className="plc-dialog-footer">
          <button className="plc-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="plc-btn-primary" onClick={handleApply} data-testid="settings-apply">
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
