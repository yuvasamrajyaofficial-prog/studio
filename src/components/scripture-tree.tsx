"use client";

import { Button } from "@/components/ui/button";
import type { Scripture } from "@/types/scripture";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getScriptureHref } from "@/lib/navigation/routes";
import { FileText, BookOpen } from "lucide-react";

interface ScriptureTreeProps {
  scriptures: Scripture[];
  isLoading?: boolean;
}

export function ScriptureTree({ scriptures, isLoading }: ScriptureTreeProps) {
  const pathname = usePathname();
  const pathSegments = pathname.split("/");
  const selectedScriptureId = pathSegments.length > 2 ? pathSegments[2] : null;

  if (isLoading) {
    return (
      <div className="space-y-2.5 p-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-9 rounded-lg bg-muted/50" />
        ))}
      </div>
    );
  }

  const scripturesByCategory = scriptures.reduce((acc, scripture) => {
    const category = ((scripture as any).category || scripture.tradition || "Books").trim();
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(scripture);
    return acc;
  }, {} as Record<string, Scripture[]>);

  const availableCategories = Object.keys(scripturesByCategory);

  if (!scriptures.length) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6 text-foreground/60">
        <BookOpen className="w-8 h-8 mb-2 opacity-50" />
        <p className="text-sm">No books added yet.</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 p-1">
      {availableCategories.map((category) => {
        const categoryScriptures = scripturesByCategory[category];
        if (!categoryScriptures?.length) return null;

        return (
          <div key={category} className="space-y-2">
            <h3 className="px-2 text-xs font-headline font-bold text-primary uppercase tracking-wider opacity-80">
              {category}
            </h3>
            <div className="flex flex-col gap-1 pl-2 border-l-2 border-primary/10 ml-2">
              {categoryScriptures.map((scripture) => {
                const titleText =
                  typeof scripture.title === "string"
                    ? scripture.title
                    : scripture.title?.en || scripture.id;
                const isPdf = (scripture.pdfCount || 0) > 0;

                return (
                  <Button
                    key={scripture.id}
                    variant="ghost"
                    asChild
                    className={cn(
                      "justify-between text-left font-body font-normal h-auto py-2 px-3 rounded-lg transition-all",
                      selectedScriptureId === scripture.id
                        ? "bg-primary/10 text-primary font-medium translate-x-1"
                        : "text-muted-foreground hover:bg-primary/5 hover:text-primary hover:translate-x-1"
                    )}
                  >
                    <Link href={getScriptureHref(scripture.id)}>
                      <span className="truncate pr-2">{titleText}</span>
                      {isPdf ? (
                        <FileText className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-60" />
                      )}
                    </Link>
                  </Button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
