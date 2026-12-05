'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ScriptureBookLoader } from '@/components/scripture/scripture-book-loader';

function ScriptureViewContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') || '';
  const chapterId = searchParams.get('chapterId') || undefined;
  return <ScriptureBookLoader id={id} initialChapterId={chapterId} />;
}

export default function ScriptureViewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <ScriptureViewContent />
    </Suspense>
  );
}
