import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/seo/json-ld';
import { BookReader } from '@/components/scripture/book-reader';
import { getScriptureBookData } from '@/lib/scriptures/actions';

export const dynamic = 'force-dynamic';

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ id: string; chapterId: string }>;
}) {
  const { id, chapterId } = await params;
  const book = await getScriptureBookData(id);

  if (!book) {
    return notFound();
  }

  return (
    <>
      <JsonLd
        type="Book"
        data={{
          title: book.scripture.title?.en || id,
          author: book.scripture.author || 'MALOLA Library',
          description: book.scripture.description?.en || '',
          datePublished: '300 BCE',
          inLanguage: book.scripture.languages || ['sa', 'en'],
        }}
      />
      <BookReader
        scripture={book.scripture}
        chapters={book.chapters}
        verses={book.verses}
        mediaItems={book.media}
        initialChapterId={chapterId}
      />
    </>
  );
}
