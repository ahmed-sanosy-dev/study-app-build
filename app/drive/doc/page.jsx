import { redirect } from 'next/navigation';
import Link from 'next/link';
import path from 'node:path';
import fs from 'node:fs/promises';
import { withUser } from '../../../lib/auth.mjs';
import { AppShell } from '../../../components/shell';

export const dynamic = 'force-dynamic';

// عرض بسيط للمستند: عناوين ونقط وبولد — من غير ما تبان علامات الماركداون.
function inline(line) {
  const parts = String(line).split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  );
}

function renderDoc(text) {
  const lines = String(text).split('\n');
  const out = [];
  let list = [];
  const flush = () => {
    if (!list.length) return;
    out.push(
      <ul key={'ul' + out.length} className="list">
        {list.map((item, i) => (
          <li className="list__row" key={i}>
            <div className="list__main">{inline(item)}</div>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line.startsWith('### ')) {
      flush();
      out.push(
        <h3 key={'q' + out.length} className="row__title">
          {inline(line.slice(4))}
        </h3>,
      );
    } else if (line.startsWith('## ')) {
      flush();
      out.push(<h3 key={'h' + out.length}>{inline(line.slice(3))}</h3>);
    } else if (line.startsWith('# ')) {
      flush();
      out.push(<h2 key={'h' + out.length}>{inline(line.slice(2))}</h2>);
    } else if (line.startsWith('- ')) {
      list.push(line.slice(2));
    } else {
      flush();
      const isAnswer = line.startsWith('الإجابة:');
      out.push(
        <p key={'p' + out.length} className={isAnswer ? 'muted' : undefined}>
          {inline(line)}
        </p>,
      );
    }
  }
  flush();
  return out;
}

const EXPORT_DIR = process.env.DRIVE_EXPORT_DIR || path.join(process.cwd(), '.drive-exports');

// عرض المستند المصدَّر: في وضع الاختبار الملف محلي، وفي الإنتاج جوجل بترجّع رابطها.
export default async function ExportedDocPage({ searchParams }) {
  const search = (await searchParams) || {};
  const name = typeof search.name === 'string' ? search.name : '';
  const user = await withUser(async (u) => u);
  if (!user) redirect('/login');
  if (!name || name.includes('/') || name.includes('..')) redirect('/drive');

  let text = '';
  try {
    text = await fs.readFile(path.join(EXPORT_DIR, `${name}.md`), 'utf8');
  } catch {
    text = '';
  }

  return (
    <AppShell crumb="درايف" title={name} back="/drive">
      {text ? (
        <section className="card stack" data-testid="exported-doc">
          {renderDoc(text)}
        </section>
      ) : (
        <section className="card">
          <div className="muted">المستند مش موجود على السيرفر ده.</div>
          <Link className="btn btn--secondary btn--sm" href="/drive">
            رجوع لدرايف
          </Link>
        </section>
      )}
    </AppShell>
  );
}
