import { useProject } from "@/store/ProjectContext";
import { LadderRung } from "@/components/editor/LadderRung";
import { validateAddress } from "@/lib/validation";
import { useRef, useState, useCallback, useEffect } from "react";

const CONFIG = {
  LEFT_RAIL_X: 60,
  COL_WIDTH: 130,
  NUM_COLS: 7,
  RUNG_HEIGHT: 90,
  BRANCH_HEIGHT: 60,
  TOP_MARGIN: 35,
  RAIL_STROKE: 6,
  RUNG_NUM_WIDTH: 50,
};

export const LadderCanvas = ({ rungPower = {} }) => {
  const { state, dispatch } = useProject();
  const { currentProject, selectedTool, selectedElementId, selectedRungId, simMode, simState } = state;
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const inlineInputRef = useRef(null);
  const [zoom, setZoom] = useState(1);

  // Inline address editor state
  const [editingCell, setEditingCell] = useState(null);
  // editingCell = { rungId, cellKey, cx, cy, address }

  const rungs = currentProject?.rungs || [];

  const rightRailX = CONFIG.LEFT_RAIL_X + CONFIG.NUM_COLS * CONFIG.COL_WIDTH;
  const canvasWidth = rightRailX + 40;

  // Calculate total canvas height
  let totalHeight = CONFIG.TOP_MARGIN;
  const rungPositions = [];
  for (const rung of rungs) {
    const branches = rung.numBranches || 0;
    const height = CONFIG.RUNG_HEIGHT + branches * CONFIG.BRANCH_HEIGHT;
    rungPositions.push({ y: totalHeight, height });
    totalHeight += height;
  }
  totalHeight += 40;

  // Auto-focus the inline input when editing starts
  useEffect(() => {
    if (editingCell && inlineInputRef.current) {
      inlineInputRef.current.focus();
      inlineInputRef.current.select();
    }
  }, [editingCell]);

  // Compute element center coordinates for inline editor
  const getElementCenter = useCallback(
    (rungId, col, row) => {
      const rungIdx = rungs.findIndex((r) => r.id === rungId);
      if (rungIdx < 0) return null;
      const pos = rungPositions[rungIdx];
      if (!pos) return null;
      const baseY = pos.y + CONFIG.RUNG_HEIGHT / 2;
      const cx = CONFIG.LEFT_RAIL_X + col * CONFIG.COL_WIDTH + CONFIG.COL_WIDTH / 2;
      const cy = row === 0 ? baseY : baseY + row * CONFIG.BRANCH_HEIGHT;
      return { cx, cy };
    },
    [rungs, rungPositions]
  );

  // Open inline editor for a cell
  const openInlineEditor = useCallback(
    (rungId, cellKey) => {
      const rung = rungs.find((r) => r.id === rungId);
      const el = rung?.cells?.[cellKey];
      if (!el) return;
      const center = getElementCenter(rungId, el.col, el.row);
      if (!center) return;
      setEditingCell({
        rungId,
        cellKey,
        cx: center.cx,
        cy: center.cy,
        address: el.address,
      });
    },
    [rungs, getElementCenter]
  );

  // Commit inline address change
  const commitInlineEdit = useCallback(() => {
    if (!editingCell) return;
    const addr = editingCell.address.toUpperCase().trim();
    if (addr) {
      dispatch({
        type: "UPDATE_ELEMENT",
        payload: { rungId: editingCell.rungId, cellKey: editingCell.cellKey, changes: { address: addr } },
      });
    }
    setEditingCell(null);
  }, [editingCell, dispatch]);

  // Cancel inline edit
  const cancelInlineEdit = useCallback(() => {
    setEditingCell(null);
  }, []);

  const handleCellClick = useCallback(
    (rungId, col, row) => {
      // If inline editor is open, commit it first
      if (editingCell) commitInlineEdit();

      dispatch({ type: "SELECT_RUNG", payload: rungId });

      if (!selectedTool) {
        const rung = rungs.find((r) => r.id === rungId);
        const key = `${row}-${col}`;
        const el = rung?.cells?.[key];
        if (el) {
          dispatch({ type: "SELECT_ELEMENT", payload: el.id });
        } else {
          dispatch({ type: "SELECT_ELEMENT", payload: null });
        }
        return;
      }

      // Place element — enforce rules
      const isOutput = ["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(selectedTool);
      const outputCol = CONFIG.NUM_COLS - 1;
      if (isOutput && col !== outputCol) return;
      if (!isOutput && col === outputCol) return;

      const rung = rungs.find((r) => r.id === rungId);
      const key = `${row}-${col}`;
      if (rung?.cells?.[key]) {
        dispatch({ type: "REMOVE_ELEMENT", payload: { rungId, cellKey: key } });
      }

      dispatch({
        type: "PLACE_ELEMENT",
        payload: { rungId, col, row, type: selectedTool },
      });

      // Auto-open inline address editor on newly placed element
      setTimeout(() => {
        openInlineEditor(rungId, key);
      }, 120);
    },
    [selectedTool, rungs, dispatch, editingCell, commitInlineEdit, openInlineEditor]
  );

  // Double-click opens inline editor on existing element
  const handleDoubleClick = useCallback(
    (rungId, col, row) => {
      const rung = rungs.find((r) => r.id === rungId);
      const key = `${row}-${col}`;
      const el = rung?.cells?.[key];
      if (el) {
        dispatch({ type: "SELECT_ELEMENT", payload: el.id });
        dispatch({ type: "SELECT_RUNG", payload: rungId });
        openInlineEditor(rungId, key);
      }
    },
    [rungs, dispatch, openInlineEditor]
  );

  const handleWheel = useCallback((e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom((z) => Math.max(0.5, Math.min(2, z - e.deltaY * 0.001)));
    }
  }, []);

  // Commit on blur, but not if focus moved to a related element
  const handleInlineBlur = useCallback(
    (e) => {
      // If focus stays inside the overlay, don't commit
      const related = e.relatedTarget;
      if (related && e.currentTarget?.parentNode?.contains(related)) return;
      commitInlineEdit();
    },
    [commitInlineEdit]
  );

  // Inline editor key handler
  const handleInlineKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitInlineEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelInlineEdit();
    } else if (e.key === "Tab") {
      e.preventDefault();
      commitInlineEdit();
    }
  };

  // Inline input validation styling
  const inlineValidation = editingCell ? validateAddress(editingCell.address) : null;

  return (
    <div
      className="editor-canvas ladder-canvas-container"
      ref={containerRef}
      onWheel={handleWheel}
      style={{ cursor: selectedTool ? "crosshair" : "default" }}
      data-testid="ladder-canvas"
    >
      {/* Inner wrapper so the overlay scrolls with the SVG */}
      <div style={{ position: "relative", display: "inline-block" }}>
        <svg
          ref={svgRef}
          width={canvasWidth * zoom}
          height={totalHeight * zoom}
          viewBox={`0 0 ${canvasWidth} ${totalHeight}`}
          style={{ minWidth: canvasWidth * zoom, minHeight: totalHeight * zoom }}
        >
          {/* Left Rail — bus bar */}
          <rect
            x={CONFIG.LEFT_RAIL_X - CONFIG.RAIL_STROKE / 2}
            y={CONFIG.TOP_MARGIN - 4}
            width={CONFIG.RAIL_STROKE}
            height={totalHeight - CONFIG.TOP_MARGIN - 12}
            fill="#111827"
            data-testid="left-rail"
          />
          {/* Right Rail — bus bar */}
          <rect
            x={rightRailX - CONFIG.RAIL_STROKE / 2}
            y={CONFIG.TOP_MARGIN - 4}
            width={CONFIG.RAIL_STROKE}
            height={totalHeight - CONFIG.TOP_MARGIN - 12}
            fill="#111827"
            data-testid="right-rail"
          />

          {/* L+ and L- labels */}
          <text x={CONFIG.LEFT_RAIL_X} y={CONFIG.TOP_MARGIN - 10} textAnchor="middle" fontSize="12" fontFamily="'Barlow', sans-serif" fontWeight="700" fill="#111827">
            L+
          </text>
          <text x={rightRailX} y={CONFIG.TOP_MARGIN - 10} textAnchor="middle" fontSize="12" fontFamily="'Barlow', sans-serif" fontWeight="700" fill="#111827">
            L-
          </text>

          {/* Rungs */}
          {rungs.map((rung, i) => (
            <LadderRung
              key={rung.id}
              rung={rung}
              config={CONFIG}
              position={rungPositions[i]}
              rightRailX={rightRailX}
              onCellClick={handleCellClick}
              onDoubleClick={handleDoubleClick}
              selectedElementId={selectedElementId}
              selectedRungId={selectedRungId}
              selectedTool={selectedTool}
              isSimulating={simMode !== "stopped"}
              rungEnergized={!!rungPower[rung.id]}
              simState={simState}
            />
          ))}
        </svg>

        {/* ── Inline Address Editor Overlay ── */}
        {editingCell && (
          <div
            className="address-edit-overlay"
            style={{
              position: "absolute",
              left: `${editingCell.cx * zoom - 48}px`,
              top: `${editingCell.cy * zoom - 42}px`,
              zIndex: 50,
            }}
            data-testid="inline-address-editor"
          >
            <input
              ref={inlineInputRef}
              className="address-edit-input"
              value={editingCell.address}
              onChange={(e) =>
                setEditingCell((prev) => (prev ? { ...prev, address: e.target.value.toUpperCase() } : null))
              }
              onKeyDown={handleInlineKeyDown}
              onBlur={handleInlineBlur}
              spellCheck={false}
              autoComplete="off"
              style={{
                borderColor: inlineValidation?.valid ? "#16A34A" : editingCell.address.length > 0 ? "#EF4444" : "#D1D5DB",
              }}
              data-testid="inline-address-input"
            />
            <div className="address-edit-hint">
              {inlineValidation?.valid ? (
                <span className="text-green-600">{inlineValidation.label} #{inlineValidation.number}</span>
              ) : editingCell.address.length > 0 ? (
                <span className="text-red-500">{inlineValidation?.error}</span>
              ) : (
                <span>X0 Y0 M0 T0 C0 D0</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
