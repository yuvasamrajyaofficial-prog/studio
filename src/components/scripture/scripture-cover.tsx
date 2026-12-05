'use client';

import React, { useState } from 'react';
import { SudharshanaChakraIcon } from '@/components/icons/sudharshana-chakra';
import { cn } from '@/lib/utils';

const BROKEN_LEGACY_COVER_PREFIXES = [
  'https://images.unsplash.com/photo-1605806616949-1e87b487bc2a',
];

interface ScriptureCoverProps {
  src?: string | null;
  alt: string;
  tradition?: string;
  className?: string;
  imgClassName?: string;
}

export function ScriptureCover({
  src,
  alt,
  tradition,
  className,
  imgClassName,
}: ScriptureCoverProps) {
  const isKnownBroken = Boolean(
    src && BROKEN_LEGACY_COVER_PREFIXES.some((prefix) => src.startsWith(prefix)),
  );
  const [failed, setFailed] = useState(!src || isKnownBroken);

  if (failed || !src) {
    return (
      <div
        className={cn(
          'w-full h-full flex flex-col items-center justify-center px-4 text-center bg-gradient-to-br from-amber-950/35 via-card to-primary/15 border-b border-border/50',
          className,
        )}
      >
        <div className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center mb-2">
          <SudharshanaChakraIcon className="w-6 h-6" />
        </div>
        <p className="font-headline font-bold text-sm text-foreground line-clamp-1">
          {alt}
        </p>
        {tradition && (
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground mt-0.5">
            {tradition}
          </p>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('w-full h-full object-cover', imgClassName)}
    />
  );
}
