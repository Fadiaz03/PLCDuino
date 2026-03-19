import { useProject } from "@/store/ProjectContext";
import { validateAddress } from "@/lib/validation";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { AlertCircle, Trash2 } from "lucide-react";

export const RightSidebar = () => {
  const { state, dispatch, ELEMENT_TYPES, NUM_COLS } = useProject();
  const { currentProject, selectedElementId, selectedRungId } = state;

  // Find selected element
  let selectedElement = null;
  let selectedRung = null;
  let selectedCellKey = null;

  if (currentProject && selectedElementId) {
    for (const rung of currentProject.rungs) {
      for (const [key, el] of Object.entries(rung.cells || {})) {
        if (el.id === selectedElementId) {
          selectedElement = el;
          selectedRung = rung;
          selectedCellKey = key;
          break;
        }
      }
      if (selectedElement) break;
    }
  }

  // Find selected rung for rung properties
  const rungForComment = currentProject?.rungs?.find((r) => r.id === selectedRungId);

  const handleAddressChange = (newAddress) => {
    if (!selectedRung || !selectedCellKey) return;
    dispatch({
      type: "UPDATE_ELEMENT",
      payload: { rungId: selectedRung.id, cellKey: selectedCellKey, changes: { address: newAddress.toUpperCase() } },
    });
  };

  const handleLabelChange = (newLabel) => {
    if (!selectedRung || !selectedCellKey) return;
    dispatch({
      type: "UPDATE_ELEMENT",
      payload: { rungId: selectedRung.id, cellKey: selectedCellKey, changes: { label: newLabel } },
    });
  };

  const handleParamChange = (key, value) => {
    if (!selectedRung || !selectedCellKey || !selectedElement) return;
    const params = { ...selectedElement.params, [key]: parseInt(value, 10) || 0 };
    dispatch({
      type: "UPDATE_ELEMENT",
      payload: { rungId: selectedRung.id, cellKey: selectedCellKey, changes: { params } },
    });
  };

  const handleDelete = () => {
    if (!selectedRung || !selectedCellKey) return;
    dispatch({ type: "REMOVE_ELEMENT", payload: { rungId: selectedRung.id, cellKey: selectedCellKey } });
  };

  const handleRungCommentChange = (comment) => {
    if (!rungForComment) return;
    dispatch({ type: "UPDATE_RUNG_COMMENT", payload: { rungId: rungForComment.id, comment } });
  };

  const addrValidation = selectedElement ? validateAddress(selectedElement.address) : null;

  return (
    <div className="editor-right-sidebar" data-testid="right-sidebar">
      <ScrollArea className="h-full">
        <div className="sidebar-section">
          <div className="sidebar-header">
            <span>Properties</span>
          </div>
        </div>

        {selectedElement ? (
          <div className="p-3">
            {/* Element type badge */}
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center px-2 py-0.5 text-xs font-heading font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                {ELEMENT_TYPES[selectedElement.type]?.label || selectedElement.type}
              </span>
              <button
                onClick={handleDelete}
                className="text-gray-400 hover:text-red-500 p-1"
                data-testid="btn-delete-element"
              >
                <Trash2 size={14} />
              </button>
            </div>

            <Separator className="mb-3" />

            {/* Address */}
            <div className="property-row">
              <label className="property-label">Address</label>
              <input
                className="property-input"
                value={selectedElement.address}
                onChange={(e) => handleAddressChange(e.target.value)}
                placeholder="e.g. X0, Y0, M0"
                data-testid="input-element-address"
              />
            </div>
            {addrValidation && !addrValidation.valid && (
              <div className="flex items-center gap-1 text-red-500 text-[10px] mt-1 ml-[78px]">
                <AlertCircle size={10} />
                <span>{addrValidation.error}</span>
              </div>
            )}
            {addrValidation && addrValidation.valid && (
              <div className="text-[10px] text-gray-400 mt-1 ml-[78px]">
                {addrValidation.label} #{addrValidation.number}
              </div>
            )}

            {/* Label / Comment */}
            <div className="property-row mt-2">
              <label className="property-label">Label</label>
              <input
                className="property-input"
                value={selectedElement.label || ""}
                onChange={(e) => handleLabelChange(e.target.value)}
                placeholder="Optional label"
                data-testid="input-element-label"
                style={{ fontFamily: "'Inter', sans-serif" }}
              />
            </div>

            {/* Position info */}
            <div className="property-row mt-2">
              <label className="property-label">Position</label>
              <span className="text-xs font-mono text-gray-500">
                Row {selectedElement.row}, Col {selectedElement.col}
              </span>
            </div>

            {/* Timer params */}
            {selectedElement.type === "TIMER" && (
              <>
                <Separator className="my-3" />
                <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
                  Timer Parameters
                </p>
                <div className="property-row">
                  <label className="property-label">Preset</label>
                  <input
                    className="property-input"
                    type="number"
                    min="1"
                    value={selectedElement.params?.preset || 10}
                    onChange={(e) => handleParamChange("preset", e.target.value)}
                    data-testid="input-timer-preset"
                  />
                </div>
                <div className="property-row mt-1">
                  <label className="property-label">Time Base</label>
                  <input
                    className="property-input"
                    type="number"
                    min="1"
                    value={selectedElement.params?.timeBase || 100}
                    onChange={(e) => handleParamChange("timeBase", e.target.value)}
                    data-testid="input-timer-timebase"
                  />
                </div>
                <div className="text-[10px] text-gray-400 mt-1 ml-[78px]">
                  Delay = Preset x TimeBase ms
                </div>
              </>
            )}

            {/* Counter params */}
            {selectedElement.type === "COUNTER" && (
              <>
                <Separator className="my-3" />
                <p className="text-[10px] text-gray-400 uppercase font-heading tracking-wider mb-2">
                  Counter Parameters
                </p>
                <div className="property-row">
                  <label className="property-label">Preset</label>
                  <input
                    className="property-input"
                    type="number"
                    min="1"
                    value={selectedElement.params?.preset || 10}
                    onChange={(e) => handleParamChange("preset", e.target.value)}
                    data-testid="input-counter-preset"
                  />
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="p-3 text-xs text-gray-400">
            <p>Select an element on the ladder to edit its properties.</p>
            <p className="mt-2 text-[10px]">
              Click a contact or coil on the ladder diagram to see and modify its address, label, and parameters.
            </p>
          </div>
        )}

        <Separator />

        {/* Rung properties */}
        <div className="sidebar-section">
          <div className="sidebar-header">
            <span>Rung Comment</span>
          </div>
          <div className="p-3">
            {rungForComment ? (
              <div>
                <div className="text-[10px] text-gray-400 mb-1 font-mono">
                  Rung {String(rungForComment.number).padStart(3, "0")}
                </div>
                <textarea
                  className="w-full h-16 px-2 py-1.5 text-xs border border-gray-300 resize-none focus:border-blue-500 focus:outline-none"
                  value={rungForComment.comment || ""}
                  onChange={(e) => handleRungCommentChange(e.target.value)}
                  placeholder="Add rung comment..."
                  data-testid="input-rung-comment"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                />
              </div>
            ) : (
              <p className="text-xs text-gray-400">Select a rung to edit its comment.</p>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};
