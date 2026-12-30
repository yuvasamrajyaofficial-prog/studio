'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookReader } from '@/components/scripture/book-reader';
import { getScriptureBookData, type ScriptureBookPayload } from '@/lib/scriptures/actions';

interface ScriptureBookLoaderProps {
  id: string;
  initialChapterId?: string;
}

export function ScriptureBookLoader({ id, initialChapterId }: ScriptureBookLoaderProps) {
  const [book, setBook] = useState<ScriptureBookPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);

  useEffect(() => {
    if (!id) {
      setNotFoundState(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFoundState(false);

    getScriptureBookData(id)
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setNotFoundState(true);
        } else {
          setBook(data);
        }
      })
      .catch(() => {
        if (!cancelled) setNotFoundState(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Opening sacred book...</p>
      </div>
    );
  }

  if (notFoundState || !book) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center gap-4">
        <BookOpen className="w-12 h-12 text-muted-foreground/50" />
        <h1 className="text-2xl font-serif font-bold">Scripture Book Not Found</h1>
        <p className="text-sm text-muted-foreground max-w-md">
          This volume is unavailable or requires an active connection to load from the MALOLA library.
        </p>
        <Button asChild>
          <Link href="/scriptures">Return to Library</Link>
        </Button>
      </div>
    );
  }

  return (
    <BookReader
      scripture={book.scripture}
      chapters={book.chapters}
      verses={book.verses}
      mediaItems={book.media}
      films={book.films || []}
      initialChapterId={initialChapterId}
    />
  );
}
