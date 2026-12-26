import React from 'react';

/** Student photo, or the first letter of the name when there is none. */
export default function StudentAvatar({ name, src, size = 40, className = '' }: { name: string; src?: string | null; size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-laut-muda font-bold uppercase text-laut ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : (name.trim().charAt(0) || '?')}
    </span>
  );
}
