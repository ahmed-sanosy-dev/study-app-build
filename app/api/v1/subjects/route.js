import { NextResponse } from 'next/server';
import { userForKey } from '../../../../lib/api-keys.mjs';
import { myTeam } from '../../../../lib/repo.mjs';
import { query } from '../../../../lib/db.mjs';

export const dynamic = 'force-dynamic';

function bearer(request) {
  const header = request.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function GET(request) {
  const url = new URL(request.url);
  if (url.searchParams.get('key') || url.searchParams.get('token')) {
    return NextResponse.json({ error: 'المفتاح في الهيدر بس، مش في الرابط.' }, { status: 400 });
  }
  const ownerId = await userForKey(bearer(request));
  if (!ownerId) return NextResponse.json({ error: 'مفتاح غلط أو ملغي.' }, { status: 401 });

  const team = await myTeam(ownerId);
  if (!team) return NextResponse.json({ subjects: [] });
  const rows = await query(
    `select s.id, s.name,
            (select count(*)::int from sources src where src.subject_id = s.id and (src.scope = 'team' or src.owner_id = $2::uuid)) as lectures,
            (select coalesce(sum(src.page_count),0)::int from sources src where src.subject_id = s.id and (src.scope = 'team' or src.owner_id = $2::uuid)) as pages
       from subjects s
      where s.team_id = $1::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)
      order by s.name`,
    [team.id, ownerId]
  );
  return NextResponse.json({ subjects: rows });
}
