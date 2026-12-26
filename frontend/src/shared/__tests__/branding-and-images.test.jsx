import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import BrandLogo from '../components/ui/BrandLogo.jsx';
import SmartImage from '../components/ui/SmartImage.jsx';
import { resolveMediaUrl } from '../utils/mediaUrl.js';

describe('localEpower branding and image utilities', () => {
  it('renders BrandLogo with exact localEpower casing in Times New Roman', () => {
    render(<BrandLogo size="md" showSubtitle />);
    const wordmark = screen.getByText('localEpower');
    expect(wordmark).toBeInTheDocument();
    expect(wordmark.style.fontFamily).toMatch(/Times New Roman/i);
  });

  it('normalizes backend Docker media URLs to relative paths', () => {
    expect(resolveMediaUrl('http://backend:8000/media/products/toor-dal.webp')).toBe(
      '/media/products/toor-dal.webp',
    );
    expect(resolveMediaUrl('http://127.0.0.1:8000/media/stores/banner.webp?v=1')).toBe(
      '/media/stores/banner.webp?v=1',
    );
    expect(resolveMediaUrl('/images/products/toor-dal.webp')).toBe('/images/products/toor-dal.webp');
  });

  it('falls back cleanly when an image fails to load', () => {
    render(
      <SmartImage
        src="/media/products/missing.webp"
        alt="Missing item"
        fallback={<span>Fallback View</span>}
      />,
    );
    fireEvent.error(screen.getByAltText('Missing item'));
    expect(screen.getByText('Fallback View')).toBeInTheDocument();
  });
});
