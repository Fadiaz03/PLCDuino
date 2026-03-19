// SVG Ladder Element Symbols
// Renders NO, NC, COIL, SET, RESET, KEEP, TIMER, COUNTER

function getElementColor(element, isSimulating, isEnergized, simState) {
  if (!isSimulating) return "#333333";
  if (!isEnergized) return "#333333";

  const addr = element.address;
  const prefix = addr?.charAt(0)?.toUpperCase();
  const type = element.type;

  // Contacts: show green if the contact itself evaluates true
  if (type === "NO") {
    let val = false;
    if (prefix === "X") val = !!simState?.inputs?.[addr];
    else if (prefix === "Y") val = !!simState?.outputs?.[addr];
    else if (prefix === "M") val = !!simState?.memory?.[addr];
    else if (prefix === "T") val = !!simState?.timers?.[addr]?.done;
    else if (prefix === "C") val = !!simState?.counters?.[addr]?.done;
    return val ? "#00CC00" : "#333333";
  }
  if (type === "NC") {
    let val = false;
    if (prefix === "X") val = !!simState?.inputs?.[addr];
    else if (prefix === "Y") val = !!simState?.outputs?.[addr];
    else if (prefix === "M") val = !!simState?.memory?.[addr];
    else if (prefix === "T") val = !!simState?.timers?.[addr]?.done;
    else if (prefix === "C") val = !!simState?.counters?.[addr]?.done;
    return !val ? "#00CC00" : "#333333";
  }

  // Outputs: green if energized
  return isEnergized ? "#00CC00" : "#333333";
}

function ContactNO({ cx, cy, color, address, label }) {
  const w = 16;
  return (
    <g>
      {/* Left bar */}
      <line x1={cx - w} y1={cy - 12} x2={cx - w} y2={cy + 12} stroke={color} strokeWidth="2.5" />
      {/* Right bar */}
      <line x1={cx + w} y1={cy - 12} x2={cx + w} y2={cy + 12} stroke={color} strokeWidth="2.5" />
      {/* Address label */}
      <text
        x={cx}
        y={cy - 16}
        textAnchor="middle"
        fontSize="11"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="600"
        fill="#2563EB"
      >
        {address}
      </text>
      {/* Comment label */}
      {label && (
        <text x={cx} y={cy + 25} textAnchor="middle" fontSize="8" fontFamily="'Inter', sans-serif" fill="#9CA3AF">
          {label}
        </text>
      )}
    </g>
  );
}

function ContactNC({ cx, cy, color, address, label }) {
  const w = 16;
  return (
    <g>
      {/* Left bar */}
      <line x1={cx - w} y1={cy - 12} x2={cx - w} y2={cy + 12} stroke={color} strokeWidth="2.5" />
      {/* Right bar */}
      <line x1={cx + w} y1={cy - 12} x2={cx + w} y2={cy + 12} stroke={color} strokeWidth="2.5" />
      {/* Diagonal (closed) */}
      <line x1={cx - w} y1={cy + 12} x2={cx + w} y2={cy - 12} stroke={color} strokeWidth="2" />
      {/* Address */}
      <text
        x={cx}
        y={cy - 16}
        textAnchor="middle"
        fontSize="11"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="600"
        fill="#2563EB"
      >
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + 25} textAnchor="middle" fontSize="8" fontFamily="'Inter', sans-serif" fill="#9CA3AF">
          {label}
        </text>
      )}
    </g>
  );
}

function Coil({ cx, cy, color, address, label, letter = "" }) {
  const r = 12;
  return (
    <g>
      {/* Left arc */}
      <path
        d={`M ${cx - r},${cy - r} A ${r},${r} 0 0,0 ${cx - r},${cy + r}`}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
      />
      {/* Right arc */}
      <path
        d={`M ${cx + r},${cy - r} A ${r},${r} 0 0,1 ${cx + r},${cy + r}`}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
      />
      {/* Letter inside */}
      {letter && (
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fontSize="11"
          fontFamily="'Barlow', sans-serif"
          fontWeight="700"
          fill={color}
        >
          {letter}
        </text>
      )}
      {/* Address label */}
      <text
        x={cx}
        y={cy - 16}
        textAnchor="middle"
        fontSize="11"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="600"
        fill="#2563EB"
      >
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + 25} textAnchor="middle" fontSize="8" fontFamily="'Inter', sans-serif" fill="#9CA3AF">
          {label}
        </text>
      )}
    </g>
  );
}

function TimerBlock({ cx, cy, color, address, label, params }) {
  const w = 36;
  const h = 28;
  return (
    <g>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        fill="white"
        stroke={color}
        strokeWidth="2"
        rx="1"
      />
      <text
        x={cx}
        y={cy - 2}
        textAnchor="middle"
        fontSize="10"
        fontFamily="'Barlow', sans-serif"
        fontWeight="700"
        fill={color}
      >
        TON
      </text>
      <text
        x={cx}
        y={cy + 10}
        textAnchor="middle"
        fontSize="8"
        fontFamily="'JetBrains Mono', monospace"
        fill="#6B7280"
      >
        PT:{params?.preset || 10}
      </text>
      {/* Address */}
      <text
        x={cx}
        y={cy - h / 2 - 6}
        textAnchor="middle"
        fontSize="11"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="600"
        fill="#2563EB"
      >
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + h / 2 + 12} textAnchor="middle" fontSize="8" fontFamily="'Inter', sans-serif" fill="#9CA3AF">
          {label}
        </text>
      )}
    </g>
  );
}

function CounterBlock({ cx, cy, color, address, label, params }) {
  const w = 36;
  const h = 28;
  return (
    <g>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        fill="white"
        stroke={color}
        strokeWidth="2"
        rx="1"
      />
      <text
        x={cx}
        y={cy - 2}
        textAnchor="middle"
        fontSize="10"
        fontFamily="'Barlow', sans-serif"
        fontWeight="700"
        fill={color}
      >
        CTU
      </text>
      <text
        x={cx}
        y={cy + 10}
        textAnchor="middle"
        fontSize="8"
        fontFamily="'JetBrains Mono', monospace"
        fill="#6B7280"
      >
        PV:{params?.preset || 10}
      </text>
      {/* Address */}
      <text
        x={cx}
        y={cy - h / 2 - 6}
        textAnchor="middle"
        fontSize="11"
        fontFamily="'JetBrains Mono', monospace"
        fontWeight="600"
        fill="#2563EB"
      >
        {address}
      </text>
      {label && (
        <text x={cx} y={cy + h / 2 + 12} textAnchor="middle" fontSize="8" fontFamily="'Inter', sans-serif" fill="#9CA3AF">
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
    <g
      onClick={onClick}
      style={{ cursor: "pointer" }}
      data-testid={testId}
    >
      {/* Selection highlight */}
      {isSelected && (
        <rect
          x={cx - colWidth / 2 + 8}
          y={cy - 20}
          width={colWidth - 16}
          height={40}
          fill="rgba(37, 99, 235, 0.08)"
          stroke="#3B82F6"
          strokeWidth="1.5"
          strokeDasharray="4 2"
          rx="2"
        />
      )}
      {renderSymbol()}
    </g>
  );
};
