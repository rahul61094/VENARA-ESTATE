import site from '../data/site.json';

const SITE_URL = (import.meta.env.SITE || 'https://www.venaraestate.com').replace(/\/$/, '');

export function absolute(path: string): string {
  return path.startsWith('http') ? path : `${SITE_URL}${path}`;
}

/** Organization / RealEstateAgent markup. Only verified, published facts. */
export function organizationSchema() {
  const sameAs = Object.values(site.social).filter(Boolean);
  const address: Record<string, string> = {
    '@type': 'PostalAddress',
    streetAddress: `${site.address.line1}, ${site.address.line2}`,
    addressLocality: site.address.city,
    addressRegion: site.address.region,
    addressCountry: site.address.country,
  };
  if (site.address.postalCode) address.postalCode = site.address.postalCode;
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateAgent',
    '@id': `${SITE_URL}/#organization`,
    name: site.name,
    slogan: site.tagline,
    url: `${SITE_URL}/`,
    logo: absolute('/brand/logo.png'),
    image: absolute('/brand/og-default.png'),
    telephone: site.phoneE164,
    email: site.email,
    address,
    areaServed: ['Mumbai', 'Lonavala', 'Karjat', 'Alibaug'].map((name) => ({ '@type': 'Place', name })),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export function breadcrumbSchema(items: { name: string; href: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absolute(it.href),
    })),
  };
}

export function articleSchema(a: { title: string; description: string; url: string; published: Date; updated: Date; author: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: a.title,
    description: a.description,
    mainEntityOfPage: absolute(a.url),
    datePublished: a.published.toISOString(),
    dateModified: a.updated.toISOString(),
    author: { '@type': 'Organization', name: a.author, url: `${SITE_URL}/about/` },
    publisher: { '@id': `${SITE_URL}/#organization` },
    image: absolute('/brand/og-default.png'),
  };
}
