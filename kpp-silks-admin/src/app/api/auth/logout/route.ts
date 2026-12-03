import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/db/session';

export async function POST() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
