// SVG Ladder Element Symbols
// Contacts and coils sit directly ON the rung wire.
// A white backing rect "breaks" the wire behind each symbol
// so the symbol reads as an interruption in the circuit.

const ADDR_FONT = "'JetBrains Mono', monospace";
const LABEL_FONT = "'Inter', sans-serif";
const HEAD_FONT = "'Barlow', sans-serif";
const ADDR_COLOR = "#1D4ED8";

function getElementColor(element, isSimulating, isEnergized, simState) {
  if (!isSimulating) return "#1a1a1a";
  if (!isEnergized) return "#1a1a1a";

  const addr = element.address;
  const prefix = addr?.charAt(0)?.toUpperCase();
  const type = element.type;

  if (type === "NO") {
    let val = false;
    if (prefix === "X") val = !!simState?.inputs?.[addr];
    else if (prefix === "Y") val = !!simState?.outputs?.[addr];
    else if (prefix === "M") val = !!simState?.memory?.[addr];
    else if (prefix === "T") val = !!simState?.timers?.[addr]?.done;
    else if (prefix === "C") val = !!simState?.counters?.[addr]?.done;
    return val ? "#00CC00" : "#1a1a1a";
  }
  if (type === "NC") {
    let val = false;
    if (prefix === "X") val = !!simState?.inputs?.[addr];
    else if (prefix === "Y") val = !!simState?.outputs?.[addr];
    else if (prefix === "M") val = !!simState?.memory?.[addr];
    else if (prefix === "T") val = !!simState?.timers?.[addr]?.done;
    else if (prefix === "C") val = !!simState?.counters?.[addr]?.done;
    return !val ? "#00CC00" : "#1a1a1a";
  }

  return isEnergized ? "#00CC00" : "#1a1a1a";
}

/* ─── NO Contact ──  --|  |--  ─── */
function ContactNO({ cx, cy, color, address, label }) {
  const w = 18; // half-gap between bars
  const h = 15; // bar half-height
  return (
    <g>
      {/* White backing to break the rung wire behind the gap */}
      <rect x={cx - w} y={cy - 3} width={w * 2} height={6} fill="#FAFAFA" />
      {/* Left bar */}
      <line x1={cx - w} y1={cy - h} x2={cx - w} y2={cy + h} stroke={color} strokeWidth="3" />
      {/* Right bar */}
      <line x1={cx + w} y1={cy - h} x2={cx + w} y2={cy + h} stroke={color} strokeWidth="3" />
      {/* Address */}
      <text x={cx} y={cy - h - 5} textAnchor="middle" fontSize="13" fontFamily={ADDR_FONT} fontWeight="700" fill={ADDR_COLOR}>
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + h + 13} textAnchor="middle" fontSize="9" fontFamily={LABEL_FONT} fill="#6B7280">
          {label}
        </text>
      )}
    </g>
  );
}

/* ─── NC Contact ──  --|/|--  ─── */
function ContactNC({ cx, cy, color, address, label }) {
  const w = 18;
  const h = 15;
  return (
    <g>
      <rect x={cx - w} y={cy - 3} width={w * 2} height={6} fill="#FAFAFA" />
      <line x1={cx - w} y1={cy - h} x2={cx - w} y2={cy + h} stroke={color} strokeWidth="3" />
      <line x1={cx + w} y1={cy - h} x2={cx + w} y2={cy + h} stroke={color} strokeWidth="3" />
      {/* Diagonal slash */}
      <line x1={cx - w + 2} y1={cy + h - 2} x2={cx + w - 2} y2={cy - h + 2} stroke={color} strokeWidth="2.5" />
      <text x={cx} y={cy - h - 5} textAnchor="middle" fontSize="13" fontFamily={ADDR_FONT} fontWeight="700" fill={ADDR_COLOR}>
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + h + 13} textAnchor="middle" fontSize="9" fontFamily={LABEL_FONT} fill="#6B7280">
          {label}
        </text>
      )}
    </g>
  );
}

/* ─── Coil ──  --( )--  ─── */
function Coil({ cx, cy, color, address, label, letter = "" }) {
  const r = 14;
  return (
    <g>
      {/* White backing to break the wire behind the coil */}
      <rect x={cx - r} y={cy - 3} width={r * 2} height={6} fill="#FAFAFA" />
      {/* Left arc */}
      <path d={`M ${cx - r},${cy - r} A ${r},${r} 0 0,0 ${cx - r},${cy + r}`} fill="none" stroke={color} strokeWidth="3" />
      {/* Right arc */}
      <path d={`M ${cx + r},${cy - r} A ${r},${r} 0 0,1 ${cx + r},${cy + r}`} fill="none" stroke={color} strokeWidth="3" />
      {letter && (
        <text x={cx} y={cy + 5} textAnchor="middle" fontSize="13" fontFamily={HEAD_FONT} fontWeight="800" fill={color}>
          {letter}
        </text>
      )}
      <text x={cx} y={cy - r - 5} textAnchor="middle" fontSize="13" fontFamily={ADDR_FONT} fontWeight="700" fill={ADDR_COLOR}>
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + r + 13} textAnchor="middle" fontSize="9" fontFamily={LABEL_FONT} fill="#6B7280">
          {label}
        </text>
      )}
    </g>
  );
}

