import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { listChatSources, ensureSession, listMessages, resolveScope } from '../../lib/chat.mjs';
import { AppShell } from '../../components/shell';
import { EmptyState } from '../../components/states';
import { sendScopeMessageAction, sendAssistantMessageAction } from './actions';

export const dynamic = 'force-dynamic';

function Citations({ message }) {
  const refs = Array.isArray(message.citations) ? message.citations.filter((c) => c && c.page) : [];
  if (!refs.length) return null;
  const seen = new Set();
  const unique = refs.filter((c) => {
    const key = `${c.source_id || c.title}-${c.page}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return (
    <div className="chips">
      {unique.map((c, i) => (
        <span className="chip" key={`${c.title || 'مرجع'}-${c.page}-${i}`}>
          {c.title ? `${c.title} — ` : ''}صفحة {c.page}
        </span>
      ))}
    </div>
  );
}

export default async function ChatPage({ searchParams }) {
  const search = (await searchParams) || {};
  const sourceId = typeof search.source === 'string' && search.source ? search.source : null;
  const subjectId = typeof search.subject === 'string' && search.subject ? search.subject : null;
  const assistant = search.assistant === '1';

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { sources: [], subjects: [], messages: [], assistantMessages: [], scopeCount: 0, current: null };
    const sources = await listChatSources({ userId: user.id, teamId: team.id });
    const subjects = [];
    const seen = new Set();
    for (const s of sources) {
      if (s.subject_id && !seen.has(s.subject_id)) {
        seen.add(s.subject_id);
        subjects.push({ id: s.subject_id, name: s.subject_name || 'مادة' });
      }
    }
    const current = sourceId ? sources.find((s) => s.id === sourceId) || null : null;
    const scopeIds = await resolveScope({ userId: user.id, teamId: team.id, subjectId, sourceId });
    const bookSession = await ensureSession({ userId: user.id, teamId: team.id, sourceId, kind: 'book' });
    const assistantSession = assistant
      ? await ensureSession({ userId: user.id, teamId: team.id, sourceId: null, kind: 'assistant' })
      : null;
    return {
      sources,
      subjects,
      current,
      scopeCount: scopeIds.length,
      messages: bookSession ? await listMessages({ sessionId: bookSession }) : [],
      assistantMessages: assistantSession ? await listMessages({ sessionId: assistantSession }) : [],
    };
  });

  if (!data) redirect('/login');
  const { sources, subjects, current, messages, assistantMessages, scopeCount } = data;
  const scopeLabel = current
    ? current.title
    : subjectId
      ? `${(subjects.find((s) => s.id === subjectId) || {}).name || 'مادة'} — ${scopeCount} محاضرة`
      : `كل المكتبة — ${scopeCount} محاضرة`;

  return (
    <AppShell crumb="اسأل" title="اسأل">
      {search.error ? <div className="card muted">{String(search.error)}</div> : null}

      <section className="card">
        <div className="card__title">اسأل المكتبة</div>
        <div className="muted">
          الرد من صفحات محاضراتك بس، ولو الإجابة مش موجودة يقولك مش موجودة. كل مرجع بيقول
          المحاضرة ورقم الصفحة.
        </div>
        {sources.length === 0 ? (
          <EmptyState
            line="مفيش محاضرات لسه. ارفع أول PDF من المكتبة."
            action={
              <Link className="btn btn--secondary btn--sm" href="/library">
                المكتبة
              </Link>
            }
          />
        ) : (
          <>
            <form method="get" action="/chat" className="stack mt-3">
              <label className="field">
                <span className="field__label">المادة</span>
                <select className="input" name="subject" defaultValue={subjectId || ''}>
                  <option value="">كل المواد</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">النطاق</span>
                <select className="input" name="source" defaultValue={sourceId || ''}>
                  <option value="">كل المحاضرات في النطاق</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} · {s.page_count} صفحة
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn btn--secondary btn--block" type="submit">
                حدّد النطاق
              </button>
            </form>

            <div className="row__sub mt-3">النطاق الحالي: {scopeLabel}</div>

            {messages.length === 0 ? (
              <div className="muted mt-3">مفيش رسائل في النطاق ده لسه. اسأل أول سؤال.</div>
            ) : (
              <ul className="list mt-3">
                {messages.map((m) => (
                  <li key={m.id} className="list__row">
                    <div className="list__main">
                      <div className="row__title">{m.role === 'user' ? 'إنت' : 'الرد'}</div>
                      <div className="row__sub">{m.text}</div>
                      {m.role === 'assistant' ? <Citations message={m} /> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form action={sendScopeMessageAction} className="stack mt-3">
              <input type="hidden" name="source_id" value={sourceId || ''} />
              <input type="hidden" name="subject_id" value={subjectId || ''} />
              <label className="field">
                <span className="field__label">سؤالك</span>
                <input className="input" name="question" type="text" required />
              </label>
              <button className="btn btn--primary btn--block" type="submit">
                ابعت
              </button>
            </form>
          </>
        )}
      </section>

      <section className="card">
        <div className="card__title">اسأل المساعد</div>
        <div className="muted">تنظيم مذاكرة وشرح عام. مش بيرد من محتوى محاضراتك.</div>
        {assistantMessages.length ? (
          <ul className="list">
            {assistantMessages.map((m) => (
              <li key={m.id} className="list__row">
                <div className="list__main">
                  <div className="row__title">{m.role === 'user' ? 'إنت' : 'الرد'}</div>
                  <div className="row__sub">{m.text}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <form action={sendAssistantMessageAction} className="stack">
          <label className="field">
            <span className="field__label">سؤالك للمساعد</span>
            <input className="input" name="question" type="text" required />
          </label>
          <button className="btn btn--secondary btn--block" type="submit">
            ابعت للمساعد
          </button>
        </form>
      </section>
    </AppShell>
  );
}
