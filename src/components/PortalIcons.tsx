export function TeachingSampleIcon({ className = 'w-28 h-28' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="#E6BD37" />
      {/* Subtle diagonal shadow matching flat-icon aesthetic */}
      <path
        d="M84 52 L113 80 A56 56 0 0 1 60 116 L36 86 L36 58 L46 46 Z"
        fill="#CBA326"
        opacity="0.65"
      />
      {/* Left film reel */}
      <circle cx="44" cy="40" r="11" fill="#475569" />
      <circle cx="44" cy="40" r="9" fill="#64748B" />
      <circle cx="44" cy="35" r="2.2" fill="#E6BD37" />
      <circle cx="44" cy="45" r="2.2" fill="#E6BD37" />
      <circle cx="39" cy="40" r="2.2" fill="#E6BD37" />
      <circle cx="49" cy="40" r="2.2" fill="#E6BD37" />
      {/* Right film reel */}
      <circle cx="63" cy="37" r="13" fill="#334155" />
      <circle cx="63" cy="37" r="10.5" fill="#475569" />
      <circle cx="63" cy="31.5" r="2.5" fill="#E6BD37" />
      <circle cx="63" cy="42.5" r="2.5" fill="#E6BD37" />
      <circle cx="57.5" cy="37" r="2.5" fill="#E6BD37" />
      <circle cx="68.5" cy="37" r="2.5" fill="#E6BD37" />
      {/* Camera lens cone */}
      <polygon points="73,61 91,51 91,83 73,73" fill="#334155" />
      <polygon points="73,61 91,51 91,67 73,67" fill="#475569" />
      {/* Camera body */}
      <rect x="33" y="51" width="42" height="33" rx="4" fill="#64748B" />
      <rect x="33" y="51" width="21" height="33" rx="4" fill="#7B8B9E" />
      {/* Side details */}
      <rect x="37" y="58" width="12" height="8" rx="1.5" fill="#E6BD37" />
      <rect x="37" y="71" width="14" height="7" rx="1.5" fill="#334155" />
      <circle cx="62" cy="67" r="8" fill="#1E293B" />
      <circle cx="62" cy="67" r="5" fill="#94A3B8" />
      <circle cx="62" cy="67" r="2.5" fill="#E6BD37" />
    </svg>
  );
}

export function CameraAppIcon({ className = 'w-28 h-28' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="#F47A20" />
      {/* Subtle diagonal flat shadow */}
      <path
        d="M90 46 L114 70 A56 56 0 0 1 60 116 L32 82 L45 41 Z"
        fill="#D86514"
        opacity="0.7"
      />
      {/* Top camera bump */}
      <path d="M46 42 L51 34 L69 34 L74 42 Z" fill="#5D2D82" />
      <rect x="34" y="38" width="10" height="5" rx="2" fill="#462064" />
      {/* Camera body */}
      <rect x="26" y="42" width="68" height="44" rx="7" fill="#5D2D82" />
      <path d="M26 49 A7 7 0 0 1 33 42 L60 42 L60 86 L33 86 A7 7 0 0 1 26 79 Z" fill="#73399C" />
      {/* Outer white lens ring */}
      <circle cx="60" cy="64" r="17" fill="#FFFFFF" />
      <circle cx="60" cy="64" r="12" fill="#462064" />
      <circle cx="60" cy="64" r="8" fill="#1E1B4B" />
      {/* Subtle flash dot */}
      <circle cx="82" cy="52" r="3" fill="#FBD38D" />
    </svg>
  );
}

export function HistoryCheckIcon({ className = 'w-28 h-28' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="#1E96B8" />
      {/* Subtle diagonal flat shadow */}
      <path
        d="M84 44 L114 74 A56 56 0 0 1 56 116 L28 84 L32 42 Z"
        fill="#167B98"
        opacity="0.65"
      />
      {/* Stacked white database/record bars */}
      <rect x="26" y="38" width="52" height="12" rx="6" fill="#FFFFFF" />
      <rect x="26" y="54" width="52" height="12" rx="6" fill="#FFFFFF" />
      <rect x="26" y="70" width="52" height="12" rx="6" fill="#FFFFFF" />
      {/* Magnifying glass ring */}
      <circle cx="72" cy="56" r="16" fill="#1E96B8" />
      <circle cx="72" cy="56" r="15" fill="none" stroke="#FFFFFF" strokeWidth="5.5" />
      {/* Handle */}
      <line
        x1="83"
        y1="67"
        x2="95"
        y2="80"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
