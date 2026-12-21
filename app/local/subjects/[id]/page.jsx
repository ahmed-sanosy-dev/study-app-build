import LocalSubjectView from '../../../../components/local/local-subject-view';

export const dynamic = 'force-dynamic';

export default async function LocalSubjectPage({ params }) {
  const { id } = await params;
  return <LocalSubjectView subjectId={id} />;
}
