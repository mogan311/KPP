import { NextResponse } from 'next/server';
import { ROLE_PERMISSIONS } from './constants';
import { createServiceRoleClient } from './db/server';
import { getSessionUser } from './db/session';
import type { AdminMember, AdminRole, PermissionKey } from './types';

export function hasRolePermission(
  role: AdminRole,
  override: string[] | null | undefined,
  permission: PermissionKey
): boolean {
  if (role === 'owner') return true;
  const base = ROLE_PERMISSIONS[role] ?? [];
  if (base.includes('*') || base.includes(permission)) return true;
  if (Array.isArray(override) && (override.includes('*') || override.includes(permission))) {
    return true;
  }
  return false;
}

export async function getAuthenticatedUser() {
  return await getSessionUser();
}

export async function getActiveAdminMember(userId: string): Promise<AdminMember | null> {
  const adminDb = createServiceRoleClient();
  const { data, error } = await adminDb
    .from('kpp_admin_members')
    .select('id, user_id, email, full_name, role, is_active, permissions_override, created_at')
    .eq('user_id', userId)
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data) return null;
  return data as AdminMember;
}

export async function requireCustomerAuth() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    };
  }
  return { ok: true as const, user };
}

export async function requireAdminPermission(permission: PermissionKey) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    };
  }

  const member = await getActiveAdminMember(user.id);
  if (!member) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Forbidden: authorized admin membership required' },
        { status: 403 }
      )
    };
  }

  if (!hasRolePermission(member.role, member.permissions_override, permission)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: `Forbidden: missing permission "${permission}" for role "${member.role}"` },
        { status: 403 }
      )
    };
  }

  return { ok: true as const, user, member };
}

export async function recordAuditLog(params: {
  actorUserId: string;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  metadata?: Record<string, unknown>;
}) {
  try {
    const adminDb = createServiceRoleClient();
    await adminDb.from('kpp_audit_logs').insert({
      actor_user_id: params.actorUserId,
      actor_email: params.actorEmail ?? null,
      actor_role: params.actorRole ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      before_data: params.beforeData ?? null,
      after_data: params.afterData ?? null,
      metadata: params.metadata ?? {}
    });
  } catch (err) {
    console.error('Failed to record audit log:', err);
  }
}
