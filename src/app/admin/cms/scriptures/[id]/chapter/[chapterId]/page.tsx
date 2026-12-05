import ChapterEditorPage from '@/components/admin/editors/chapter-editor-client';

export function generateStaticParams() {
  return [{ id: 'new', chapterId: '1' }];
}

export default function Page() {
  return <ChapterEditorPage />;
}
