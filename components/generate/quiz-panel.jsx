'use client';

// لوحة التوليد: كويز 20 سؤال + ملخص + شرح.
// كل سؤال بيظهر برقم صفحته وبمفهومه، والمخرج المتخزن بيرجع من غير توليد تاني.
// نفس اللوحة بتشتغل للمحاضرة اللي على السيرفر وللمحاضرة المحلية: الفرق بس من فين
// بتيجي الصفحات وفين بيتخزن المخرج.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { QuizRunner } from './quiz-runner';
import { pluralizeAr } from '../../lib/ar.mjs';

// مفتاح الجهاز بيتبعت في الهيدر للنداء ده بس (مش في الـbody ولا الـquery).
function deviceKey() {
  try {
    const key = (localStorage.getItem('model_key') || '').trim();
    if (!key) return null;
    const provider = (localStorage.getItem('model_provider') || 'gemini').trim() || 'gemini';
    return { key, provider };
  } catch {
    return null;
  }
}

const LEVELS = [
  ['light', 'مختصر'],
  ['standard', 'عادي'],
  ['deep', 'مفصّل'],
];

const LEVEL_LABEL = { light: 'مختصر', standard: 'عادي', deep: 'مفصّل' };

const TYPE_LABEL = {
  mcq: 'اختيار من متعدد',
  truefalse: 'صح / خطأ',
  short: 'سؤال قصير',
};

