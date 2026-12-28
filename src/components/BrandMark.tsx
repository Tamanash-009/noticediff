interface BrandMarkProps {
  className?: string;
  decorative?: boolean;
}

/**
 * NoticeDiff emblem: two offset paper notice sheets with a folded corner,
 * highlighted indigo changed line + directional arrow motif, and emerald check badge.
 * Designed to read sharply from 16px favicon to 512px app icon.
 */
export function BrandMark({ className = 'w-7 h-7', decorative = true }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'NoticeDiff logo'}
    >
      {/* Back sheet (Notice A - offset bottom-left) */}
      <rect
        x="8"
        y="14"
        width="32"
        height="40"
        rx="4"
        fill="#E8E3D8"
        stroke="#111C35"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Front sheet (Notice B - offset top-right with dog-ear fold) */}
      <path
        d="M19 10C19 7.79086 20.7909 6 23 6H42L52 16V46C52 48.2091 50.2091 50 48 50H23C20.7909 50 19 48.2091 19 46V10Z"
        fill="#FFFFFF"
        stroke="#111C35"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M42 6V13C42 14.6569 43.3431 16 45 16H52"
        fill="#ECEFFA"
        stroke="#111C35"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Notice lines */}
      <line x1="25" y1="18" x2="39" y2="18" stroke="#111C35" strokeWidth="3" strokeLinecap="round" />
      <line x1="25" y1="25" x2="45" y2="25" stroke="#9AA3B5" strokeWidth="2.4" strokeLinecap="round" />
      {/* Highlighted changed line + arrow motif */}
      <rect x="23.5" y="30" width="24" height="9" rx="2.5" fill="#ECEFFA" stroke="#3344A0" strokeWidth="1.8" />
      <line x1="27" y1="34.5" x2="39" y2="34.5" stroke="#3344A0" strokeWidth="2.8" strokeLinecap="round" />
      <path
        d="M41.5 32.3L44.2 34.5L41.5 36.7"
        stroke="#3344A0"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Preserved bottom line */}
      <line x1="25" y1="43.5" x2="36" y2="43.5" stroke="#647082" strokeWidth="2.4" strokeLinecap="round" />
      {/* Verified check badge */}
      <circle cx="49" cy="48" r="10.5" fill="#176444" stroke="#FAF8F3" strokeWidth="3" />
      <path
        d="M44.2 48.2L47.5 51.5L54 44.8"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
