import { getCollection, type CollectionEntry } from 'astro:content';

export type Property = CollectionEntry<'properties'>;

/**
 * Demonstration listings exist only so the templates can be reviewed before
 * real inventory is loaded. They are excluded from every production build
 * unless PUBLIC_SHOW_DEMO=true is set explicitly (preview builds only).
 */
export const SHOW_DEMO = import.meta.env.PUBLIC_SHOW_DEMO === 'true';

/** Properties that get a public page: everything except drafts and inactive. */
export async function getPagedProperties(): Promise<Property[]> {
  const all = await getCollection('properties');
  return all.filter((p) => {
    if (p.data.demo && !SHOW_DEMO) return false;
    return !['draft', 'inactive'].includes(p.data.status);
  });
}

/** Properties shown in search and featured blocks: available or under offer. */
export async function getMarketedProperties(): Promise<Property[]> {
  const paged = await getPagedProperties();
  return paged
    .filter((p) => ['available', 'under-offer'].includes(p.data.status))
    .sort((a, b) => b.data.listedDate.getTime() - a.data.listedDate.getTime());
}

export function relatedProperties(current: Property, pool: Property[], n = 3): Property[] {
  const score = (p: Property) => {
    let s = 0;
    if (p.data.location === current.data.location) s += 3;
    if (p.data.type === current.data.type) s += 2;
    if (current.data.price && p.data.price) {
      const ratio = p.data.price / current.data.price;
      if (ratio > 0.6 && ratio < 1.6) s += 1;
    }
    if (p.data.demo !== current.data.demo) s -= 5;
    return s;
  };
  return pool
    .filter((p) => p.id !== current.id)
    .sort((a, b) => score(b) - score(a))
    .slice(0, n);
}

/** Compact record used by the client-side search on /properties/. */
export function toSearchRecord(p: Property, locationName: string) {
  const d = p.data;
  return {
    slug: p.id,
    title: d.title,
    refId: d.refId,
    status: d.status,
    transaction: d.transaction,
    type: d.type,
    categories: d.categories,
    location: d.location,
    locationName,
    micromarket: d.micromarket,
    price: d.priceOnRequest ? null : d.price ?? null,
    priceQualifier: d.priceQualifier,
    bedrooms: d.bedrooms ?? null,
    area: d.carpetArea ?? d.usableArea ?? d.builtUpArea ?? null,
    areaKind: d.carpetArea ? 'Carpet' : d.usableArea ? 'Usable' : d.builtUpArea ? 'Built-up' : null,
    plotArea: d.plotArea ?? null,
    construction: d.construction,
    possession: d.possession ?? null,
    amenities: [...d.amenities, ...d.features],
    featured: d.featured,
    listed: d.listedDate.getTime(),
    image: d.images[0] ?? null,
    demo: d.demo,
    dataVerified: d.dataVerified,
  };
}

export type LocationInfo = { name: string; illustration: 'skyline' | 'suburbs' | 'hills' | 'river' | 'coast' };

export async function getLocationMap(): Promise<Record<string, LocationInfo>> {
  const locs = await getCollection('locations');
  return Object.fromEntries(locs.map((l) => [l.id, { name: l.data.name, illustration: l.data.illustration }]));
}

export function artFor(type: string, loc?: LocationInfo) {
  if (type === 'plot' || type === 'land') return 'plot' as const;
  return loc?.illustration ?? 'skyline';
}