function formatResume(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function QuizPanel({
  sourceId = null,
  title = '',
  mode = 'server',
  pages = null,
  loadPages = null,
  onStored = null,
  loadLocalStored = null,
  loadLocalLevels = null,
  loadAttempt = null,
  saveAttempt = null,
  pageHref = null,
}) {
  const [level, setLevel] = useState(null);
  const [state, setState] = useState('idle');
  const [result, setResult] = useState(null);
  const [paused, setPaused] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(null);
  const inFlight = useRef(false);
  const autoNext = useRef(false);
  const generateRef = useRef(null);
  const [storedLevels, setStoredLevels] = useState([]);

  const loadStored = useCallback(
    async (nextLevel) => {
      if (mode === 'local') {
        if (!loadLocalStored) return null;
        try {
          const stored = await loadLocalStored(nextLevel);
          // اللي بييجي من الجهاز «متخزن» مش «اتولّد دلوقتي»، حتى لو الرد الأصلي قال غير كده.
          return stored ? { ...stored, reused: true } : null;
        } catch {
          return null;
        }
      }
      if (mode !== 'server') return null;
      try {
        const res = await fetch('/api/generate?sourceId=' + encodeURIComponent(sourceId) + '&level=' + nextLevel, { cache: 'no-store' });
        const data = await res.json();
        return data?.stored || null;
      } catch {
        return null;
      }
    },
    [mode, sourceId, loadLocalStored],
  );

  const fetchAttempt = useCallback(
    async (nextLevel) => {
      try {
        if (loadAttempt) return await loadAttempt(nextLevel);
        if (mode !== 'server' || !sourceId) return null;
        const res = await fetch('/api/quiz/attempt?sourceId=' + encodeURIComponent(sourceId) + '&level=' + nextLevel, { cache: 'no-store' });
        const data = await res.json();
        return data?.attempt || null;
      } catch {
        return null;
      }
    },
    [loadAttempt, mode, sourceId],
  );

  const persistAttempt = useCallback(
    async (answers) => {
      if (saveAttempt) return saveAttempt({ answers, level, questions: result?.questions || [] });
      const res = await fetch('/api/quiz/attempt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sourceId, level, answers }),
      });
      return res.json();
    },
    [saveAttempt, sourceId, level, result],
  );

  // المستوى اللي اللوحة بتفتح عليه: آخر مستوى ليه مخرج مخزن، وإلا «عادي».
  const resolveInitialLevel = useCallback(async () => {
    try {
      if (mode === 'local') {
        if (!loadLocalLevels) return 'standard';
        const rows = await loadLocalLevels();
        return rows?.[0]?.level || 'standard';
      }
      const res = await fetch('/api/generate?sourceId=' + encodeURIComponent(sourceId), { cache: 'no-store' });
      const data = await res.json();
      setStoredLevels((data?.levels || []).map((row) => row.level).filter(Boolean));
      return data?.levels?.[0]?.level || 'standard';
    } catch {
      return 'standard';
    }
  }, [mode, sourceId, loadLocalLevels]);

  const nextLevel = LEVELS.find(([value]) => !storedLevels.includes(value)) || null;

  const levelInited = useRef(false);
  useEffect(() => {
    if (levelInited.current) return undefined;
    levelInited.current = true;
    let alive = true;
    (async () => {
      const chosen = await resolveInitialLevel();
      if (alive) setLevel(chosen);
    })();
    return () => {
      alive = false;
    };
  }, [resolveInitialLevel]);

  useEffect(() => {
    if (!level) return undefined;
    let alive = true;
    (async () => {
      setState('loading');
      setPaused(null);
      setError('');
      const stored = await loadStored(level);
      if (!alive) return;
      if (stored && stored.questions?.length) {
        setResult(stored);
        setState('ready');
        const saved = await fetchAttempt(level);
        if (alive) setAttempt(saved);
      } else {
        setResult(null);
        setState('empty');
        if (autoNext.current) {
          autoNext.current = false;
          setTimeout(() => generateRef.current?.(), 0);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [level, loadStored, fetchAttempt]);

  const runBackground = useCallback(async () => {
    for (let i = 0; i < 40; i++) {
      const res = await fetch('/api/generate/job', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sourceId }),
      });
      const data = await res.json();
      if (data?.done || data?.paused || data?.empty) return data;
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    return { ok: false, reason: 'timeout' };
  }, [sourceId]);

  const generate = useCallback(async () => {
    if (!level || inFlight.current) return;
    inFlight.current = true;
    setState('running');
    setError('');
    setPaused(null);
    try {
      let body;
      if (mode === 'local') {
        const rows = pages || (loadPages ? await loadPages() : []);
        body = { pages: rows, level, title };
      } else {
        body = { sourceId, level };
      }
      const device = deviceKey();
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(device ? { 'x-model-key': device.key, 'x-model-provider': device.provider } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 202 && data?.queued) {
        setState('background');
        const done = await runBackground();
        if (done?.paused) {
          setPaused({ resumeAt: done.resumeAt });
          setState('paused');
          return;
        }
        if (mode === 'server') {
          const stored = await loadStored(level);
          if (stored?.questions?.length) {
            setResult(stored);
            setState('ready');
            return;
          }
        }
        setState('empty');
        return;
      }
      if (!data?.ok) {
        if (data?.paused) {
          setPaused({ resumeAt: data.resumeAt });
          setState('paused');
          return;
        }
        setError(data?.code === 'no-key' ? 'no-key' : data?.error || 'التوليد ماحصلش');
        setState('error');
        return;
      }
      const payload = { ...data, level };
      if (mode === 'local' && onStored) await onStored(payload);
      setResult(payload);
      setState('ready');
    } catch (err) {
      setError(String(err?.message || err));
      setState('error');
    } finally {
      inFlight.current = false;
    }
  }, [level, loadPages, loadStored, mode, onStored, pages, runBackground, sourceId, title]);

  // بنستخدم النداء ده من زرار «ولّد بمستوى تاني» بعد ما المستوى يتغيّر.
  generateRef.current = generate;

  // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'quiz') generateRef.current?.();
    };
    window.addEventListener('study:generate', handler);
    return () => window.removeEventListener('study:generate', handler);
  }, []);

  const resumeTime = formatResume(paused?.resumeAt);

  return (
    <section className="section section--flush" data-testid="quiz-panel">
      <div className="section__head">
        <h2>الكويز والملخص</h2>
        <span className="caption">{result ? pluralizeAr(result.questions?.length || 0, 'سؤال واحد', 'سؤالان', 'أسئلة') : 'لسه ما اتولّدش'}</span>
      </div>
      <div className="card stack">
        <div className="row__text">
          <div className="row__title">المستوى</div>
          <div className="row__sub">نفس المحاضرة بمستوى تاني بتتولّد لوحدها، من غير ما ترفع الملف تاني.</div>
        </div>
        <div className="row row--flat" style={{ gap: 8, flexWrap: 'wrap' }}>
          {LEVELS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={'btn btn--sm ' + (level === value ? 'btn--primary' : 'btn--secondary')}
              data-testid={'quiz-level-' + value}
              onClick={() => setLevel(value)}
            >
              {label}
            </button>
          ))}
        </div>

        {state === 'loading' ? <div className="hint">بنشوف لو في نسخة متخزنة…</div> : null}

        {state === 'empty' ? (
          <button className="btn btn--primary btn--block" type="button" data-testid="quiz-generate" onClick={generate}>
            اعمل الكويز والملخص
          </button>
        ) : null}

        {state === 'ready' && nextLevel ? (
          <button
            className="btn btn--secondary btn--block btn--sm"
            type="button"
            data-testid="quiz-regenerate"
            onClick={() => {
              autoNext.current = true;
              setLevel(nextLevel[0]);
            }}
          >
            ولّد بمستوى تاني
          </button>
        ) : null}

        {state === 'running' || state === 'background' ? (
          <div className="hint" data-testid="quiz-running">
            {state === 'background' ? 'الشغل اتحول للخلفية وبيتولّد دلوقتي…' : 'بنولّد من المحاضرة…'}
          </div>
        ) : null}

        {state === 'paused' ? (
          <div className="card card--tint" data-testid="quiz-paused">
            <div className="row__title">التوليد رجع بكرة{resumeTime ? ' الساعة ' + resumeTime : ''}. مذاكرتك شغالة عادي.</div>
            <div className="row__sub">المحاضرة والصفحات والكويزات القديمة زي ما هي.</div>
          </div>
        ) : null}

        {state === 'error' ? (
          <div className="stack">
            <div className="err">
              {error === 'no-key'
                ? 'التوليد محتاج مفتاح موديل. ضيفه من الإعدادات وارجع.'
                : error}
            </div>
            {error === 'no-key' ? (
              <Link className="btn btn--secondary btn--block" href="/settings?focus=key">
                افتح الإعدادات وحط المفتاح
              </Link>
            ) : null}
          </div>
        ) : null}

        {state === 'ready' && result ? (
          <div className="stack" data-testid="quiz-result">
            <div className="row row--flat">
              <span className="badge" data-testid="quiz-model-source">
                {result.reused ? 'نسخة متخزنة' : 'اتولّد دلوقتي'}
              </span>
              {result.level ? <span className="caption">المستوى: {LEVEL_LABEL[result.level] || result.level}</span> : null}
            </div>
            {result.summary ? (
              <div className="card card--flush">
                <div className="row__title">الملخص</div>
                <p className="small" data-testid="quiz-summary">
                  {result.summary}
                </p>
              </div>
            ) : null}
            {result.explanation ? (
              <div className="card card--flush">
                <div className="row__title">الشرح</div>
                <p className="small" data-testid="quiz-explanation">
                  {result.explanation}
                </p>
              </div>
            ) : null}
            <QuizRunner
              questions={result.questions || []}
              initialAttempt={attempt}
              onSave={persistAttempt}
              pageHref={pageHref || ((page) => '/sources/' + sourceId + '#page-' + page)}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
