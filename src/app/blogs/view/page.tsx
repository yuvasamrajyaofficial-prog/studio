'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { BlogDetailClient } from '@/components/blogs/blog-detail-client';

function BlogViewContent() {
  const searchParams = useSearchParams();
  const slug = searchParams.get('slug') || '';
  return <BlogDetailClient slug={slug} />;
}

export default function BlogViewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <BlogViewContent />
    </Suspense>
  );
}
