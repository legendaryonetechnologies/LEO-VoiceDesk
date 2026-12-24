import { useState } from 'react';
import { cn } from '../../lib/utils';

interface BrandLogoProps {
  className?: string;
  compact?: boolean;
  onDark?: boolean;
}

export function BrandLogo({ className, compact = false, onDark = false }: BrandLogoProps) {
  const [src, setSrc] = useState('/logo.png');
  const [failed, setFailed] = useState(false);

  const handleError = () => {
    if (src === '/logo.png') {
      setSrc('https://www.legendaryone.in/logo.png');
    } else {
      setFailed(true);
    }
  };

  if (failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-lg font-display font-bold select-none',
          onDark ? 'bg-aqua-500/20 text-aqua-300 border border-aqua-400/30' : 'bg-navy-900 text-aqua-300',
          compact ? 'h-9 w-9 text-xs' : 'h-9 px-2.5 text-sm',
          className,
        )}
        aria-label="Legendary One"
      >
        L1
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Legendary One"
      onError={handleError}
      className={cn(
        'object-contain shrink-0 select-none',
        compact ? 'h-8 w-8 rounded-md' : 'h-8 max-w-[140px]',
        onDark && 'brightness-110',
        className,
      )}
    />
  );
}
