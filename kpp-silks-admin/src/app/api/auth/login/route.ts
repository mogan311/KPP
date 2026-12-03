import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRoleClient } from '@/lib/db/server';
import { setSessionCookie, verifyPassword } from '@/lib/db/session';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Enter a valid email and password.' }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const db = createServiceRoleClient();

    const { data: userRow, error } = await db
      .from('kpp_users')
      .select('id, email, password_hash, full_name, phone, is_active')
      .eq('email', email)
      .maybeSingle();

    if (error || !userRow || !userRow.is_active) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    if (!verifyPassword(parsed.data.password, userRow.password_hash)) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    await setSessionCookie({
      id: userRow.id,
      email: userRow.email,
      user_metadata: {
        full_name: userRow.full_name || undefined,
        phone: userRow.phone || undefined
      }
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: userRow.id,
        email: userRow.email,
        full_name: userRow.full_name
      }
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Sign-in failed.' },
      { status: 500 }
    );
  }
}
