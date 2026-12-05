import { ScriptureBookLoader } from '@/components/scripture/scripture-book-loader';

export function generateStaticParams() {
  return [{ id: 'bhagavad-gita', chapterId: '1' }];
}

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ id: string; chapterId: string }>;
}) {
  const { id, chapterId } = await params;
  return <ScriptureBookLoader id={id} initialChapterId={chapterId} />;
}
