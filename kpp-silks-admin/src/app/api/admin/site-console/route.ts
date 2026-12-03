import { NextRequest, NextResponse } from 'next/server';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { DEFAULT_SITE_CONFIG } from '@/lib/constants';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  const auth = await requireAdminPermission('site:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: siteRow }, { data: products }] = await Promise.all([
    db.from('kpp_site_config').select('*').eq('id', 'main').maybeSingle(),
    db
      .from('kpp_products')
      .select('id, sku, name, category, price_inr, mrp_inr, discount_percent, image_url, is_published, show_in_top8, top8_order, show_in_handloom8, handloom8_order')
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
  ]);

  return NextResponse.json({
    config: { ...DEFAULT_SITE_CONFIG, ...(siteRow?.config || {}) },
    draftConfig: siteRow?.draft_config ?? null,
    customColors: Array.isArray(siteRow?.custom_colors) ? siteRow.custom_colors : [],
    isPublished: siteRow?.is_published ?? true,
    publishedAt: siteRow?.published_at ?? siteRow?.updated_at ?? null,
    updatedAt: siteRow?.updated_at ?? null,
    products: products ?? []
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAdminPermission('site:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'reorder_showcase') {
    const kind = body.kind === 'handloom8' ? 'handloom8' : 'top8';
    const orderedIds: string[] = Array.isArray(body.orderedIds) ? body.orderedIds.slice(0, 8) : [];
    const flagCol = kind === 'top8' ? 'show_in_top8' : 'show_in_handloom8';
    const orderCol = kind === 'top8' ? 'top8_order' : 'handloom8_order';

    // Reset all in that showcase
    await db
      .from('kpp_products')
      .update({ [flagCol]: false, [orderCol]: 0 })
      .eq(flagCol, true);

    await db.from('kpp_showcase_placements').delete().eq('placement_key', kind);

    for (let i = 0; i < orderedIds.length; i++) {
      await db
        .from('kpp_products')
        .update({ [flagCol]: true, [orderCol]: i + 1 })
        .eq('id', orderedIds[i]);

      await db.from('kpp_showcase_placements').insert({
        placement_key: kind,
        product_id: orderedIds[i],
        sort_order: i + 1
      });
    }

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: `showcase.${kind}.reordered`,
      entityType: 'showcase',
      entityId: kind,
      afterData: orderedIds
    });

    return NextResponse.json({ ok: true });
  }

  const mode = body?.mode === 'draft' ? 'draft' : 'publish';
  const nextConfig = body?.config ?? DEFAULT_SITE_CONFIG;
  const nextColors = Array.isArray(body?.customColors) ? body.customColors : [];

  const { data: existing } = await db.from('kpp_site_config').select('*').eq('id', 'main').maybeSingle();

  const payload: Record<string, unknown> =
    mode === 'draft'
      ? {
          id: 'main',
          config: existing?.config ?? nextConfig,
          draft_config: nextConfig,
          custom_colors: nextColors,
          updated_at: new Date().toISOString(),
          updated_by: auth.user.id
        }
      : {
          id: 'main',
          config: nextConfig,
          draft_config: null,
          custom_colors: nextColors,
          is_published: true,
          published_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          updated_by: auth.user.id
        };

  const { error } = await db.from('kpp_site_config').upsert(payload, { onConflict: 'id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Sync categories table when publishing
  if (mode === 'publish' && Array.isArray(nextConfig.categories)) {
    for (const cat of nextConfig.categories) {
      await db
        .from('kpp_categories')
        .update({ subtitle: cat.subtitle, image_url: cat.image, updated_at: new Date().toISOString() })
        .ilike('name', cat.name);
    }
  }

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: mode === 'draft' ? 'site_console.draft_saved' : 'site_console.published',
    entityType: 'site_config',
    entityId: 'main',
    afterData: { mode, customColorsCount: nextColors.length }
  });

  return NextResponse.json({ ok: true, mode });
}
