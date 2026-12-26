import React, { useId } from 'react';

interface FormaLogoProps {
  className?: string;
}

/**
 * Bespoke Forma Sculptural Origami-Prism brand emblem matching the Windows & Android app icon.
 */
export const FormaLogo: React.FC<FormaLogoProps> = ({ className = 'h-7 w-7' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 128 128" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="12" y1="8" x2="116" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0B1020" />
          <stop offset="55%" stopColor="#111932" />
          <stop offset="100%" stopColor="#15264A" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="0.28" cy="0.24" r="0.72">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-spine`} x1="34" y1="28" x2="48" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={`${uid}-mid`} x1="34" y1="68" x2="88" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={`${uid}-top`} x1="34" y1="44" x2="100" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CFEFFF" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="30" fill={`url(#${uid}-bg)`} />
      <rect x="4" y="4" width="120" height="120" rx="30" fill={`url(#${uid}-glow)`} />
      <rect x="5" y="5" width="118" height="118" rx="29" stroke="white" strokeOpacity="0.16" strokeWidth="1.5" />
      <rect x="34" y="40" width="21" height="62" rx="10.5" transform="rotate(-0.9 44 71)" fill={`url(#${uid}-spine)`} />
      <rect x="37" y="58" width="49" height="18" rx="9" transform="rotate(-8.6 61 67)" fill={`url(#${uid}-mid)`} />
      <rect x="35" y="29" width="64" height="19" rx="9.5" transform="rotate(-8.6 67 38)" fill={`url(#${uid}-top)`} />
      <path
        d="M87 72 C88 82 91 85 101 86 C91 87 88 90 87 100 C86 90 83 87 73 86 C83 85 86 82 87 72 Z"
        fill="#E0F2FE"
      />
    </svg>
  );
};
