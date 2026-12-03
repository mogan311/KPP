import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRoleClient } from '@/lib/db/server';
import { hashPassword, setSessionCookie } from '@/lib/db/session';

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().max(160).optional().default('')
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter a valid email and password (min 6 characters).' },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const fullName = parsed.data.fullName.trim();
    const db = createServiceRoleClient();

    const { data: existing } = await db
      .from('kpp_users')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }

    const { data: created, error } = await db
      .from('kpp_users')
      .insert({
        email,
        password_hash: hashPassword(parsed.data.password),
        full_name: fullName
      })
      .select('id, email, full_name, phone')
      .single();

    if (error || !created) {
      return NextResponse.json({ error: error?.message || 'Could not create account.' }, { status: 500 });
    }

    await setSessionCookie({
      id: created.id,
      email: created.email,
      user_metadata: {
        full_name: created.full_name || undefined
      }
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: created.id,
        email: created.email,
        full_name: created.full_name
      }
    }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Sign-up failed.' },
      { status: 500 }
    );
  }
}
