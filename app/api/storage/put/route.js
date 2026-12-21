// الرفع الموقّع المحلي: بديل Supabase Storage في التطوير.
// المتصفح بيرفع الملف هنا بالرابط الموقّع، فمش بيعدي على الـserver action.
import { NextResponse } from 'next/server';
import { verifySignedUpload, putObject, storageDriver } from '../../../../lib/storage.mjs';
import { MAX_UPLOAD_BYTES } from '../../../../lib/upload.mjs';

export const runtime = 'nodejs';

const PATH_SHAPE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/;

export async function PUT(request) {
  if (storageDriver() === 'supabase') {
    return NextResponse.json({ error: 'not used when Supabase Storage is configured' }, { status: 404 });
  }
  const url = new URL(request.url);
  const objectPath = url.searchParams.get('path') || '';
  const expiresAt = Number(url.searchParams.get('exp') || 0);
  const token = url.searchParams.get('token') || '';

  if (!PATH_SHAPE.test(objectPath)) return NextResponse.json({ error: 'bad path' }, { status: 400 });
  if (!verifySignedUpload({ objectPath, expiresAt, token })) {
    return NextResponse.json({ error: 'bad token' }, { status: 403 });
  }

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0) return NextResponse.json({ error: 'empty' }, { status: 400 });
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return NextResponse.json({ error: 'too big' }, { status: 413 });

  await putObject(objectPath, bytes, request.headers.get('content-type') || 'application/pdf');
  return NextResponse.json({ ok: true, size: bytes.byteLength });
}
