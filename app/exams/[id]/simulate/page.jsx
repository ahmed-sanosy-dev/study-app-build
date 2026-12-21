import { redirect } from 'next/navigation';
import { withUser } from '../../../../lib/auth.mjs';
import { examQuestions } from '../../../../lib/exam-sim.mjs';
import { AppShell } from '../../../../components/shell';
import { EmptyState } from '../../../../components/states';
import { ExamSim } from '../../../../components/exam-sim';

export const dynamic = 'force-dynamic';

export default async function SimulatePage({ params }) {
  const { id } = await params;

  const data = await withUser(async (user) => {
    const built = await examQuestions({ examId: id, userId: user.id });
    return built;
  });

  if (!data) redirect('/login');

  return (
    <AppShell crumb="محاكاة امتحان" title={data.exam?.subject_name || 'امتحان'} back="/exams">
      {data.ok ? (
        <ExamSim examId={id} exam={data.exam} questions={data.questions} />
      ) : (
        <EmptyState
          title="الامتحان مش موجود"
          line="الامتحان ده مش بتاعك أو اتمسح. ارجع لصفحة الامتحانات."
          action={<a className="btn btn--secondary" href="/exams">الامتحانات</a>}
        />
      )}
    </AppShell>
  );
}