/* ─── Timer Block ──  --[TON]--  ─── */
function TimerBlock({ cx, cy, color, address, label, params }) {
  const w = 42;
  const h = 34;
  return (
    <g>
      {/* White backing */}
      <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} fill="white" stroke={color} strokeWidth="2.5" rx="1" />
      {/* Wire stubs into block edges */}
      <line x1={cx - w / 2 - 4} y1={cy} x2={cx - w / 2} y2={cy} stroke={color} strokeWidth="2.5" />
      <line x1={cx + w / 2} y1={cy} x2={cx + w / 2 + 4} y2={cy} stroke={color} strokeWidth="2.5" />
      <text x={cx} y={cy - 3} textAnchor="middle" fontSize="11" fontFamily={HEAD_FONT} fontWeight="800" fill={color}>
        TON
      </text>
      <text x={cx} y={cy + 11} textAnchor="middle" fontSize="9" fontFamily={ADDR_FONT} fill="#6B7280">
        PT:{params?.preset || 10}
      </text>
      <text x={cx} y={cy - h / 2 - 6} textAnchor="middle" fontSize="13" fontFamily={ADDR_FONT} fontWeight="700" fill={ADDR_COLOR}>
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + h / 2 + 13} textAnchor="middle" fontSize="9" fontFamily={LABEL_FONT} fill="#6B7280">
          {label}
        </text>
      )}
    </g>
  );
}

/* ─── Counter Block ──  --[CTU]--  ─── */
function CounterBlock({ cx, cy, color, address, label, params }) {
  const w = 42;
  const h = 34;
  return (
    <g>
      <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} fill="white" stroke={color} strokeWidth="2.5" rx="1" />
      <line x1={cx - w / 2 - 4} y1={cy} x2={cx - w / 2} y2={cy} stroke={color} strokeWidth="2.5" />
      <line x1={cx + w / 2} y1={cy} x2={cx + w / 2 + 4} y2={cy} stroke={color} strokeWidth="2.5" />
      <text x={cx} y={cy - 3} textAnchor="middle" fontSize="11" fontFamily={HEAD_FONT} fontWeight="800" fill={color}>
        CTU
      </text>
      <text x={cx} y={cy + 11} textAnchor="middle" fontSize="9" fontFamily={ADDR_FONT} fill="#6B7280">
        PV:{params?.preset || 10}
      </text>
      <text x={cx} y={cy - h / 2 - 6} textAnchor="middle" fontSize="13" fontFamily={ADDR_FONT} fontWeight="700" fill={ADDR_COLOR}>
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + h / 2 + 13} textAnchor="middle" fontSize="9" fontFamily={LABEL_FONT} fill="#6B7280">
          {label}
        </text>
      )}
    </g>
  );
}

export const LadderElement = ({
  element,
  cx,
  cy,
  colWidth,
  isSelected,
  isSimulating,
  isEnergized,
  simState,
  onClick,
  onDoubleClick,
  testId,
}) => {
  const color = getElementColor(element, isSimulating, isEnergized, simState);
  const { type, address, label, params } = element;

  const renderSymbol = () => {
    switch (type) {
      case "NO":
        return <ContactNO cx={cx} cy={cy} color={color} address={address} label={label} />;
      case "NC":
        return <ContactNC cx={cx} cy={cy} color={color} address={address} label={label} />;
      case "COIL":
        return <Coil cx={cx} cy={cy} color={color} address={address} label={label} />;
      case "SET":
        return <Coil cx={cx} cy={cy} color={color} address={address} label={label} letter="S" />;
      case "RESET":
        return <Coil cx={cx} cy={cy} color={color} address={address} label={label} letter="R" />;
      case "KEEP":
        return <Coil cx={cx} cy={cy} color={color} address={address} label={label} letter="K" />;
      case "TIMER":
        return <TimerBlock cx={cx} cy={cy} color={color} address={address} label={label} params={params} />;
      case "COUNTER":
        return <CounterBlock cx={cx} cy={cy} color={color} address={address} label={label} params={params} />;
      default:
        return null;
    }
  };

  return (
    <g onClick={onClick} onDoubleClick={onDoubleClick} style={{ cursor: "pointer" }} data-testid={testId}>
      {/* Invisible hit target — ensures clicks register anywhere inside the element area */}
      <rect x={cx - 30} y={cy - 25} width={60} height={50} fill="transparent" />
      {/* Selection indicator — tight outline, not a card */}
      {isSelected && (
        <rect
          x={cx - 28}
          y={cy - 22}
          width={56}
          height={44}
          fill="none"
          stroke="#3B82F6"
          strokeWidth="2"
          rx="2"
        />
      )}
      {renderSymbol()}
    </g>
  );
};
