import React from 'react';
import logoImg from '@/src/assets/images/fetch-logo.png';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

/**
 * FETCH logo — the approved brand mark (magnet pulling a download arrow).
 * Rendered from the real asset, never redrawn, so the in-app logo matches
 * the launcher icon and the brand board exactly.
 */
export const Logo: React.FC<LogoProps> = ({ size = 'md', className = '' }) => {
  const dimensions = {
    sm: 'w-9 h-9 rounded-xl',
    md: 'w-11 h-11 rounded-2xl',
    lg: 'w-14 h-14 rounded-2xl',
    xl: 'w-24 h-24 rounded-3xl',
  }[size];

  return (
    <div
      className={`overflow-hidden shrink-0 ${dimensions} ${className}`}
      aria-label="FETCH شعار"
    >
      <img
        src={logoImg}
        alt="FETCH"
        className="w-full h-full object-cover"
        draggable={false}
      />
    </div>
  );
};
