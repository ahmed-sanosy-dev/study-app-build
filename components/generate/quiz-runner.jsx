'use client';

// الكويز بيتجاوب هنا: اختيار وصح/خطأ بيتصححوا أوتوماتيك، والسؤال القصير بيتعلّم
// بإيد صاحبه بعد ما يشوف الإجابة النموذجية. النتيجة بتتحفظ (سيرفر أو جهاز) وبتترجع
// بنسبة كل مفهوم وصفحات ترجع لها.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { pluralizeAr } from '../../lib/ar.mjs';
import { gradeAnswers, questionKey, summarize } from '../../lib/progress-core.mjs';

const TYPE_LABEL = {
  mcq: 'اختيار من متعدد',
  truefalse: 'صح / خطأ',
  short: 'سؤال قصير',
};

export function QuizRunner({ questions = [], initialAttempt = null, onSave, pageHref }) {
  const [answers, setAnswers] = useState({});
  const [phase, setPhase] = useState('answering');
  const [saved, setSaved] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!initialAttempt) return;
    const next = {};
    for (const row of initialAttempt.answers || []) {
      next[row.questionId] = { answer: row.answer, selfCorrect: row.correct };
    }
    setAnswers(next);
    setSaved(initialAttempt);
    setPhase('results');
  }, [initialAttempt]);

  const rows = useMemo(() => gradeAnswers({ questions, answers }), [questions, answers]);
  const summary = useMemo(() => summarize(rows), [rows]);
  const answeredCount = questions.filter((question, index) => String(answers[questionKey(question, index)]?.answer || '').trim().length > 0).length;
  const missing = questions.length - answeredCount;

  const persist = useCallback(
    async (nextAnswers) => {
      setSaving(true);
      setError('');
      try {
        const out = await onSave(nextAnswers);
        if (!out?.ok) setError('مش قادرين نحفظ النتيجة.');
        else setSaved(out);
      } catch {
        setError('مش قادرين نحفظ النتيجة.');
      } finally {
        setSaving(false);
      }
    },
    [onSave],
  );

  const setAnswer = (key, value) => setAnswers((prev) => ({ ...prev, [key]: { ...prev[key], answer: value } }));

  async function grade() {
    setPhase('results');
    await persist(answers);
  }

  async function markSelf(key, value) {
    const next = { ...answers, [key]: { ...answers[key], selfCorrect: value } };
    setAnswers(next);
    await persist(next);
  }

  const pages = saved?.weakPages?.length ? saved.weakPages : summary.pages;
  const score = saved && phase === 'results' ? saved.pct : summary.pct;
  const correct = saved && phase === 'results' ? saved.correct : summary.correct;

  return (
    <div className="stack" data-testid="quiz-runner">
      {phase === 'results' ? (
        <div className="card card--tint stack" data-testid="quiz-summary-card">
          <div className="row__text">
            <div className="row__title" data-testid="quiz-score">
              {correct} من {questions.length} صح — {score}٪
            </div>
            <div className="row__sub" data-testid="quiz-score-note">
              {error
                ? error + ' — النتيجة اللي فوق مش متخزنة.'
                : saved?.previousScore !== null && saved?.previousScore !== undefined
                  ? 'المرة اللي قبلها: ' + saved.previousScore + '٪'
                  : 'أول محاولة على الكويز ده'}
              {saving ? ' · بنحفظ…' : ''}
            </div>
          </div>

          <div className="stack" data-testid="quiz-concepts">
            <div className="caption">نسبة الصح لكل مفهوم</div>
            {(saved?.concepts || summary.concepts).map((cell) => (
              <div className="row row--flat" key={cell.concept} data-testid="quiz-concept-row">
                <span className="badge">{cell.pct}٪</span>
                <div className="row__text">
                  <div className="row__title">{cell.concept}</div>
                  <div className="row__sub">
                    {cell.correct} من {cell.total}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="stack" data-testid="quiz-weak-pages">
            <div className="caption">صفحات ترجع لها</div>
            {pages.length ? (
              pages.map((row) => (
                <div className="row row--flat" key={row.page} data-testid="quiz-weak-page">
                  <span className="badge">{row.misses} غلط</span>
                  <div className="row__text">
                    <div className="row__title">صفحة {row.page}</div>
                  </div>
                  <a className="btn btn--secondary btn--sm" href={pageHref(row.page)} data-testid="quiz-open-page">
                    افتح الصفحة
                  </a>
                </div>
              ))
            ) : (
              <div className="small" data-testid="quiz-no-weak">
                مفيش صفحات فيها أخطاء. تمام.
              </div>
            )}
          </div>
          <button
            className="btn btn--ghost btn--sm"
            type="button"
            data-testid="quiz-restart"
            onClick={() => {
              setPhase('answering');
              setSaved(null);
            }}
          >
            حل تاني
          </button>
        </div>
      ) : null}

      <div className="stack">
        {questions.map((question, index) => {
          const key = questionKey(question, index);
          const given = answers[key] || {};
          const row = rows[index] || {};
          const showResult = phase === 'results';
          const isChoice = question.type === 'mcq' && Array.isArray(question.choices) && question.choices.length;
          return (
            <div className="card card--flush" data-testid="quiz-question" key={key}>
              <div className="row row--flat">
                <span className="badge" data-testid="quiz-question-page">
                  من صفحة {question.page_number ?? question.pageNumber}
                </span>
                <div className="row__text">
                  <div className="row__title">
                    {index + 1}. {question.prompt}
                  </div>
                  <div className="row__sub">
                    {(TYPE_LABEL[question.type] || question.type) + (question.concept ? ' · ' + question.concept : '')}
                  </div>
                </div>
                {showResult ? (
                  <span className={'badge ' + (row.correct ? 'badge--ok' : 'badge--danger')} data-testid="quiz-mark">
                    {row.correct ? 'صح' : 'غلط'}
                  </span>
                ) : null}
              </div>

              {isChoice ? (
                <div className="row row--flat" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  {question.choices.map((choice, choiceIndex) => (
                    <button
                      key={choiceIndex}
                      type="button"
                      className={'btn btn--sm ' + (given.answer === choice ? 'btn--primary' : 'btn--secondary')}
                      data-testid="quiz-choice"
                      onClick={() => setAnswer(key, choice)}
                    >
                      {['أ', 'ب', 'ج', 'د', 'هـ'][choiceIndex] || choiceIndex + 1}. {choice}
                    </button>
                  ))}
                </div>
              ) : question.type === 'truefalse' ? (
                <div className="row row--flat" style={{ gap: 8, marginTop: 8 }}>
                  {['صح', 'خطأ'].map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={'btn btn--sm ' + (given.answer === value ? 'btn--primary' : 'btn--secondary')}
                      data-testid="quiz-tf"
                      onClick={() => setAnswer(key, value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  className="input mt-2"
                  rows={2}
                  data-testid="quiz-short-input"
                  placeholder="اكتب إجابتك"
                  value={given.answer || ''}
                  onChange={(event) => setAnswer(key, event.target.value)}
                />
              )}

              {showResult ? (
                <div className="small mt-2" data-testid="quiz-answer">
                  <div>
                    <strong>الإجابة: </strong>
                    {question.answer}
                  </div>
                  {question.explanation ? <div className="caption mt-1">{question.explanation}</div> : null}
                  {row.graded === 'self' ? (
                    <div className="row row--flat" style={{ gap: 8, marginTop: 8 }}>
                      <span className="caption">إجابتك صح؟</span>
                      <button
                        type="button"
                        className={'btn btn--sm ' + (given.selfCorrect === true ? 'btn--primary' : 'btn--secondary')}
                        data-testid="quiz-self-correct"
                        onClick={() => markSelf(key, true)}
                      >
                        صح
                      </button>
                      <button
                        type="button"
                        className={'btn btn--sm ' + (given.selfCorrect === false ? 'btn--primary' : 'btn--secondary')}
                        data-testid="quiz-self-wrong"
                        onClick={() => markSelf(key, false)}
                      >
                        غلط
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {phase === 'answering' ? (
        <div className="stack">
          {missing > 0 ? (
            <div className="hint" data-testid="quiz-missing">
              فاضل {pluralizeAr(missing, 'سؤال واحد', 'سؤالان', 'أسئلة')}.
            </div>
          ) : null}
          <button
            className="btn btn--primary btn--block"
            type="button"
            data-testid="quiz-grade"
            disabled={missing > 0}
            onClick={grade}
          >
            صحّح
          </button>
        </div>
      ) : null}
    </div>
  );
}
