/* ============================================================
   uploadProducts.js — Migrate products.json & rtd_products.json
   into Supabase products table
   ============================================================ */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// ── Config ────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL || 'YOUR_SUPABASE_URL';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'YOUR_SERVICE_ROLE_KEY_HERE';

if (SUPABASE_URL === 'YOUR_SUPABASE_URL' || SUPABASE_SERVICE_KEY === 'YOUR_SERVICE_ROLE_KEY_HERE') {
  console.error('\n❌  You must set SUPABASE_URL and SUPABASE_SERVICE_KEY!');
  console.error('    Either set the SUPABASE_SERVICE_KEY environment variable:');
  console.error('      set SUPABASE_SERVICE_KEY=eyJ... && node uploadProducts.js');
  console.error('    Or edit this file and replace YOUR_SERVICE_ROLE_KEY_HERE\n');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// ── Map a JSON product to the DB schema ───────────────────────
function mapProduct(p) {
  return {
    id: p.id,
    name: p.name,
    description: p.description || '',
    price: parseFloat(p.price),
    image: p.image || '',
    category: p.category || 'Other',
    stock: parseInt(p.stock) || 0,
    shipping_days: p.shippingDays || '2-4',
    details: p.details || {},
    bulk_pricing: p.bulkPricing || {}
  };
}

// ── Upsert in batches ─────────────────────────────────────────
async function upsertBatch(products, batchSize = 50) {
  let total = 0;
  let errors = 0;

  for (let i = 0; i < products.length; i += batchSize) {
    const batch = products.slice(i, i + batchSize);
    const { data, error } = await supabase
      .from('products')
      .upsert(batch, { onConflict: 'id' });

    if (error) {
      console.error(`  ❌ Batch ${Math.floor(i / batchSize) + 1} failed:`, error.message);
      errors += batch.length;
    } else {
      total += batch.length;
      console.log(`  ✅ Batch ${Math.floor(i / batchSize) + 1}: ${batch.length} products upserted`);
    }
  }

  return { total, errors };
}

// ── Main ──────────────────────────────────────────────────────
async function main() {
  console.log('\n🚀 Starting product upload to Supabase...\n');

  let allProducts = [];

  // 1. Load products.json
  const productsPath = path.join(__dirname, 'products.json');
  if (fs.existsSync(productsPath)) {
    const raw = JSON.parse(fs.readFileSync(productsPath, 'utf8'));
    const products = (raw.products || raw).map(mapProduct);
    console.log(`📦 products.json: ${products.length} products found`);
    allProducts.push(...products);
  } else {
    console.warn('⚠️  products.json not found, skipping.');
  }

  // 2. Load rtd_products.json
  const rtdPath = path.join(__dirname, 'rtd_products.json');
  if (fs.existsSync(rtdPath)) {
    const raw = JSON.parse(fs.readFileSync(rtdPath, 'utf8'));
    const products = (raw.products || raw).map(mapProduct);
    console.log(`📦 rtd_products.json: ${products.length} products found`);
    allProducts.push(...products);
  } else {
    console.warn('⚠️  rtd_products.json not found, skipping.');
  }

  if (allProducts.length === 0) {
    console.log('\n⚠️  No products to upload.\n');
    return;
  }

  // 3. Deduplicate by ID (last one wins)
  const dedupMap = new Map();
  allProducts.forEach(p => dedupMap.set(p.id, p));
  const unique = Array.from(dedupMap.values());
  console.log(`\n📊 Total unique products to upsert: ${unique.length}`);

  // 4. Upsert
  console.log('\n⬆️  Uploading to Supabase...\n');
  const { total, errors } = await upsertBatch(unique);

  console.log(`\n✅ Done! ${total} products uploaded successfully.`);
  if (errors) console.log(`❌ ${errors} products failed.`);
  console.log('');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
