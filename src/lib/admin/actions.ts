import { cfFetch } from "@/lib/cloudflare/client";
import type { Scripture, Chapter, Verse } from "@/types/schema";

// --- Scripture Actions ---

export async function createScripture(data: Partial<Scripture>) {
  try {
    const res = await cfFetch<{ success: boolean; id: string }>("/api/scriptures", {
      method: "POST",
      body: data,
      requireAuth: true,
    });
    return { success: true, id: res.id };
  } catch (error) {
    console.error("Error creating scripture:", error);
    throw new Error("Failed to create scripture");
  }
}

export async function updateScripture(id: string, data: Partial<Scripture>) {
  try {
    await cfFetch(`/api/scriptures/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: data,
      requireAuth: true,
    });
    return { success: true };
  } catch (error) {
    console.error("Error updating scripture:", error);
    throw new Error("Failed to update scripture");
  }
}

export async function deleteScripture(id: string) {
  try {
    await cfFetch(`/api/scriptures/${encodeURIComponent(id)}`, {
      method: "DELETE",
      requireAuth: true,
    });
    return { success: true };
  } catch (error) {
    console.error("Error deleting scripture:", error);
    throw new Error("Failed to delete scripture");
  }
}

export async function getScriptures() {
  try {
    const res = await cfFetch<{ scriptures: Scripture[] }>("/api/scriptures");
    return res.scriptures || [];
  } catch (error) {
    console.error("Error fetching scriptures:", error);
    return [];
  }
}

// --- Chapter Actions ---

export async function createChapter(data: Partial<Chapter>) {
  try {
    if (!data.scriptureId) throw new Error("Missing scriptureId");
    const res = await cfFetch<{ success: boolean; id: string }>(
      `/api/scriptures/${encodeURIComponent(data.scriptureId)}/chapters`,
      {
        method: "POST",
        body: data,
        requireAuth: true,
      }
    );
    return { success: true, id: res.id };
  } catch (error) {
    console.error("Error creating chapter:", error);
    throw new Error("Failed to create chapter");
  }
}

export async function deleteChapter(id: string, scriptureId?: string) {
  try {
    const targetScriptureId = scriptureId || id.split("-")[0];
    await cfFetch(
      `/api/scriptures/${encodeURIComponent(targetScriptureId)}/chapters/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        requireAuth: true,
      }
    );
    return { success: true };
  } catch (error) {
    console.error("Error deleting chapter:", error);
    throw new Error("Failed to delete chapter");
  }
}

export async function getChapters(scriptureId: string) {
  try {
    const res = await cfFetch<{ chapters: Chapter[] }>(
      `/api/scriptures/${encodeURIComponent(scriptureId)}/chapters`
    );
    return res.chapters || [];
  } catch (error) {
    console.error("Error fetching chapters:", error);
    return [];
  }
}

// --- Verse Actions ---

export async function createVerse(data: Partial<Verse>) {
  try {
    if (!data.chapterId) throw new Error("Missing chapterId");
    const res = await cfFetch<{ success: boolean; id: string }>(
      `/api/chapters/${encodeURIComponent(data.chapterId)}/verses`,
      {
        method: "POST",
        body: data,
        requireAuth: true,
      }
    );
    return { success: true, id: res.id };
  } catch (error) {
    console.error("Error creating verse:", error);
    throw new Error("Failed to create verse");
  }
}

export async function deleteVerse(id: string) {
  try {
    await cfFetch(`/api/verses/${encodeURIComponent(id)}`, {
      method: "DELETE",
      requireAuth: true,
    });
    return { success: true };
  } catch (error) {
    console.error("Error deleting verse:", error);
    throw new Error("Failed to delete verse");
  }
}

export async function getVerses(chapterId: string) {
  try {
    const res = await cfFetch<{ verses: Verse[] }>(
      `/api/chapters/${encodeURIComponent(chapterId)}/verses`
    );
    return res.verses || [];
  } catch (error) {
    console.error("Error fetching verses:", error);
    return [];
  }
}
