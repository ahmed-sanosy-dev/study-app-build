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
  if (!team) return NextResponse.json({ lectures: [] });
  const rows = await query(
    `select src.id, src.title, sub.name as subject, src.page_count,
            (select json_agg(json_build_object('page', p.number, 'text', left(coalesce(p.text,''), 400)) order by p.number)
               from pages p where p.source_id = src.id) as pages
       from sources src join subjects sub on sub.id = src.subject_id
      where src.team_id = $1::uuid and (src.scope = 'team' or src.owner_id = $2::uuid)
      order by src.created_at desc
      limit 50`,
    [team.id, ownerId]
  );
  return NextResponse.json({ lectures: rows });
}
