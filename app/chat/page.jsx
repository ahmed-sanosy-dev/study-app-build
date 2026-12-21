import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { listChatSources, ensureSession, listMessages } from '../../lib/chat.mjs';
import { AppShell } from '../../components/shell';
import { EmptyState } from '../../components/states';
import { sendBookMessageAction, sendAssistantMessageAction } from './actions';

export const dynamic = 'force-dynamic';

export default async function ChatPage({ searchParams }) {
  const search = (await searchParams) || {};
  const sourceId = typeof search.source === 'string' ? search.source : null;
  const assistant = search.assistant === '1';

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { sources: [], messages: [], assistantMessages: [], current: null };
    const sources = await listChatSources({ userId: user.id, teamId: team.id });
    const current = sourceId ? sources.find((s) => s.id === sourceId) || null : null;
    const bookSession = current
      ? await ensureSession({ userId: user.id, teamId: team.id, sourceId: current.id, kind: 'book' })
      : null;
    const assistantSession = assistant
      ? await ensureSession({ userId: user.id, teamId: team.id, sourceId: null, kind: 'assistant' })
      : null;
    return {
      sources,
      current,
      messages: bookSession ? await listMessages({ sessionId: bookSession }) : [],
      assistantMessages: assistantSession ? await listMessages({ sessionId: assistantSession }) : [],
    };
  });

  if (!data) redirect('/login');
  const { sources, current, messages, assistantMessages } = data;

  return (
    <AppShell crumb="اسأل" title="اسأل">
      {search.error ? <div className="card muted">{String(search.error)}</div> : null}

      <section className="card">
        <div className="card__title">اسأل محاضرة</div>
        <div className="muted">الرد من صفحات المحاضرة بس، ولو الإجابة مش موجودة يقولك مش موجودة.</div>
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
          <form method="get" action="/chat" className="stack">
            <label className="field">
              <span className="field__label">المحاضرة</span>
              <select className="input" name="source" defaultValue={sourceId || ''} required>
                <option value="">اختار محاضرة</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {s.page_count} صفحة
                  </option>
                ))}
              </select>
            </label>
            <button className="btn btn--secondary btn--block" type="submit">
              ابدأ المحادثة
            </button>
          </form>
        )}
      </section>

      {current ? (
        <section className="card">
          <div className="card__title">{current.title}</div>
          {messages.length === 0 ? (
            <div className="muted">مفيش رسائل لسه. اسأل أول سؤال.</div>
          ) : (
            <ul className="list">
              {messages.map((m) => (
                <li key={m.id} className="list__row">
                  <div className="list__main">
                    <div className="row__title">{m.role === 'user' ? 'إنت' : 'الرد'}</div>
                    <div className="row__sub">{m.text}</div>
                    {m.pages && m.pages.length ? <div className="row__sub">من صفحة {m.pages.join('، ')}</div> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form action={sendBookMessageAction} className="stack">
            <input type="hidden" name="source_id" value={current.id} />
            <label className="field">
              <span className="field__label">سؤالك</span>
              <input className="input" name="question" type="text" required />
            </label>
            <button className="btn btn--primary btn--block" type="submit">
              ابعت
            </button>
          </form>
        </section>
      ) : null}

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
