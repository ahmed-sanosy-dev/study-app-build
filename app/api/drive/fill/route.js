import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { myTeam } from '../../../../lib/repo.mjs';
import { listPdfs } from '../../../../lib/drive-api.mjs';
import { folderGaps, fillGaps } from '../../../../lib/drive-fill.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request) {
  const folderId = new URL(request.url).searchParams.get('folder');
  if (!folderId) return NextResponse.json({ ok: false, error: 'الفولدر مش محدد' }, { status: 400 });
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const listed = await listPdfs({ userId: user.id, folderId });
    const gaps = await folderGaps({ userId: user.id, teamId: team.id, fileNames: listed.files.map((f) => f.name) });
    return { status: 200, body: { ok: true, gaps: gaps.gaps } };
  });
  return NextResponse.json(out.body, { status: out.status });
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const folderId = String(body.folderId || '');
  if (!folderId) return NextResponse.json({ ok: false, error: 'الفولدر مش محدد' }, { status: 400 });
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const listed = await listPdfs({ userId: user.id, folderId });
    const result = await fillGaps({ userId: user.id, teamId: team.id, fileNames: listed.files.map((f) => f.name) });
    return { status: 200, body: result };
  });
  return NextResponse.json(out.body, { status: out.status });
}
