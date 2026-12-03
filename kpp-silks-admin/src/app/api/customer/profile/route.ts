import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireCustomerAuth } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const profileSchema = z.object({
  full_name: z.string().min(1).max(120),
  phone: z.string().max(24).optional().nullable(),
  gstin: z.string().max(20).optional().nullable()
});

const addressSchema = z.object({
  label: z.string().min(1).max(40).default('Home'),
  recipient_name: z.string().min(1).max(120),
  phone: z.string().min(6).max(24),
  line1: z.string().min(3).max(200),
  line2: z.string().max(200).optional().nullable(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  state_code: z.string().max(4).optional().nullable(),
  pincode: z.string().min(4).max(12),
  is_default: z.boolean().optional().default(false)
});

export async function GET() {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: profile }, { data: addresses }] = await Promise.all([
    db.from('kpp_customers').select('*').eq('id', auth.user.id).maybeSingle(),
    db
      .from('kpp_customer_addresses')
      .select('*')
      .eq('customer_id', auth.user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
  ]);

  return NextResponse.json({
    profile: profile ?? {
      id: auth.user.id,
      email: auth.user.email,
      full_name: auth.user.user_metadata?.full_name ?? '',
      phone: null,
      gstin: null
    },
    addresses: addresses ?? []
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid profile' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('kpp_customers')
    .upsert(
      {
        id: auth.user.id,
        email: auth.user.email ?? null,
        full_name: parsed.data.full_name,
        phone: parsed.data.phone ?? null,
        gstin: parsed.data.gstin ?? null,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ profile: data });
}

export async function POST(req: NextRequest) {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = addressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid address' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  // Ensure customer profile exists
  await db.from('kpp_customers').upsert(
    {
      id: auth.user.id,
      email: auth.user.email ?? null,
      full_name: parsed.data.recipient_name
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  if (parsed.data.is_default) {
    await db
      .from('kpp_customer_addresses')
      .update({ is_default: false })
      .eq('customer_id', auth.user.id);
  }

  const { data, error } = await db
    .from('kpp_customer_addresses')
    .insert({ ...parsed.data, customer_id: auth.user.id })
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ address: data }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get('addressId');
  if (!id) return NextResponse.json({ error: 'addressId required' }, { status: 400 });

  const db = createServiceRoleClient();
  const { error } = await db
    .from('kpp_customer_addresses')
    .delete()
    .eq('id', id)
    .eq('customer_id', auth.user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
