import { redirect } from 'next/navigation';
import Link from 'next/link';
import path from 'node:path';
import fs from 'node:fs/promises';
import { withUser } from '../../../lib/auth.mjs';
import { AppShell } from '../../../components/shell';

export const dynamic = 'force-dynamic';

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
          <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{text}</pre>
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
