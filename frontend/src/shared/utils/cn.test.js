import { describe, expect, it } from 'vitest';
import { cnOverride } from './cn.js';

describe('cnOverride', () => {
  it('removes conflicting base background, border color, and text color classes', () => {
    const result = cnOverride(
      'bg-white rounded-2xl border border-gray-200 shadow-card',
      'p-6 bg-brand-800 border-brand-900 text-white',
    );
    expect(result).not.toContain('bg-white');
    expect(result).not.toContain('border-gray-200');
    expect(result).toContain('border ');
    expect(result).toContain('bg-brand-800');
    expect(result).toContain('border-brand-900');
    expect(result).toContain('text-white');
  });

  it('preserves text size utilities when overriding text color', () => {
    const result = cnOverride(
      'bg-surface-subtle text-ink-primary hover:bg-gray-200 text-sm',
      'bg-white text-brand-900 hover:bg-green-50',
    );
    expect(result).not.toContain('bg-surface-subtle');
    expect(result).not.toContain('text-ink-primary');
    expect(result).not.toContain('hover:bg-gray-200');
    expect(result).toContain('text-sm');
    expect(result).toContain('bg-white');
    expect(result).toContain('text-brand-900');
    expect(result).toContain('hover:bg-green-50');
  });
});
