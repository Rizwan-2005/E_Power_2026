import { useEffect, useState } from 'react';
import { resolveMediaUrl } from '../../utils/mediaUrl.js';
import { cn } from '../../utils/cn.js';

/**
 * Resilient image component: normalizes media URLs, uses lazy loading,
 * object-cover sizing, meaningful alt text, and graceful fallback UI.
 */
export default function SmartImage({
  src,
  alt,
  fallbackSrc = '',
  fallback = null,
  className = '',
  loading = 'lazy',
  ...props
}) {
  const [failed, setFailed] = useState(false);
  const [triedFallback, setTriedFallback] = useState(false);

  const normalized = resolveMediaUrl(src);
  const normalizedFallback = resolveMediaUrl(fallbackSrc);

  useEffect(() => {
    setFailed(false);
    setTriedFallback(false);
  }, [normalized]);

  const activeSrc = !failed ? normalized : triedFallback ? '' : normalizedFallback;

  if (!activeSrc) {
    return fallback;
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => {
        if (!failed && normalizedFallback && normalized !== normalizedFallback) {
          setFailed(true);
        } else {
          setFailed(true);
          setTriedFallback(true);
        }
      }}
      className={cn('w-full h-full object-cover', className)}
      {...props}
    />
  );
}
