// المراجعة المتباعدة: النقاط اللي غلطت فيها بترجع بعد فترات متزايدة.
// الجدول: غلط → بعد 4 ساعات · عرفت أول مرة → بعد 3 أيام · عرفت تاني → بعد 7 أيام · بعد كده كل 21 يوم.
import { query } from './db.mjs';

const NEXT = { weak: 3, learning: 7, known: 21 };

export async function dueReview({ userId, teamId, limit = 20 }) {
  const rows = await query(
    `select w.id, w.page_number, w.misses, w.state, w.due_at,
            src.id as source_id, src.title as source_title,
            p.text as page_text
       from weak_points w
       join sources src on src.id = w.source_id
       left join pages p on p.source_id = w.source_id and p.number = w.page_number
      where w.owner_id = $1::uuid and src.team_id = $2::uuid and w.state <> 'known'
      order by coalesce(w.due_at, to_timestamp(0)) asc, w.misses desc
      limit $3`,
    [userId, teamId, limit],
  );
  const now = new Date();
  const due = rows.filter((r) => !r.due_at || new Date(r.due_at) <= now);
  const waiting = rows.filter((r) => r.due_at && new Date(r.due_at) > now);
  return { due, waiting };
}

export async function answerReview({ userId, id, known }) {
  const rows = await query('select id, state, misses from weak_points where id = $1 and owner_id = $2', [id, userId]);
  const row = rows[0];
  if (!row) return { ok: false, error: 'النقطة مش موجودة' };

  if (!known) {
    await query(
      `update weak_points set state = 'weak', misses = misses + 1, last_seen = now(), due_at = now() + interval '4 hours'
        where id = $1 and owner_id = $2`,
      [id, userId],
    );
    return { ok: true, state: 'weak', nextInDays: 0 };
  }

  const nextState = row.state === 'weak' ? 'learning' : 'known';
  const days = NEXT[row.state] || NEXT.weak;
  await query(
    `update weak_points set state = $3, last_seen = now(), due_at = now() + ($4 || ' days')::interval
      where id = $1 and owner_id = $2`,
    [id, userId, nextState, String(days)],
  );
  return { ok: true, state: nextState, nextInDays: days };
}
