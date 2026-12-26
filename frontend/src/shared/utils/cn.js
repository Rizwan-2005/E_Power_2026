/**
 * Simple conditional className joiner.
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

const NON_COLOR_TEXT_RE =
  /^text-(?:xs|sm|base|lg|xl|\dxl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|opacity)/;
const NON_COLOR_BORDER_RE =
  /^border-(?:0|2|4|8|t|b|l|r|x|y|s|e|solid|dashed|dotted|double|hidden|none|collapse|separate|spacing)(?:-|$)/;

/**
 * Strip base utility classes whose visual group is explicitly overridden by `override`
 * (prevents Tailwind stylesheet order bugs like `bg-white` overriding `bg-brand-800`).
 */
export function cnOverride(baseClasses, overrideClasses = '') {
  if (!overrideClasses) return baseClasses;
  const overrides = overrideClasses.split(/\s+/).filter(Boolean);
  const has = (fn) => overrides.some(fn);

  const overrideBg = has((t) => t.startsWith('bg-'));
  const overrideHoverBg = has((t) => t.startsWith('hover:bg-'));
  const overrideTextColor = has((t) => t.startsWith('text-') && !NON_COLOR_TEXT_RE.test(t));
  const overrideBorderColor = has((t) => t.startsWith('border-') && !NON_COLOR_BORDER_RE.test(t));

  const keptBase = baseClasses
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => {
      if (overrideBg && token.startsWith('bg-')) return false;
      if (overrideHoverBg && token.startsWith('hover:bg-')) return false;
      if (overrideTextColor && token.startsWith('text-') && !NON_COLOR_TEXT_RE.test(token)) return false;
      if (overrideBorderColor && token.startsWith('border-') && !NON_COLOR_BORDER_RE.test(token)) return false;
      return true;
    });

  return [...keptBase, ...overrides].join(' ');
}
