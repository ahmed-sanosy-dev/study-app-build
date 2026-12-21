import LocalLecture from '../../../../components/local/local-lecture';

export const dynamic = 'force-dynamic';

export default async function LocalSourcePage({ params }) {
  const { id } = await params;
  return <LocalLecture sourceId={id} />;
}
