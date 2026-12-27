import React, { useId } from 'react';

interface FormaLogoProps {
  className?: string;
}

/**
 * Unified Forma Architectural Geometric "F" monogram matching the Windows, Android & PWA icon.
 */
export const FormaLogo: React.FC<FormaLogoProps> = ({ className = 'h-7 w-7' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 128 128" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="10" y1="8" x2="116" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16223C" />
          <stop offset="52%" stopColor="#10192E" />
          <stop offset="100%" stopColor="#0A1020" />
        </linearGradient>
        <radialGradient id={`${uid}-keyLight`} cx="0.24" cy="0.16" r="0.68">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#60A5FA" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-rim`} x1="12" y1="8" x2="118" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DBEAFE" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id={`${uid}-frame`} x1="44" y1="26" x2="54" y2="102" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DCE8FA" />
        </linearGradient>
        <linearGradient id={`${uid}-accent`} x1="60" y1="54" x2="88" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path d="M64 3.6 C106.8 3.6 124.4 21.2 124.4 64 C124.4 106.8 106.8 124.4 64 124.4 C21.2 124.4 3.6 106.8 3.6 64 C3.6 21.2 21.2 3.6 64 3.6 Z" fill={`url(#${uid}-bg)`} />
      <path d="M64 3.6 C106.8 3.6 124.4 21.2 124.4 64 C124.4 106.8 106.8 124.4 64 124.4 C21.2 124.4 3.6 106.8 3.6 64 C3.6 21.2 21.2 3.6 64 3.6 Z" fill={`url(#${uid}-keyLight)`} />
      <path d="M64 4.6 C106.2 4.6 123.4 21.8 123.4 64 C123.4 106.2 106.2 123.4 64 123.4 C21.8 123.4 4.6 106.2 4.6 64 C4.6 21.8 21.8 4.6 64 4.6 Z" stroke={`url(#${uid}-rim)`} strokeWidth="1.8" />
      <path d="M40.7 26 H95.9 C98.4 26 100.1 28.4 99.2 30.8 L95.3 41.6 C94.8 43.0 93.5 44 91.9 44 H54.5 V97.8 C54.5 100.1 52.6 102 50.3 102 H40.7 C38.4 102 36.5 100.1 36.5 97.8 V30.2 C36.5 27.9 38.4 26 40.7 26 Z" fill={`url(#${uid}-frame)`} />
      <path d="M65.0 54.5 H86.5 C88.9 54.5 90.6 56.9 89.8 59.2 L86.3 68.7 C85.8 70.1 84.5 71 83.0 71 H65.0 C63.1 71 61.5 69.4 61.5 67.5 V58.0 C61.5 56.1 63.1 54.5 65.0 54.5 Z" fill={`url(#${uid}-accent)`} />
    </svg>
  );
};
