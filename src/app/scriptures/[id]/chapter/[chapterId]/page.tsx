import { BackButton } from "@/components/ui/back-button";
import { ScriptureReader } from "@/components/scripture/scripture-reader";
import { Button } from "@/components/ui/button";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentsSection } from "@/components/community/comments-section";
import { ShareButton } from "@/components/social/share-button";
import { JsonLd } from "@/components/seo/json-ld";

import { cfFetch } from "@/lib/cloudflare/client";
import { MOCK_CHAPTER } from "@/lib/mock-data";

export default async function ChapterPage({ params }: { params: Promise<{ id: string; chapterId: string }> }) {
  const { id, chapterId } = await params;

  let chapter: any = null;
  let nextChapterId: string | undefined;
  let prevChapterId: string | undefined;

  try {
    const [chRes, allChRes] = await Promise.all([
      cfFetch<{ chapter: any; verses: any[] }>(
        `/api/scriptures/${encodeURIComponent(id)}/chapters/${encodeURIComponent(chapterId)}`
      ),
      cfFetch<{ chapters: any[] }>(`/api/scriptures/${encodeURIComponent(id)}/chapters`).catch(() => ({
        chapters: [],
      })),
    ]);

    if (chRes.chapter) {
      const allCh = allChRes.chapters || [];
      const idx = allCh.findIndex((c: any) => c.id === chRes.chapter.id || c.slug === chapterId);
      if (idx > 0) prevChapterId = allCh[idx - 1].slug || allCh[idx - 1].id;
      if (idx >= 0 && idx < allCh.length - 1) nextChapterId = allCh[idx + 1].slug || allCh[idx + 1].id;

      chapter = {
        ...chRes.chapter,
        title: chRes.chapter.title?.en || `Chapter ${chRes.chapter.number}`,
        description: chRes.chapter.summary?.en || "",
        verses: (chRes.verses || []).map((v: any) => ({
          id: v.id,
          number: v.number,
          originalText: v.text?.original || v.content?.sa || "",
          translations: [
            { language: "English", text: v.translations?.en || v.content?.en || "" },
            ...(v.translations?.hi ? [{ language: "Hindi", text: v.translations.hi }] : []),
            ...(v.translations?.kn ? [{ language: "Kannada", text: v.translations.kn }] : []),
          ],
          audioUrl: v.audioUrl,
          meaning: v.meaning,
        })),
      };
    }
  } catch {
    if (chapterId === "chapter-1") {
      chapter = MOCK_CHAPTER;
    }
  }

  if (!chapter) {
    return notFound();
  }

  return (
    <>
      <JsonLd
        type="Article"
        data={{
          headline: `${chapter.title} - Scripture Chapter`,
          description: chapter.description || `Read ${chapter.title} from ancient scriptures`,
          datePublished: new Date().toISOString(),
          inLanguage: ["sa", "en"],
        }}
      />
      
      <div className="p-6 md:p-8 lg:p-12 max-w-5xl mx-auto">
        <div className="mb-8 flex items-center justify-between">
          <BackButton label="Back to Book" href={`/scriptures/${id}`} />
          <ShareButton
            title={chapter.title}
            text={`Read ${chapter.title} on MALOLA`}
            hashtags={["Spirituality", "AncientWisdom"]}
          />
        </div>

      <ScriptureReader 
        chapter={chapter} 
        scriptureId={id}
        nextChapterId={nextChapterId}
        prevChapterId={prevChapterId}
      />
      
      <div className="mt-12">
        <CommentsSection contentId={chapterId} contentType="scripture" />
      </div>
    </div>
    </>
  );
}
