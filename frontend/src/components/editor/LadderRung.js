import { LadderElement } from "@/components/editor/LadderElement";

export const LadderRung = ({
  rung,
  config,
  position,
  rightRailX,
  onCellClick,
  selectedElementId,
  selectedRungId,
  selectedTool,
  isSimulating,
  rungEnergized,
  simState,
}) => {
  const { LEFT_RAIL_X, COL_WIDTH, NUM_COLS, BRANCH_HEIGHT } = config;
  const baseY = position.y + config.RUNG_HEIGHT / 2;
  const isSelected = selectedRungId === rung.id;

  // Calculate wire color based on energization
  const wireColor = isSimulating && rungEnergized ? "#00CC00" : "#333333";
  const wireStroke = isSimulating && rungEnergized ? 2.5 : 2;

  return (
    <g data-testid={`rung-${rung.number}`}>
      {/* Rung selection highlight */}
      {isSelected && (
        <rect
          x={0}
          y={position.y}
          width={rightRailX + 30}
          height={position.height}
          fill="rgba(37, 99, 235, 0.03)"
          stroke="rgba(37, 99, 235, 0.15)"
          strokeWidth="1"
          strokeDasharray="4 2"
        />
      )}

      {/* Rung number */}
      <text
        x={8}
        y={baseY + 4}
        fontSize="10"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="500"
        fill="#9CA3AF"
        data-testid={`rung-number-${rung.number}`}
      >
        {String(rung.number).padStart(3, "0")}
      </text>

      {/* Rung comment */}
      {rung.comment && (
        <text
          x={LEFT_RAIL_X + 10}
          y={position.y + 12}
          fontSize="9"
          fontFamily="'Inter', sans-serif"
          fill="#9CA3AF"
          fontStyle="italic"
        >
          // {rung.comment}
        </text>
      )}

      {/* Main horizontal wire (row 0) */}
      <line
        x1={LEFT_RAIL_X}
        y1={baseY}
        x2={rightRailX}
        y2={baseY}
        stroke={wireColor}
        strokeWidth={wireStroke}
      />

      {/* Branch horizontal wires */}
      {(rung.branchConnections || []).map((branch, bi) => {
        const branchY = baseY + branch.branchRow * BRANCH_HEIGHT;
        const startX = LEFT_RAIL_X + branch.startCol * COL_WIDTH;
        const endX = LEFT_RAIL_X + (branch.endCol + 1) * COL_WIDTH;
        return (
          <g key={`branch-${bi}`}>
            {/* Horizontal branch wire */}
            <line
              x1={startX}
              y1={branchY}
              x2={endX}
              y2={branchY}
              stroke={wireColor}
              strokeWidth={wireStroke}
            />
            {/* Left vertical connector */}
            <line
              x1={startX}
              y1={baseY}
              x2={startX}
              y2={branchY}
              stroke={wireColor}
              strokeWidth={wireStroke}
            />
            {/* Right vertical connector */}
            <line
              x1={endX}
              y1={baseY}
              x2={endX}
              y2={branchY}
              stroke={wireColor}
              strokeWidth={wireStroke}
            />
            {/* Junction dots */}
            <circle cx={startX} cy={baseY} r={3} fill={wireColor} />
            <circle cx={endX} cy={baseY} r={3} fill={wireColor} />
          </g>
        );
      })}

      {/* Cells - Main row (row 0) */}
      {Array.from({ length: NUM_COLS }).map((_, col) => {
        const cx = LEFT_RAIL_X + col * COL_WIDTH + COL_WIDTH / 2;
        const cy = baseY;
        const key = `0-${col}`;
        const element = rung.cells?.[key];
        const isOutputCol = col === NUM_COLS - 1;
        const canPlace = selectedTool
          ? (["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(selectedTool) ? isOutputCol : !isOutputCol)
          : true;

        return (
          <g key={key}>
            {element ? (
              <LadderElement
                element={element}
                cx={cx}
                cy={cy}
                colWidth={COL_WIDTH}
                isSelected={selectedElementId === element.id}
                isSimulating={isSimulating}
                isEnergized={rungEnergized}
                simState={simState}
                onClick={() => onCellClick(rung.id, col, 0)}
                testId={`cell-${rung.number}-0-${col}`}
              />
            ) : (
              /* Empty cell - clickable area */
              <g>
                <rect
                  x={cx - COL_WIDTH / 2 + 2}
                  y={cy - 20}
                  width={COL_WIDTH - 4}
                  height={40}
                  fill={selectedTool && canPlace ? "rgba(37, 99, 235, 0.06)" : "transparent"}
                  stroke={selectedTool && canPlace ? "rgba(37, 99, 235, 0.25)" : "transparent"}
                  strokeWidth="1"
                  strokeDasharray={selectedTool && canPlace ? "4 3" : "none"}
                  rx="2"
                  style={{ cursor: selectedTool && canPlace ? "crosshair" : "pointer" }}
                  onClick={() => onCellClick(rung.id, col, 0)}
                  data-testid={`cell-${rung.number}-0-${col}`}
                />
                {selectedTool && canPlace && (
                  <text
                    x={cx}
                    y={cy + 3}
                    textAnchor="middle"
                    fontSize="16"
                    fill="rgba(37, 99, 235, 0.3)"
                    style={{ pointerEvents: "none" }}
                  >
                    +
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}

      {/* Cells - Branch rows */}
      {(rung.branchConnections || []).map((branch) => {
        const branchY = baseY + branch.branchRow * BRANCH_HEIGHT;
        return Array.from({ length: branch.endCol - branch.startCol + 1 }).map((_, i) => {
          const col = branch.startCol + i;
          const cx = LEFT_RAIL_X + col * COL_WIDTH + COL_WIDTH / 2;
          const cy = branchY;
          const key = `${branch.branchRow}-${col}`;
          const element = rung.cells?.[key];
          const isOutputCol = col === NUM_COLS - 1;
          const canPlace = selectedTool
            ? (!["COIL", "SET", "RESET", "KEEP", "TIMER", "COUNTER"].includes(selectedTool) && !isOutputCol)
            : true;

          return (
            <g key={key}>
              {element ? (
                <LadderElement
                  element={element}
                  cx={cx}
                  cy={cy}
                  colWidth={COL_WIDTH}
                  isSelected={selectedElementId === element.id}
                  isSimulating={isSimulating}
                  isEnergized={rungEnergized}
                  simState={simState}
                  onClick={() => onCellClick(rung.id, col, branch.branchRow)}
                  testId={`cell-${rung.number}-${branch.branchRow}-${col}`}
                />
              ) : (
                <g>
                  <rect
                    x={cx - COL_WIDTH / 2 + 2}
                    y={cy - 20}
                    width={COL_WIDTH - 4}
                    height={40}
                    fill={selectedTool && canPlace ? "rgba(37, 99, 235, 0.06)" : "transparent"}
                    stroke={selectedTool && canPlace ? "rgba(37, 99, 235, 0.25)" : "transparent"}
                    strokeWidth="1"
                    strokeDasharray={selectedTool && canPlace ? "4 3" : "none"}
                    rx="2"
                    style={{ cursor: selectedTool && canPlace ? "crosshair" : "pointer" }}
                    onClick={() => onCellClick(rung.id, col, branch.branchRow)}
                    data-testid={`cell-${rung.number}-${branch.branchRow}-${col}`}
                  />
                  {selectedTool && canPlace && (
                    <text
                      x={cx}
                      y={cy + 3}
                      textAnchor="middle"
                      fontSize="16"
                      fill="rgba(37, 99, 235, 0.3)"
                      style={{ pointerEvents: "none" }}
                    >
                      +
                    </text>
                  )}
                </g>
              )}
            </g>
          );
        });
      })}
    </g>
  );
};
