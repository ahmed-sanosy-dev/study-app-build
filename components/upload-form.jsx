'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FilePicker from './file-picker';
import { beginUploadAction, finishUploadAction } from '../app/subjects/actions';
import { extractSourceAction } from '../app/sources/actions';

const STAGE_LABEL = {
  hashing: 'بنجهز الملف…',
  starting: 'بنجهز الرفع…',
  uploading: 'بنرفع الملف…',
  finishing: 'بنتأكد إن الملف وصل…',
  extracting: 'بنستخرج النص…',
};

async function sha256Hex(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function UploadForm({ subjectId }) {
  const [file, setFile] = useState(null);
  const [pickerKey, setPickerKey] = useState(0);
  const [stage, setStage] = useState('idle');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const router = useRouter();
  const busy = stage !== 'idle';

  async function submit(event) {
    event.preventDefault();
    if (!file) {
      setError('اختار ملف الأول');
      return;
    }
    setError('');
    setNote('');
    try {
      setStage('hashing');
      const checksum = await sha256Hex(file);
      setStage('starting');
      const begin = await beginUploadAction({ subjectId, fileName: file.name, size: file.size, checksum });
      if (begin?.error) {
        setError(begin.error);
        setStage('idle');
        return;
      }
      if (begin?.duplicate) {
        setNote('الملف ده مرفوع قبل كده في نفس المادة.');
        setStage('idle');
        return;
      }
      setStage('uploading');
      const res = await fetch(begin.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': 'application/pdf' },
      });
      if (!res.ok) {
        setError('الرفع فشل (' + res.status + '). جرب تاني.');
        setStage('idle');
        return;
      }
      setStage('finishing');
      const done = await finishUploadAction({ subjectId, sourceId: begin.sourceId, size: file.size });
      if (done?.error) {
        setError(done.error);
        setStage('idle');
        return;
      }
      // بعد ما الملف يوصل التخزين بنشغّل الاستخراج على طول، وبعدها بنروح لشاشة المحاضرة
      setStage('extracting');
      await extractSourceAction({ sourceId: begin.sourceId });
      setFile(null);
      setPickerKey((n) => n + 1);
      setStage('idle');
      router.push('/sources/' + begin.sourceId);
    } catch (err) {
      setError('حصل خطأ: ' + (err?.message || String(err)));
      setStage('idle');
    }
  }

  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <FilePicker key={pickerKey} id="file" name="file" onPick={setFile} />

      {busy ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="progress">
            <i style={{ inlineSize: stage === 'uploading' ? '70%' : '35%' }} />
          </div>
          <span className="hint" aria-live="polite">
            {STAGE_LABEL[stage]}
          </span>
        </div>
      ) : null}

      {error ? <span className="err">{error}</span> : null}
      {note ? <span className="hint">{note}</span> : null}

      <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
        {busy ? 'بيتم الرفع…' : 'رفع'}
      </button>
    </form>
  );
}
