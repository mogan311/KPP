import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const closeSchema = z.object({
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/)
});

export async function GET() {
  const auth = await requireAdminPermission('accounting:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('kpp_monthly_closes')
    .select('*')
    .order('period_month', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ closes: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('accounting:close');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = closeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'periodMonth (YYYY-MM) is required' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  const { data, error } = await db.rpc('kpp_close_monthly_period', {
    p_period_month: parsed.data.periodMonth,
    p_actor_user_id: auth.user.id
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ closedPeriod: data }, { status: 201 });
}
