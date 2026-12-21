'use client';

// رفع محاضرة للوضع المحلي: الملف بيتحفظ في OPFS، والنص بيتقرا هنا في المتصفح،
// وبيتحفظ بعد كل جزء (20 صفحة). لو الجهاز تعب أو القارئ وقف، زرار «كمّل» بيكمّل
// من آخر صفحة محفوظة بدل ما يبدأ من الأول.
import { useState } from 'react';
import { createLocalSource, findByChecksum, updateLocalSource } from '../../lib/local/db.mjs';
import { writePdf } from '../../lib/local/opfs.mjs';
import { extractLocalSource } from '../../lib/local/extract.mjs';

async function sha256Hex(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export default function LocalUpload({ subjectId, onDone }) {
  const [stage, setStage] = useState('idle');
  const [progress, setProgress] = useState({ total: 0, cursor: 0 });
  const [pendingId, setPendingId] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const busy = stage === 'reading' || stage === 'storing' || stage === 'extracting';

  async function runExtraction(sourceId) {
    setStage('extracting');
    const out = await extractLocalSource({
      sourceId,
      onProgress: (row) => setProgress({ total: row.total, cursor: row.cursor }),
    });
    if (!out.ok && out.stopped) {
      setPendingId(sourceId);
      setNote('وقفنا عند صفحة ' + out.cursor + ' من ' + out.total + '. دوس «كمّل» عشان نكمل من هنا.');
      setStage('paused');
    } else if (out.ok) {
      setPendingId(null);
      setNote(
        'خلصت: ' + out.total + ' صفحة، ' + out.textPages + ' فيها نص' + (out.ocrPages ? '، و' + out.ocrPages + ' اتقروا على السيرفر كصور' : '') + '.'
      );
      setStage('idle');
      if (onDone) onDone();
    } else {
      setError(out.error || 'الاستخراج فشل.');
      setStage('idle');
    }
  }

  async function onPick(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setError('');
    setNote('');
    setProgress({ total: 0, cursor: 0 });
    try {
      if (!/\.pdf$/i.test(file.name)) {
        setError('الملف لازم يكون PDF.');
        return;
      }
      setStage('reading');
      const checksum = await sha256Hex(file);
      const duplicate = await findByChecksum(subjectId, checksum);
      if (duplicate) {
        setNote('الملف ده موجود في المادة دي على الجهاز بالفعل.');
        setStage('idle');
        return;
      }
      setStage('storing');
      const source = await createLocalSource({
        subjectId,
        title: file.name.replace(/\.pdf$/i, ''),
        checksum,
        pageCount: 0,
      });
      const filePath = await writePdf(source.id, file);
      await updateLocalSource(source.id, { filePath, status: 'extracting' });
      await runExtraction(source.id);
    } catch (err) {
      setError('الرفع المحلي فشل: ' + (err?.message || String(err)));
      setStage('idle');
    } finally {
      event.target.value = '';
    }
  }

  async function onContinue() {
    if (!pendingId) return;
    setError('');
    setNote('');
    try {
      await runExtraction(pendingId);
    } catch (err) {
      setError('الاستكمال فشل: ' + (err?.message || String(err)));
      setStage('idle');
    }
  }

  return (
    <div className="card stack" data-testid="local-upload">
      <div className="field">
        <label className="label" htmlFor={'local-file-' + subjectId}>
          ارفع PDF على الجهاز
        </label>
        <input
          className="input"
          id={'local-file-' + subjectId}
          type="file"
          accept="application/pdf,.pdf"
          onChange={onPick}
          disabled={busy}
          data-testid="local-file"
        />
      </div>

      {busy || stage === 'paused' ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="progress">
            <i
              style={{
                inlineSize:
                  stage === 'paused'
                    ? '100%'
                    : progress.total
                      ? Math.round((progress.cursor / progress.total) * 100) + '%'
                      : '12%',
              }}
            />
          </div>
          <span className="hint" aria-live="polite">
            {stage === 'reading'
              ? 'بنبصم الملف…'
              : stage === 'storing'
                ? 'بنحفظ الملف على الجهاز…'
                : stage === 'paused'
                  ? 'وقفت عند صفحة ' + progress.cursor + ' من ' + progress.total + '.'
                  : 'بنقرا الصفحات: ' + progress.cursor + ' من ' + progress.total}
          </span>
          {stage === 'paused' ? (
            <button className="btn btn--primary btn--sm" type="button" onClick={onContinue} data-testid="local-continue">
              كمّل من صفحة {progress.cursor + 1}
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? <span className="err">{error}</span> : null}
      {note ? <span className="hint" data-testid="local-upload-note">{note}</span> : null}
      <p className="small">القراءة بتحصل هنا في المتصفح، والصفحات الممسوحة بتروح للسيرفر كصور مرة واحدة وبترجع نص.</p>
    </div>
  );
}
