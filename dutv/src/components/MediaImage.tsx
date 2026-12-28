import { useState } from 'react';
import { Film, Tv } from 'lucide-react';
import { EDITORIAL_ASSETS } from '../data/catalog';

interface MediaImageProps {
  src?: string;
  alt: string;
  kind?: 'tv' | 'video';
  className?: string;
}

export function MediaImage({ src, alt, kind = 'video', className = '' }: MediaImageProps) {
  const [failed, setFailed] = useState(false);
  const fallbackSrc =
    kind === 'tv' ? EDITORIAL_ASSETS.broadcastBackdrop : EDITORIAL_ASSETS.halongCover;

  const resolvedSrc = !src || failed ? fallbackSrc : src;
  const [fallbackFailed, setFallbackFailed] = useState(false);

  if (fallbackFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#141720] text-[#9CA3AF] select-none ${className}`}
        aria-label={alt}
      >
        {kind === 'tv' ? <Tv className="w-6 h-6 mb-1.5 opacity-60" /> : <Film className="w-6 h-6 mb-1.5 opacity-60" />}
        <span className="text-xs px-3 text-center line-clamp-1 opacity-75">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (!failed && src && src !== fallbackSrc) {
          setFailed(true);
        } else {
          setFallbackFailed(true);
        }
      }}
      className={className}
    />
  );
}
