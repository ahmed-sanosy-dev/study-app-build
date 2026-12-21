'use client';

// محاكاة امتحان كامل: سؤال ورا سؤال، من غير تصحيح قبل التسليم، وبعدها نتيجة
// ومراجعة كل سؤال. الأسئلة متخزنة، فالمحاكاة بتشتغل من غير أي مفتاح.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { pluralizeAr } from '../lib/ar.mjs';

function formatClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const TYPE_LABEL = { mcq: 'اختيار من متعدد', truefalse: 'صح / خطأ', short: 'سؤال قصير' };

export function ExamSim({ examId, exam, questions = [] }) {
  const [stage, setStage] = useState('intro');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [sessionId, setSessionId] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // وقت الامتحان: دقيقة ونص للسؤال بحد أدنى ٥ دقايق — والعدّاد تنازلي لأنه محاكاة.
  const limitSeconds = useMemo(() => Math.max(300, total * 90), [total]);

  useEffect(() => {
    if (stage !== 'running') return;
    const timer = setInterval(() => {
      setSeconds((s) => s + 1);
      setRemaining((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  const total = questions.length;
  const current = questions[index];

  const start = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/exams/simulate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ examId, action: 'start' }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.code === 'no-questions' ? 'no-questions' : 'failed');
        return;
      }
      setSessionId(data.sessionId);
      setStage('running');
      setIndex(0);
      setAnswers({});
      setSeconds(0);
      setRemaining(Math.max(300, (data.questions?.length || total) * 90));
    } catch {
      setError('failed');
    } finally {
      setBusy(false);
    }
  }, [examId]);

  const submit = useCallback(async () => {
    if (!sessionId) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/exams/simulate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ examId, action: 'submit', sessionId, answers, seconds }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError('failed');
        return;
      }
      setResult(data);
      setStage('result');
    } catch {
      setError('failed');
    } finally {
      setBusy(false);
    }
  }, [answers, examId, seconds, sessionId]);

  const answeredCount = useMemo(
    () => questions.filter((q) => String(answers[q.id] || '').trim()).length,
    [answers, questions],
  );

  if (!total) {
    return (
      <section className="card stack">
        <p className="small">
          مفيش أسئلة متولدة للمادة دي لسه. افتح محاضرة من المحاضرات واعمل الكويز الأول، وبعدها المحاكاة هتلاقي أسئلة.
        </p>
      </section>
    );
  }

  if (stage === 'result' && result) {
    return (
      <section className="card stack" data-testid="exam-result">
        <div className="card__head">
          <h2>نتيجة المحاكاة</h2>
          <span className="caption">الوقت المنقضي {formatClock(result.seconds || seconds)}</span>
        </div>
        <div className="row row--flat">
          <div className="row__text">
            <div className="row__title" data-testid="exam-score">
              {result.score === null ? 'محتاج تصحيح' : result.score + '٪ (' + result.correct + '/' + result.graded + ')'}
            </div>
            <div className="row__sub">
              {result.correct} صح من {pluralizeAr(result.graded, 'سؤال واحد', 'سؤالين', 'أسئلة')} بتتصحح آليًا ·{' '}
              {pluralizeAr(result.total, 'سؤال واحد', 'سؤالان', 'أسئلة')} في الامتحان
            </div>
          </div>
        </div>
        <div className="stack">
          {result.results.map((item, i) => (
            <div className="row row--flat" key={item.id} data-testid={'exam-review-' + i}>
              <div className="row__text">
                <div className="row__title">
                  {i + 1}. {item.prompt}
                </div>
                <div className="row__sub">
                  {item.needsReview ? 'سؤال مقالي' : item.correct ? '✓ صح' : '✗ غلط'} · إجابتك: {item.given || 'فاضي'}
                </div>
                {!item.needsReview && !item.correct ? (
                  <div className="row__sub">الإجابة الصح: {item.answer}</div>
                ) : null}
                {item.explanation ? <div className="row__sub">{item.explanation}</div> : null}
              </div>
            </div>
          ))}
        </div>
        <button
          className="btn btn--secondary btn--block"
          type="button"
          onClick={() => {
            setStage('intro');
            setResult(null);
            setAnswers({});
            setIndex(0);
            setSeconds(0);
          }}
        >
          محاكاة تانية
        </button>
      </section>
    );
  }

  if (stage === 'intro') {
    return (
      <section className="card stack" data-testid="exam-intro">
        <div className="card__head">
          <h2>محاكاة امتحان كامل</h2>
          <span className="caption">{pluralizeAr(total, 'سؤال واحد', 'سؤالان', 'أسئلة')}</span>
        </div>
        <p className="small">
          {exam?.subject_name} · {exam?.kind === 'practical' ? 'امتحان عملي' : 'امتحان فاينل'} · الأسئلة من محاضرات المادة كلها.
          مفيش تصحيح ولا تلميح قبل ما تسلّم.
        </p>
        <button className="btn btn--primary btn--block" type="button" onClick={start} disabled={busy} data-testid="exam-start">
          {busy ? 'بيبدأ…' : 'ابدأ المحاكاة'}
        </button>
        {error ? <p className="caption">المحاكاة مابدأتش. جرّب تاني.</p> : null}
      </section>
    );
  }

  return (
    <section className="card stack" data-testid="exam-running">
      <div className="card__head">
        <h2>سؤال {index + 1} من {total}</h2>
        <span className="caption" data-testid="exam-clock">
          {remaining > 0 ? 'متبقي ' + formatClock(remaining) : 'الوقت خلص'}
        </span>
      </div>

      <div className="row row--flat">
        <div className="row__text">
          <div className="row__title">{current.prompt}</div>
          <div className="row__sub">
            {TYPE_LABEL[current.type] || 'سؤال'} · {current.concept} · صفحة {current.pageNumber}
          </div>
        </div>
      </div>

      {current.type === 'mcq' && current.choices.length ? (
        <div className="stack">
          {current.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              className={
                'btn btn--block ' + (answers[current.id] === choice ? 'btn--primary btn--sm' : 'btn--secondary btn--sm')
              }
              onClick={() => setAnswers((map) => ({ ...map, [current.id]: choice }))}
            >
              {choice}
            </button>
          ))}
        </div>
      ) : current.type === 'truefalse' ? (
        <div className="stack--row">
          {['صح', 'خطأ'].map((choice) => (
            <button
              key={choice}
              type="button"
              className={
                'btn grow ' + (answers[current.id] === choice ? 'btn--primary btn--sm' : 'btn--secondary btn--sm')
              }
              onClick={() => setAnswers((map) => ({ ...map, [current.id]: choice }))}
            >
              {choice}
            </button>
          ))}
        </div>
      ) : (
        <textarea
          className="input"
          rows={4}
          value={answers[current.id] || ''}
          onChange={(e) => setAnswers((map) => ({ ...map, [current.id]: e.target.value }))}
          placeholder="اكتب إجابتك"
        />
      )}

      <div className="stack--row">
        <button
          className="btn btn--secondary grow"
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
        >
          اللي قبله
        </button>
        {index + 1 < total ? (
          <button className="btn btn--secondary grow" type="button" onClick={() => setIndex((i) => i + 1)} data-testid="exam-next">
            اللي بعده
          </button>
        ) : (
          <button className="btn btn--primary grow" type="button" onClick={submit} disabled={busy} data-testid="exam-submit">
            {busy ? 'بيسلّم…' : 'سلّم الامتحان'}
          </button>
        )}
      </div>
      <p className="caption">
        جاوبت {answeredCount} من {total}
      </p>
      {error ? <p className="caption">التسليم ماحصلش. جرّب تاني.</p> : null}
    </section>
  );
}
