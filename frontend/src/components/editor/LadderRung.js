import { LadderElement } from "@/components/editor/LadderElement";

export const LadderRung = ({
  rung,
  config,
  position,
  rightRailX,
  onCellClick,
  onDoubleClick,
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

  const wireColor = isSimulating && rungEnergized ? "#00CC00" : "#1a1a1a";
  const wireStroke = isSimulating && rungEnergized ? 3 : 2.5;

  return (
    <g data-testid={`rung-${rung.number}`}>
      {/* Rung selection — left edge bar, not a card */}
      {isSelected && (
        <rect
          x={0}
          y={position.y + 2}
          width={4}
          height={position.height - 4}
          fill="#3B82F6"
          rx="1"
        />
      )}

      {/* Rung number badge */}
      <rect
        x={2}
        y={baseY - 8}
        width={42}
        height={16}
        fill={isSelected ? "#EFF6FF" : "#F9FAFB"}
        stroke={isSelected ? "#3B82F6" : "#E5E7EB"}
        strokeWidth="1"
        rx="2"
      />
      <text
        x={23}
        y={baseY + 4}
        textAnchor="middle"
        fontSize="11"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="600"
        fill={isSelected ? "#2563EB" : "#6B7280"}
        data-testid={`rung-number-${rung.number}`}
      >
        {String(rung.number).padStart(3, "0")}
      </text>

      {/* Rung comment above the rung */}
      {rung.comment && (
        <text
          x={LEFT_RAIL_X + 8}
          y={position.y + 12}
          fontSize="10"
          fontFamily="'Inter', sans-serif"
          fill="#6B7280"
          fontStyle="italic"
        >
          // {rung.comment}
        </text>
      )}

      {/* ── Main horizontal wire (row 0) ── */}
      <line
        x1={LEFT_RAIL_X}
        y1={baseY}
        x2={rightRailX}
        y2={baseY}
        stroke={wireColor}
        strokeWidth={wireStroke}
      />

      {/* ── Branch wires and vertical connectors ── */}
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
            {/* Junction nodes — solid filled circles */}
            <circle cx={startX} cy={baseY} r={4} fill={wireColor} />
            <circle cx={endX} cy={baseY} r={4} fill={wireColor} />
            <circle cx={startX} cy={branchY} r={3} fill={wireColor} />
            <circle cx={endX} cy={branchY} r={3} fill={wireColor} />
          </g>
        );
      })}

      {/* ── Cells — Main row (row 0) ── */}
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
                onDoubleClick={() => onDoubleClick?.(rung.id, col, 0)}
                testId={`cell-${rung.number}-0-${col}`}
              />
            ) : (
              /* Empty cell — subtle placement target */
              <rect
                x={cx - COL_WIDTH / 2 + 4}
                y={cy - 18}
                width={COL_WIDTH - 8}
                height={36}
                fill={selectedTool && canPlace ? "rgba(37, 99, 235, 0.04)" : "transparent"}
                stroke={selectedTool && canPlace ? "rgba(37, 99, 235, 0.18)" : "transparent"}
                strokeWidth="1"
                strokeDasharray={selectedTool && canPlace ? "5 4" : "none"}
                rx="1"
                style={{ cursor: selectedTool && canPlace ? "crosshair" : "pointer" }}
                onClick={() => onCellClick(rung.id, col, 0)}
                data-testid={`cell-${rung.number}-0-${col}`}
              />
            )}
          </g>
        );
      })}

      {/* ── Cells — Branch rows ── */}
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
                  onDoubleClick={() => onDoubleClick?.(rung.id, col, branch.branchRow)}
                  testId={`cell-${rung.number}-${branch.branchRow}-${col}`}
                />
              ) : (
                <rect
                  x={cx - COL_WIDTH / 2 + 4}
                  y={cy - 18}
                  width={COL_WIDTH - 8}
                  height={36}
                  fill={selectedTool && canPlace ? "rgba(37, 99, 235, 0.04)" : "transparent"}
                  stroke={selectedTool && canPlace ? "rgba(37, 99, 235, 0.18)" : "transparent"}
                  strokeWidth="1"
                  strokeDasharray={selectedTool && canPlace ? "5 4" : "none"}
                  rx="1"
                  style={{ cursor: selectedTool && canPlace ? "crosshair" : "pointer" }}
                  onClick={() => onCellClick(rung.id, col, branch.branchRow)}
                  data-testid={`cell-${rung.number}-${branch.branchRow}-${col}`}
                />
              )}
            </g>
          );
        });
      })}
    </g>
  );
};
