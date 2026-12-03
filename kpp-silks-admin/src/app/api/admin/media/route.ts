import { NextRequest, NextResponse } from 'next/server';
import { hasRolePermission, recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('catalog:write');
  if (!auth.ok) {
    // Allow site:write users too
    const siteAuth = await requireAdminPermission('site:write');
    if (!siteAuth.ok) return auth.response;
  }

  const activeAuth = auth.ok ? auth : await requireAdminPermission('site:write');
  if (!activeAuth.ok) return activeAuth.response;

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const folderRaw = String(formData.get('folder') || 'uploads');
    const safeFolder = folderRaw.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '') || 'uploads';

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Missing file in upload payload.' }, { status: 400 });
    }

    const isImage = ALLOWED_IMAGE_TYPES.has(file.type);
    const isVideo = ALLOWED_VIDEO_TYPES.has(file.type);
    if (!isImage && !isVideo) {
      return NextResponse.json(
        { error: `Unsupported file type "${file.type}". Allowed: JPEG, PNG, WebP, MP4.` },
        { status: 400 }
      );
    }

    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: `File exceeds ${isVideo ? '20MB' : '8MB'} size limit.` },
        { status: 400 }
      );
    }

    if (
      safeFolder.startsWith('site-console') &&
      !hasRolePermission(activeAuth.member.role, activeAuth.member.permissions_override, 'site:write')
    ) {
      return NextResponse.json({ error: 'Forbidden for site console media.' }, { status: 403 });
    }

    const ext = file.type === 'video/mp4' ? 'mp4' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'media';
    const path = `${safeFolder}/${Date.now()}-${baseName}.${ext}`;

    const db = createServiceRoleClient();
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error } = await db.storage
      .from('kpp-product-media')
      .upload(path, buffer, { contentType: file.type, upsert: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: pub } = db.storage.from('kpp-product-media').getPublicUrl(path);

    await recordAuditLog({
      actorUserId: activeAuth.user.id,
      actorEmail: activeAuth.user.email,
      actorRole: activeAuth.member.role,
      action: 'media.uploaded',
      entityType: 'storage',
      entityId: path,
      afterData: { mimeType: file.type, size: file.size, publicUrl: pub.publicUrl }
    });

    return NextResponse.json({ url: pub.publicUrl, path });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Media upload failed' },
      { status: 500 }
    );
  }
}
