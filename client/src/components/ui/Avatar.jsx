import { useState } from 'react';

// Initials on a tint picked from the name, so the same person or company always looks the same.
const TINTS = ['#3553a8', '#8a4a9c', '#9c5a2e', '#2b6f73', '#a03e5c', '#5b6275', '#46703c', '#7a5c1e'];
const SIZES = { xs: 'h-5 w-5 text-[8px]', sm: 'h-7 w-7 text-2xs', md: 'h-9 w-9 text-xs', lg: 'h-10 w-10 text-sm', xl: 'h-14 w-14 text-lg', '2xl': 'h-24 w-24 text-2xl' };

const initialsOf = (name) => {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
};

/** The person's or company's picture, or their initials when there is none or it cannot be loaded. */
export default function Avatar({ name, src: picture, size = 'md', square = false, className = '' }) {
  const [broken, setBroken] = useState(null);
  const src = picture && picture !== broken ? picture : null;
  const shape = square ? 'rounded-xl' : 'rounded-full';
  const hash = [...String(name || '')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold text-white ${SIZES[size]} ${shape} ${className}`}
      style={src ? undefined : { background: TINTS[hash % TINTS.length] }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(picture)} className="h-full w-full object-cover" /> : initialsOf(name)}
    </span>
  );
}
