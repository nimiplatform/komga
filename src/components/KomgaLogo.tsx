import React from 'react';

interface KomgaLogoProps {
  readonly className?: string;
}

/**
 * Authentic Komga comic starburst emblem adapted from upstream `res/komga.svg`.
 */
export const KomgaLogo: React.FC<KomgaLogoProps> = ({ className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 512 512"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="256" cy="256" r="256" fill="#005ed3" />
    <path
      d="M256 86.7l37.1 63.7 70.6-31.4-10.5 71.7 77.1 12.9-54.1 52.3 54.1 52.3-77.1 12.9 10.5 71.7-70.6-31.4-37.1 63.7-37.1-63.7-70.6 31.4 10.5-71.7-77.1-12.9 54.1-52.3-54.1-52.3 77.1-12.9-10.5-71.7 70.6 31.4z"
      fill="#ff0335"
      stroke="#ffdf47"
      strokeWidth="22"
      strokeLinejoin="round"
    />
    <text
      x="256"
      y="330"
      textAnchor="middle"
      fill="#ffffff"
      stroke="#0f172a"
      strokeWidth="12"
      paintOrder="stroke"
      fontFamily="Impact, Arial Black, sans-serif"
      fontWeight="900"
      fontSize="235"
    >
      K
    </text>
  </svg>
);
