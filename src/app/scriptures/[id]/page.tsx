import { ScriptureBookLoader } from '@/components/scripture/scripture-book-loader';

export function generateStaticParams() {
  return [{ id: 'bhagavad-gita' }];
}

export default async function ScriptureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ScriptureBookLoader id={id} />;
}
