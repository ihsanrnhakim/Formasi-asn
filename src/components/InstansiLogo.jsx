import { useState } from 'react';

function getMonogram(name = '') {
  const cleaned = name
    .replace(/Kementerian\s+/i, 'K.')
    .replace(/Badan\s+/i, 'B.')
    .replace(/Pemerintah\s+Provinsi\s+/i, 'P.')
    .replace(/Republik\s+Indonesia/gi, '')
    .trim();
  const words = cleaned.split(/[\s./-]+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return (words[0] || 'ASN').slice(0, 3).toUpperCase();
}

export default function InstansiLogo({ logoUrl, nama, size = 'md' }) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'lg'
      ? 'h-16 w-16 text-base'
      : size === 'sm'
      ? 'h-10 w-10 text-xs'
      : 'h-13 w-13 text-sm';

  if (logoUrl && !failed) {
    return (
      <div className={`${dims} flex shrink-0 items-center justify-center bg-transparent`}>
        <img
          src={logoUrl}
          alt={`Logo ${nama}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain contrast-110 brightness-105 drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dims} flex shrink-0 items-center justify-center border border-[var(--border-strong)] bg-[var(--surface-alt)] font-bold text-[var(--accent)]`}
    >
      {getMonogram(nama)}
    </div>
  );
}

