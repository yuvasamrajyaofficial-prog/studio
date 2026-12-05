import BlogEditorPage from '@/components/admin/editors/blog-editor-client';

export function generateStaticParams() {
  return [{ id: 'new' }];
}

export default function Page() {
  return <BlogEditorPage />;
}
