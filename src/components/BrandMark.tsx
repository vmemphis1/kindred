import { useId } from 'react';

interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-9 w-9 rounded-xl' }: BrandMarkProps) {
  const id = useId();
  const bgId = `${id}-bg`;
  const glowId = `${id}-glow`;
  const sparkId = `${id}-spark`;
  const clipId = `${id}-heart`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 overflow-hidden ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EB7361" />
          <stop offset="52%" stopColor="#E06354" />
          <stop offset="100%" stopColor="#C84B3E" />
        </linearGradient>
        <radialGradient id={glowId} cx="32" cy="12" r="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF5E8" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FFF5E8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={sparkId} x1="32" y1="11" x2="32" y2="22.4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE796" />
          <stop offset="100%" stopColor="#F4B343" />
        </linearGradient>
        <clipPath id={clipId}>
          <path d="M32 53.2C30.9 53.2 12.5 41.6 12.5 29.4C12.5 22.8 17.5 18.2 23.6 18.2C27.5 18.2 30.6 20.4 32 23.8C33.4 20.4 36.5 18.2 40.4 18.2C46.5 18.2 51.5 22.8 51.5 29.4C51.5 41.6 33.1 53.2 32 53.2Z" />
        </clipPath>
      </defs>
      <rect width="64" height="64" fill={`url(#${bgId})`} />
      <rect width="64" height="64" fill={`url(#${glowId})`} />
      <g clipPath={`url(#${clipId})`}>
        <rect x="12" y="17" width="40" height="38" fill="#FAF7F2" fillOpacity="0.8" />
        <path d="M10 17H32.2C31.8 27.3 33.6 38 40.5 49.3L32 54.8H10V17Z" fill="#FAF7F2" />
      </g>
      <path
        d="M32 11C32.7 14.5 34.1 15.9 37.6 16.6C34.1 17.3 32.7 18.7 32 22.2C31.3 18.7 29.9 17.3 26.4 16.6C29.9 15.9 31.3 14.5 32 11Z"
        fill={`url(#${sparkId})`}
      />
    </svg>
  );
}
