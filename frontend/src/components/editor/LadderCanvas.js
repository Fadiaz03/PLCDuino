import { useProject } from "@/store/ProjectContext";
import { LadderRung } from "@/components/editor/LadderRung";
import { useRef, useState, useCallback } from "react";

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
  const [zoom, setZoom] = useState(1);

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

  const handleCellClick = useCallback(
    (rungId, col, row) => {
      dispatch({ type: "SELECT_RUNG", payload: rungId });

      if (!selectedTool) {
        // Check if there's an element at this position to select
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

      // Place element - enforce placement rules
      const isOutput = ["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(selectedTool);
      const outputCol = CONFIG.NUM_COLS - 1;

      if (isOutput && col !== outputCol) return;
      if (!isOutput && col === outputCol) return;

      // Check if cell is already occupied
      const rung = rungs.find((r) => r.id === rungId);
      const key = `${row}-${col}`;
      if (rung?.cells?.[key]) {
        // Replace existing element
        dispatch({ type: "REMOVE_ELEMENT", payload: { rungId, cellKey: key } });
      }

      dispatch({
        type: "PLACE_ELEMENT",
        payload: { rungId, col, row, type: selectedTool },
      });
    },
    [selectedTool, rungs, dispatch]
  );

  const handleWheel = useCallback((e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom((z) => Math.max(0.5, Math.min(2, z - e.deltaY * 0.001)));
    }
  }, []);

  return (
    <div
      className="editor-canvas ladder-canvas-container"
      ref={containerRef}
      onWheel={handleWheel}
      style={{ cursor: selectedTool ? "crosshair" : "default" }}
      data-testid="ladder-canvas"
    >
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
        <text
          x={CONFIG.LEFT_RAIL_X}
          y={CONFIG.TOP_MARGIN - 10}
          textAnchor="middle"
          fontSize="12"
          fontFamily="'Barlow', sans-serif"
          fontWeight="700"
          fill="#111827"
        >
          L+
        </text>
        <text
          x={rightRailX}
          y={CONFIG.TOP_MARGIN - 10}
          textAnchor="middle"
          fontSize="12"
          fontFamily="'Barlow', sans-serif"
          fontWeight="700"
          fill="#111827"
        >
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
            selectedElementId={selectedElementId}
            selectedRungId={selectedRungId}
            selectedTool={selectedTool}
            isSimulating={simMode !== "stopped"}
            rungEnergized={!!rungPower[rung.id]}
            simState={simState}
          />
        ))}
      </svg>
    </div>
  );
};
