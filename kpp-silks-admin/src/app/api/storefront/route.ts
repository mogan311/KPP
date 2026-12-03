import { NextResponse } from 'next/server';
import { DEFAULT_SITE_CONFIG, ESSENTIAL_COLORS } from '@/lib/constants';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  try {
    const db = createServiceRoleClient();

    const [
      { data: products, error: prodErr },
      { data: siteRow },
      { data: categories },
      { data: collections },
      { data: swatches }
    ] = await Promise.all([
      db
        .from('kpp_products')
        .select('*')
        .eq('is_published', true)
        .eq('is_archived', false)
        .order('created_at', { ascending: false }),
      db.from('kpp_site_config').select('config, custom_colors, updated_at').eq('id', 'main').maybeSingle(),
      db.from('kpp_categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      db.from('kpp_collections').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      db.from('kpp_colour_swatches').select('*').eq('is_active', true).order('sort_order', { ascending: true })
    ]);

    if (prodErr) {
      return NextResponse.json({ error: prodErr.message }, { status: 500 });
    }

    const siteConfig = {
      ...DEFAULT_SITE_CONFIG,
      ...(siteRow?.config && typeof siteRow.config === 'object' ? siteRow.config : {})
    };

    const customColors = Array.isArray(siteRow?.custom_colors) ? siteRow.custom_colors : [];
    const paletteMap = new Map<string, { name: string; hex: string }>();
    ESSENTIAL_COLORS.forEach((c) => paletteMap.set(c.name.toLowerCase(), c));
    (swatches ?? []).forEach((s) => paletteMap.set(s.name.toLowerCase(), { name: s.name, hex: s.hex_code }));
    customColors.forEach((c: { name?: string; hex?: string }) => {
      if (c?.name) paletteMap.set(c.name.toLowerCase(), { name: c.name, hex: c.hex || '#8b3154' });
    });

    return NextResponse.json({
      products: products ?? [],
      siteConfig,
      categories: categories ?? [],
      collections: collections ?? [],
      colors: Array.from(paletteMap.values()),
      customColors
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load storefront' },
      { status: 500 }
    );
  }
}
