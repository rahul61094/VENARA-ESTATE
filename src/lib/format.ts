// Formatting helpers shared by cards, detail pages, metadata and search.

export function formatINR(value: number): string {
  if (value >= 1e7) {
    const cr = value / 1e7;
    return `₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '')} Cr`;
  }
  if (value >= 1e5) {
    const l = value / 1e5;
    return `₹${l % 1 === 0 ? l.toFixed(0) : l.toFixed(1)} L`;
  }
  return `₹${value.toLocaleString('en-IN')}`;
}

type PriceInput = {
  price?: number;
  priceOnRequest?: boolean;
  priceQualifier?: 'exact' | 'onwards' | 'negotiable' | 'per-month';
};

export function priceLabel(p: PriceInput): string {
  if (p.priceOnRequest || !p.price) return 'Price on request';
  const base = formatINR(p.price);
  switch (p.priceQualifier) {
    case 'onwards': return `${base} onwards`;
    case 'negotiable': return `${base} (negotiable)`;
    case 'per-month': return `${base} per month`;
    default: return base;
  }
}

export function sqft(n?: number): string {
  return n ? `${n.toLocaleString('en-IN')} sq ft` : '';
}

export const typeLabels: Record<string, string> = {
  apartment: 'Apartment',
  penthouse: 'Penthouse',
  villa: 'Villa',
  bungalow: 'Bungalow',
  plot: 'Plot',
  land: 'Land',
  farmhouse: 'Farmhouse',
  commercial: 'Commercial',
};

export const statusLabels: Record<string, string> = {
  available: 'Available',
  'under-offer': 'Under offer',
  sold: 'Sold',
  rented: 'Rented',
  inactive: 'Inactive',
  draft: 'Draft',
};

export const constructionLabels: Record<string, string> = {
  ready: 'Ready to move',
  'under-construction': 'Under construction',
  upcoming: 'Upcoming launch',
};

export function possessionLabel(ym?: string): string {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  if (!y) return ym;
  const d = new Date(Date.UTC(y, (m || 1) - 1, 1));
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function dateLabel(d: Date): string {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The single most useful area figure for a card, always labelled. */
export function primaryArea(p: { carpetArea?: number; usableArea?: number; builtUpArea?: number; plotArea?: number; type: string }) {
  if ((p.type === 'plot' || p.type === 'land') && p.plotArea) return { label: 'Plot', value: sqft(p.plotArea) };
  if (p.carpetArea) return { label: 'Carpet', value: sqft(p.carpetArea) };
  if (p.usableArea) return { label: 'Usable', value: sqft(p.usableArea) };
  if (p.builtUpArea) return { label: 'Built-up', value: sqft(p.builtUpArea) };
  if (p.plotArea) return { label: 'Plot', value: sqft(p.plotArea) };
  return null;
}

export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
