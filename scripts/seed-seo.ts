/**
 * SEO Database Seeder — SmartUtilitiesAI
 *
 * Seeds all 116 routes from SEO_REGISTRY + ROUTE_CATALOG into the
 * production API at https://api.smartutilitiesai.com
 *
 * Usage:
 *   npx ts-node --project scripts/tsconfig.seed.json scripts/seed-seo.ts
 *   npx ts-node --project scripts/tsconfig.seed.json scripts/seed-seo.ts --dry-run
 */

import { ROUTE_CATALOG } from '../src/app/shared/models/seo.model';
import { SEO_REGISTRY } from '../src/app/shared/seo/seo-registry';

const API_BASE  = process.env['API_BASE'] ?? 'https://api.smartutilitiesai.com';
const SITE_ID   = 'smartutilitiesai';
const BULK_UPSERT_URL = `${API_BASE}/api/seo/pages/bulk-upsert?siteId=${SITE_ID}`;
const DRY_RUN = process.argv.includes('--dry-run');

// ─── Build records ────────────────────────────────────────────────────────────

const records = ROUTE_CATALOG.map((entry) => {
  const reg = SEO_REGISTRY[entry.routePath] ?? {};
  return {
    siteId:        SITE_ID,
    routePath:     entry.routePath,
    title:         reg.title         ?? entry.defaultTitle,
    description:   reg.description   ?? '',
    canonicalPath: reg.canonicalPath ?? entry.routePath,
    robots:        reg.robots        ?? 'index,follow',
    ogType:        reg.ogType        ?? 'website',
    ogImage:       reg.ogImage       ?? 'https://smartutilitiesai.com/assets/og/default.png',
    ogImageWidth:  reg.ogImageWidth  ?? 1200,
    ogImageHeight: reg.ogImageHeight ?? 630,
    twitterCard:   reg.twitterCard   ?? 'summary_large_image',
    twitterSite:   reg.twitterSite   ?? '@SmartUtilitiesAI',
    ogSiteName:    reg.ogSiteName    ?? 'SmartUtilitiesAI',
    jsonLd:        reg.jsonLd        ?? null,
    isActive:      true,
  };
});

// ─── Stats ────────────────────────────────────────────────────────────────────

const complete = records.filter(r => r.title.length >= 40 && r.title.length <= 65 && r.description.length >= 120 && r.description.length <= 160).length;
const partial  = records.filter(r => r.title && r.description && !(r.title.length >= 40 && r.title.length <= 65 && r.description.length >= 120 && r.description.length <= 160)).length;
const missing  = records.filter(r => !r.title || !r.description).length;
const withJsonLd = records.filter(r => r.jsonLd).length;

console.log('\n┌─────────────────────────────────────────────────┐');
console.log('│         SmartUtilitiesAI — SEO Seeder           │');
console.log('└─────────────────────────────────────────────────┘');
console.log(`\n  Total routes  : ${records.length}`);
console.log(`  Complete SEO  : ${complete}`);
console.log(`  Partial SEO   : ${partial}`);
console.log(`  Missing SEO   : ${missing}`);
console.log(`  With JSON-LD  : ${withJsonLd}`);
console.log(`  API endpoint  : ${BULK_UPSERT_URL}`);
console.log(`  Mode          : ${DRY_RUN ? '🔍 DRY RUN (no API call)' : '🚀 LIVE'}`);

// ─── Show per-route preview ───────────────────────────────────────────────────

if (DRY_RUN) {
  console.log('\n  Routes that would be seeded:\n');
  records.forEach(r => {
    const titleStatus = r.title.length >= 40 && r.title.length <= 65 ? '✓' : '~';
    const descStatus  = r.description.length >= 120 && r.description.length <= 160 ? '✓' : '~';
    console.log(`  ${titleStatus}${descStatus} ${r.routePath.padEnd(55)} | ${r.title.length}t / ${r.description.length}d${r.jsonLd ? ' | 🔷 LD' : ''}`);
  });
  console.log('\n  (No data was sent to the API)\n');
  process.exit(0);
}

// ─── POST to API ─────────────────────────────────────────────────────────────

async function seed(): Promise<void> {
  console.log('\n  Sending to API...\n');

  try {
    const res = await fetch(BULK_UPSERT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`  ✘ API error ${res.status}: ${text}`);
      process.exit(1);
    }

    const result = await res.json() as { inserted: number; updated: number; errors: string[] };

    console.log('  ┌─────────────────────────────┐');
    console.log(`  │  ✓ Inserted : ${String(result.inserted).padEnd(13)}│`);
    console.log(`  │  ✓ Updated  : ${String(result.updated).padEnd(13)}│`);
    console.log(`  │  ✘ Errors   : ${String(result.errors?.length ?? 0).padEnd(13)}│`);
    console.log('  └─────────────────────────────┘');

    if (result.errors?.length) {
      console.log('\n  Errors:');
      result.errors.forEach(e => console.log(`    - ${e}`));
    }

    console.log('\n  SEO seeding complete! 🎉\n');

    // Trigger sitemap regeneration
    console.log('  Triggering sitemap regeneration...');
    const smRes = await fetch(`${API_BASE}/api/seo/sitemap/regenerate?siteId=${SITE_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (smRes.ok) {
      const sm = await smRes.json() as { url: string };
      console.log(`  ✓ Sitemap rebuilt: ${sm.url}\n`);
    } else {
      console.log('  ~ Sitemap regeneration skipped (endpoint not ready)\n');
    }

  } catch (err: any) {
    console.error(`\n  ✘ Network error: ${err.message}`);
    console.error('    Make sure https://api.smartutilitiesai.com is reachable.\n');
    console.error('    For local dev, run with:');
    console.error('    API_BASE=http://localhost:4000 npx ts-node --project scripts/tsconfig.seed.json scripts/seed-seo.ts\n');
    process.exit(1);
  }
}

seed();
