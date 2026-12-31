'use client';

import React, { useEffect, useState } from 'react';
import { Header } from '@/components/layout/header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScriptureTree } from '@/components/scripture-tree';
import { ScriptureHierarchy } from '@/components/scripture-hierarchy';
import { getScriptures } from '@/lib/scriptures/actions';
import type { Scripture } from '@/types/scripture';
import { motion, AnimatePresence } from 'framer-motion';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isBookReaderPath } from '@/lib/navigation/routes';

export default function ScriptureLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeTab, setActiveTab] = useState('library');
  const [availableBooks, setAvailableBooks] = useState<Scripture[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(true);
  const pathname = usePathname();

  const isMainPage = pathname === '/scriptures';
  const isReadingMode = isBookReaderPath(pathname);

  useEffect(() => {
    let active = true;
    async function loadAvailable() {
      try {
        const books = await getScriptures({ availableOnly: true });
        if (active) setAvailableBooks(books);
      } finally {
        if (active) setLoadingBooks(false);
      }
    }
    loadAvailable();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className={cn('min-h-screen flex flex-col bg-background', isMainPage && 'overflow-hidden')}>
      <Header />

      <main
        className={cn(
          'flex-1 flex relative',
          isReadingMode ? 'min-h-screen pt-0 pb-0' : 'pt-header pb-16 md:pb-0',
          isMainPage ? 'md:h-screen overflow-hidden' : 'min-h-screen'
        )}
      >
        {/* Sidebar shown only on main /scriptures bookshelf (hidden inside an open Book) */}
        {isMainPage && (
          <motion.aside
            initial={{ x: -320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:flex w-80 p-6 flex-col gap-6 bg-card/30 backdrop-blur-sm border-r border-border/50 shrink-0 z-20"
          >
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
              <TabsList className="grid w-full grid-cols-2 bg-muted/50 p-1 rounded-xl">
                <TabsTrigger
                  value="library"
                  className="rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  Available Books ({availableBooks.length})
                </TabsTrigger>
                <TabsTrigger
                  value="hierarchy"
                  className="rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  Hierarchy
                </TabsTrigger>
              </TabsList>

              <div className="flex-1 overflow-hidden mt-4 border border-border/50 rounded-2xl bg-muted/20 relative">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 overflow-y-auto p-2 scrollbar-hide"
                  >
                    {activeTab === 'library' ? (
                      <ScriptureTree scriptures={availableBooks} isLoading={loadingBooks} />
                    ) : (
                      <ScriptureHierarchy />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </Tabs>
          </motion.aside>
        )}

        {/* Main Content */}
        <div className={cn('flex-1 relative bg-background', isMainPage ? 'overflow-y-auto' : 'overflow-visible')}>
          {!isReadingMode && (
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 pointer-events-none" />
          )}
          <div className="min-h-full w-full relative">{children}</div>
        </div>
      </main>
    </div>
  );
}
