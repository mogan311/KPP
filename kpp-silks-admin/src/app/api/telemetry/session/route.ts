import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getActiveAdminMember, getAuthenticatedUser } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const heartbeatSchema = z.object({
  sessionToken: z.string().min(8).max(128)
});

function hashToken(raw: string): string {
  const salt = process.env.SESSION_HASH_SALT || 'kpp-silks-session-salt';
  return crypto.createHash('sha256').update(`${salt}:${raw}`).digest('hex');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = heartbeatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid session payload' }, { status: 400 });
    }

    const tokenHash = hashToken(parsed.data.sessionToken);
    const user = await getAuthenticatedUser();
    const admin = user ? await getActiveAdminMember(user.id) : null;
    const actorType = admin ? 'admin' : user ? 'customer' : 'anonymous';

    const db = createServiceRoleClient();
    const { data: existing } = await db
      .from('kpp_activity_sessions')
      .select('id, started_at, page_views')
      .eq('session_token_hash', tokenHash)
      .maybeSingle();

    const now = new Date();
    if (existing) {
      const startedMs = new Date(existing.started_at).getTime();
      const durationSeconds = Math.max(0, Math.round((now.getTime() - startedMs) / 1000));
      await db
        .from('kpp_activity_sessions')
        .update({
          last_seen_at: now.toISOString(),
          duration_seconds: durationSeconds,
          page_views: (existing.page_views ?? 1) + 1,
          actor_type: actorType,
          user_id: user?.id ?? null
        })
        .eq('id', existing.id);
    } else {
      await db.from('kpp_activity_sessions').insert({
        session_token_hash: tokenHash,
        actor_type: actorType,
        user_id: user?.id ?? null,
        started_at: now.toISOString(),
        last_seen_at: now.toISOString(),
        duration_seconds: 0,
        page_views: 1
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Telemetry failed' },
      { status: 500 }
    );
  }
}
