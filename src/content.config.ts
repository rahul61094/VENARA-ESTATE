import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * Content model. Every field the CMS (public/admin/config.yml) edits is
 * declared here, so a malformed entry fails the build instead of reaching
 * the live site.
 */

const image = z.object({
  src: z.string(),
  alt: z.string().min(3, 'Describe what the photo shows'),
  caption: z.string().optional(),
});

const properties = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/properties' }),
  schema: z.object({
    title: z.string(),
    refId: z.string().regex(/^VE-[A-Z]{3}-\d{3}$/, 'Use the format VE-LON-001'),
    status: z.enum(['available', 'under-offer', 'sold', 'rented', 'inactive', 'draft']),
    transaction: z.enum(['buy', 'rent']).default('buy'),
    type: z.enum(['apartment', 'penthouse', 'villa', 'bungalow', 'plot', 'land', 'farmhouse', 'commercial']),
    categories: z.array(z.enum(['luxury', 'second-home', 'investment', 'new-project', 'resale'])).default([]),
    location: z.string(), // slug of a locations entry
    micromarket: z.string(),
    addressLine: z.string().optional(), // public, area-level only
    price: z.number().positive().optional(), // INR
    priceQualifier: z.enum(['exact', 'onwards', 'negotiable', 'per-month']).default('exact'),
    priceOnRequest: z.boolean().default(false),
    priceBasis: z.string().optional(),
    bedrooms: z.number().int().min(0).optional(),
    bathrooms: z.number().int().min(0).optional(),
    carpetArea: z.number().positive().optional(), // sq ft, RERA definition
    builtUpArea: z.number().positive().optional(),
    usableArea: z.number().positive().optional(),
    plotArea: z.number().positive().optional(),
    construction: z.enum(['ready', 'under-construction', 'upcoming']),
    possession: z.string().optional(), // YYYY-MM
    ocStatus: z.string().optional(),
    reraNumber: z.string().optional(),
    reraQr: z.string().optional(),
    reraNote: z.string().optional(),
    developer: z.string().optional(),
    project: z.string().optional(),
    amenities: z.array(z.string()).default([]),
    features: z.array(z.string()).default([]),
    nearby: z.array(z.object({ place: z.string(), distance: z.string() })).default([]),
    images: z.array(image).default([]),
    floorPlans: z.array(image).default([]),
    brochure: z.string().optional(),
    videoUrl: z.string().url().optional(),
    mapQuery: z.string().optional(),
    featured: z.boolean().default(false),
    listedDate: z.coerce.date(),
    lastUpdated: z.coerce.date(),
    verifiedOn: z.coerce.date().optional(),
    dataVerified: z.boolean().default(false),
    sourceNote: z.string().optional(), // internal: where each figure came from
    seoTitle: z.string().max(70).optional(),
    seoDescription: z.string().max(170).optional(),
    demo: z.boolean().default(false),
  }),
});

const locations = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/locations' }),
  schema: z.object({
    name: z.string(),
    region: z.string(),
    summary: z.string(),
    order: z.number().default(10),
    illustration: z.enum(['skyline', 'suburbs', 'hills', 'river', 'coast']).default('skyline'),
    propertyTypes: z.array(z.string()).default([]),
    considerations: z.array(z.string()).default([]),
    seoTitle: z.string().max(70),
    seoDescription: z.string().max(170),
    lastUpdated: z.coerce.date(),
  }),
});

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    description: z.string().max(170),
    category: z.enum(['Buying guide', 'Due diligence', 'Location guide', 'Market insight', 'FAQ']),
    author: z.string().default('Venara Estate advisory team'),
    published: z.coerce.date(),
    updated: z.coerce.date(),
    draft: z.boolean().default(false),
    related: z.array(z.string()).default([]),
  }),
});

const services = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/services' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    order: z.number(),
    audience: z.string(),
    includes: z.array(z.string()),
    excludes: z.array(z.string()).default([]),
    cta: z.enum(['advisory', 'list', 'partner']).default('advisory'),
    seoTitle: z.string().max(70),
    seoDescription: z.string().max(170),
  }),
});

export const collections = { properties, locations, articles, services };
