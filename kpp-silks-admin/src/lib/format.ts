export function formatINR(amount: number | string | null | undefined, decimals = 0): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatGrams(grams: number | string | null | undefined): string {
  const g = Number(grams ?? 0);
  if (!Number.isFinite(g)) return '0 g';
  if (Math.abs(g) >= 1000) {
    return `${(g / 1000).toFixed(3).replace(/\.?0+$/, '')} kg (${g.toLocaleString('en-IN')} g)`;
  }
  return `${g.toLocaleString('en-IN')} g`;
}

export function formatMeasure(qty: number | string | null | undefined, unitType: 'kg' | 'units' | string = 'kg'): string {
  const n = Number(qty ?? 0);
  const clean = Number.isFinite(n)
    ? unitType === 'units'
      ? Math.round(n * 1000) / 1000
      : Number(n.toFixed(3))
    : 0;
  const formatted = clean.toLocaleString('en-IN', { maximumFractionDigits: 3 });
  return unitType === 'units' ? `${formatted} ${clean === 1 ? 'unit' : 'units'}` : `${formatted} kg`;
}

export function formatDateIN(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function calculateSellingPrice(mrp: number, discountPercent: number): number {
  const cleanMrp = Math.max(0, Number(mrp || 0));
  const cleanDisc = Math.min(99, Math.max(0, Number(discountPercent || 0)));
  if (cleanMrp <= 0) return 0;
  return Math.round(cleanMrp * (1 - cleanDisc / 100));
}

export function currentMonthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}
