import { NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  try {
    const db = createServiceRoleClient();
    const { error } = await db.from('kpp_business_settings').select('id').eq('id', 'default').maybeSingle();
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 503 });
    }
    return NextResponse.json({ ok: true, service: 'kpp-silks-platform', timestamp: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Health check failed' },
      { status: 503 }
    );
  }
}
