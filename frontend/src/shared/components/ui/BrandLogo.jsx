import { cn } from '../../utils/cn.js';

/**
 * Reusable localEpower brand emblem + Times New Roman wordmark.
 * Recreates the attached shopping bag + shopping cart vector mark cleanly
 * with exact casing: "localEpower".
 */
export function BrandMark({ className = 'w-9 h-9', color = '#0B1F3A' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 210 170"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <g stroke={color} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        {/* Two graceful overlapping shopping bag handles */}
        <path d="M56 50 C56 26, 70 18, 80 30" />
        <path d="M68 58 C68 20, 96 14, 102 52" />
        <path d="M58 36 H78" strokeWidth="7" />

        {/* 3D folded shopping bag body */}
        <path d="M36 48 H118" />
        <path d="M36 48 L22 142 L40 132 L54 148 L98 136" />
        <path d="M36 48 L54 148" />

        {/* Interlocked shopping cart handle arm */}
        <path d="M80 30 C86 38, 88 54, 96 102" />

        {/* Cart wire basket */}
        <path d="M90 62 H174 C180 62, 183 67, 181 73 L170 100 C168 104, 164 106, 160 106 H100" />
        <path d="M104 77 H172" strokeWidth="6.5" />
        <path d="M108 91 H166" strokeWidth="6.5" />
        <path d="M126 62 L129 106" strokeWidth="6.5" />
        <path d="M150 62 L146 106" strokeWidth="6.5" />

        {/* Lower chassis rail */}
        <path d="M104 122 H166" strokeWidth="8" />
      </g>
      {/* Solid circular wheels */}
      <circle cx="118" cy="144" r="11.5" fill={color} />
      <circle cx="156" cy="144" r="11.5" fill={color} />
    </svg>
  );
}

export default function BrandLogo({
  tone = 'dark',
  layout = 'horizontal',
  size = 'md',
  showSubtitle = false,
  className = '',
}) {
  const isLight = tone === 'light';
  const markColor = isLight ? '#FFFFFF' : '#0B1F3A';
  const textColor = isLight ? 'text-white' : 'text-navy-900';
  const subColor = isLight ? 'text-green-100/80' : 'text-ink-muted';

  const markSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
  };

  const textSizes = {
    sm: 'text-lg',
    md: 'text-[22px]',
    lg: 'text-[26px]',
    xl: 'text-[34px]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center select-none',
        layout === 'stacked' ? 'flex-col gap-1.5 text-center' : 'gap-2',
        className,
      )}
    >
      <BrandMark className={markSizes[size] || markSizes.md} color={markColor} />
      <span className="leading-none flex flex-col">
        <span
          className={cn(
            'font-bold tracking-[-0.015em]',
            textSizes[size] || textSizes.md,
            textColor,
          )}
          style={{ fontFamily: "'Times New Roman', Times, Georgia, serif" }}
        >
          localEpower
        </span>
        {showSubtitle && (
          <span className={cn('text-[10px] font-medium tracking-wider uppercase mt-1', subColor)}>
            Neighborhood Marketplace
          </span>
        )}
      </span>
    </span>
  );
}
