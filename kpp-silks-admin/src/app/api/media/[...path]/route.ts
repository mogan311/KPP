import { NextRequest, NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (!Array.isArray(path) || path.length < 2) {
    return NextResponse.json({ error: 'Missing media path' }, { status: 400 });
  }

  const bucket = decodeURIComponent(path[0]);
  const objectPath = path.slice(1).map((seg) => decodeURIComponent(seg)).join('/');
  const url = process.env.DATABASE_URL;
  if (!url) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  try {
    const sql = neon(url);
    const rows = (await sql.query(
      `SELECT content_type, encode(data, 'base64') AS b64
       FROM public.kpp_media_files
       WHERE bucket = $1 AND path = $2
       LIMIT 1`,
      [bucket, objectPath]
    )) as Array<{ content_type: string; b64: string }>;

    const row = rows[0];
    if (!row || !row.b64) {
      return NextResponse.json({ error: 'Media not found' }, { status: 404 });
    }

    const buf = Buffer.from(row.b64, 'base64');
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': row.content_type || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable'
      }
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load media' },
      { status: 500 }
    );
  }
}
