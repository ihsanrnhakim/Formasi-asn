export function formatNumber(n) {
  if (n == null || Number.isNaN(Number(n))) return '-';
  return new Intl.NumberFormat('id-ID').format(Number(n));
}

export function formatRupiah(n) {
  if (!n || Number(n) <= 0) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(n));
}

export function formatRupiahCompact(n) {
  if (!n || Number(n) <= 0) return '-';
  const num = Number(n);
  if (num >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} jt`;
  }
  return formatRupiah(num);
}

export function formatDateTime(iso) {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function splitPipes(str) {
  if (!str) return [];
  return str
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

