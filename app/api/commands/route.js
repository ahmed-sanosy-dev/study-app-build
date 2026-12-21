import { NextResponse } from 'next/server';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam } from '../../../lib/repo.mjs';
import { query } from '../../../lib/db.mjs';
import { parseCommand } from '../../../lib/commands.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const text = String(body.text || '');
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const sources = await query(
      `select s.id, s.title from sources s
        where s.team_id = $1 and (s.scope = 'team' or s.owner_id = $2)
        order by s.created_at desc limit 100`,
      [team.id, user.id],
    );
    const exams = await query(
      `select e.id from exams e where e.owner_id = $1 and e.date >= current_date order by e.date asc limit 1`,
      [user.id],
    );
    return parseCommand(text, { sources, nearestExamId: exams[0]?.id || null });
  });
  return NextResponse.json(out);
}
