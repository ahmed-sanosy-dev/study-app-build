import { redirect } from 'next/navigation';
import { withUser } from '../../lib/auth.mjs';
import Link from 'next/link';
import { myTeam } from '../../lib/repo.mjs';
import { driveConfig, driveCredential } from '../../lib/drive.mjs';
import { driveMode, listFolders, listPdfs } from '../../lib/drive-api.mjs';
import { countPhrase } from '../../lib/count';
import { DriveImport } from '../../components/drive-import';
import { DriveFill } from '../../components/drive-fill';
import { folderGaps } from '../../lib/drive-fill.mjs';
import { ChevronIcon } from '../../components/icons';
import { AppShell } from '../../components/shell';

export const dynamic = 'force-dynamic';

export default async function DrivePage({ searchParams }) {
  const search = (await searchParams) || {};
  const folderId = typeof search.folder === 'string' ? search.folder : null;
  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const cred = await driveCredential({ userId: user.id });
    const mode = driveMode();
    const folders = mode === 'off' ? [] : (await listFolders({ userId: user.id })).folders;
    const files = folderId ? (await listPdfs({ userId: user.id, folderId })).files : [];
    const gapInfo = folderId
      ? await folderGaps({ userId: user.id, teamId: team.id, fileNames: files.map((f) => f.name) })
      : { gaps: [], imported: 0 };
    return { cred, mode, folders, files, gaps: gapInfo.gaps, imported: gapInfo.imported };
  });
  if (!data) redirect('/login');
  const { cred, mode, folders, files, gaps, imported } = data;
  const folderName = folderId ? folders.find((f) => f.id === folderId)?.name || 'الفولدر' : null;
  const config = driveConfig();

  return (
    <AppShell crumb={folderName ? 'فولدراتك / ' + folderName : 'درايف'} title={folderName || 'فولدراتك'} back={folderName ? '/drive' : undefined}>
      {search.error ? <div className="card muted">{String(search.error)}</div> : null}
      {search.connected === '1' ? <div className="card muted">درايف اتوصل.</div> : null}

      {mode === 'fake' ? (
        <div className="card muted">
          القايمة دي تجريبية على بيئة الاختبار، مش درايفك الحقيقي. الربط الحقيقي بيتفعّل لما إعدادات جوجل تتظبط.
        </div>
      ) : null}

      {mode !== 'off' && folders.length ? (
        <section className="card" data-testid="drive-folders">
          <div className="card__head">
            <h2>فولدرات درايف</h2>
            <span className="caption">{countPhrase(folders.length, 'folder')}</span>
          </div>
          <ul className="list">
            {folders.map((f) => (
              <li className={folderId === f.id ? 'list__row list__row--current' : 'list__row'} key={f.id}>
                <Link className="list__main" href={'/drive?folder=' + encodeURIComponent(f.id)}>
                  <div className="row__title">
                    <bdi>{f.name}</bdi>
                  </div>
                  <div className="row__sub">{f.count === null ? 'افتح تشوف الملفات' : countPhrase(f.count, 'file')}</div>
                </Link>
                <span className="list__go" aria-hidden="true">
                  <ChevronIcon width={16} height={16} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {folderId ? (
        <section className="card" data-testid="drive-files">
          <div className="card__head">
            <h2>
              <bdi>{folderName}</bdi>
            </h2>
            <span className="caption">{countPhrase(files.length, 'file')}</span>
          </div>
          {files.length === 0 ? (
            <div className="muted">مفيش ملفات PDF في الفولدر ده.</div>
          ) : (
            <ul className="list">
              {files.map((f) => (
                <li className="list__row" key={f.id}>
                  <div className="list__main">
                    <div className="row__title">
                      <bdi>{String(f.name).replace(/\.pdf$/i, '')}</bdi>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {files.length ? (
            <DriveImport
              folderId={folderId}
              count={countPhrase(files.length, 'file')}
              remaining={Math.max(0, files.length - (imported || 0))}
            />
          ) : null}
          {gaps.length ? (
            <div className="stack" data-testid="drive-gaps">
              <div className="muted">
                الناقص في الفولدر ده: {gaps.length === 1 ? 'محاضرة واحدة' : `${gaps.length} محاضرات`} —{' '}
                {gaps.map((g) => g.title).join(' · ')}
              </div>
              <DriveFill folderId={folderId} gaps={gaps} />
            </div>
          ) : null}
        </section>
      ) : null}

      {mode === 'off' && !config.configured ? (
        <section className="card">
          <div className="card__title">الربط مش متظبط على السيرفر</div>
          <div className="muted">
            الربط محتاج GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET و GOOGLE_REDIRECT_URI في إعدادات السيرفر. من غيرهم مفيش
            صفحة موافقة تفتح، والزرار مش هيعمل حاجة.
          </div>
          <div className="muted">لما الإعدادات تتظبط، الزرار هيوديك على موافقة جوجل وبعدها يرجعك هنا.</div>
        </section>
      ) : mode !== 'fake' && cred ? (
        <section className="card">
          <div className="card__title">درايف مربوط</div>
          <div className="muted">
            الربط شغال من {new Date(cred.connected_at).toLocaleDateString('ar-EG')} · الصلاحية: {cred.scope || 'غير محددة'}
          </div>
          <div className="muted">التطبيق بيقرا بس، ومش بيكتب في درايفك.</div>
          <form action="/api/drive/oauth/start" method="get">
            <button className="btn btn--secondary btn--block" type="submit">
              إعادة الربط
            </button>
          </form>
        </section>
      ) : mode === 'off' ? (
        <section className="card">
          <div className="card__title">درايف مش متوصل</div>
          <div className="muted">اربط درايف، اختار فولدر، والمحاضرات بتترتب في مواد لوحدها.</div>
          <form action="/api/drive/oauth/start" method="get">
            <button className="btn btn--primary btn--block" type="submit">
              اربط درايف
            </button>
          </form>
        </section>
      ) : null}
    </AppShell>
  );
}
