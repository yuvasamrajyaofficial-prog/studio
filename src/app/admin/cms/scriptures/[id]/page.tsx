import ScriptureEditorPage from '@/components/admin/editors/scripture-editor-client';

export function generateStaticParams() {
  return [{ id: 'new' }];
}

export default function Page() {
  return <ScriptureEditorPage />;
}
