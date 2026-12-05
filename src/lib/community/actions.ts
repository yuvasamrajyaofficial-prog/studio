import { cfFetch } from "@/lib/cloudflare/client";
import { Post, Comment } from "@/types/community";

// --- Posts ---

export async function createPost(
  _userId: string,
  userData: { name: string; photo?: string },
  content: string,
  tags: string[]
) {
  try {
    const res = await cfFetch<{ success: boolean; id: string }>("/api/posts", {
      method: "POST",
      body: {
        authorName: userData.name,
        authorPhoto: userData.photo,
        content,
        tags,
      },
      requireAuth: true,
    });
    return { success: true, id: res.id };
  } catch (error) {
    console.error("Error creating post:", error);
    throw new Error("Failed to create post");
  }
}

export async function getPosts(max: number = 20, tag?: string): Promise<Post[]> {
  try {
    const params = new URLSearchParams({ limit: String(max) });
    if (tag && tag !== "All") {
      params.set("tag", tag);
    }
    const res = await cfFetch<{ posts: Post[] }>(`/api/posts?${params.toString()}`);
    return res.posts || [];
  } catch (error) {
    console.error("Error fetching posts:", error);
    return [];
  }
}

// --- Likes (Full Toggle Logic) ---

export async function likePost(postId: string, _userId: string) {
  try {
    const res = await cfFetch<{ success: boolean; liked: boolean }>(
      `/api/posts/${encodeURIComponent(postId)}/like`,
      { method: "POST", requireAuth: true }
    );
    return { success: true, liked: res.liked };
  } catch (error) {
    console.error("Error toggling like on post:", error);
    throw new Error("Failed to toggle like on post");
  }
}

export async function hasUserLiked(postId: string, userId: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const res = await cfFetch<{ liked: boolean }>(
      `/api/posts/${encodeURIComponent(postId)}/like`,
      { requireAuth: true }
    );
    return Boolean(res.liked);
  } catch (error) {
    console.error("Error checking like status:", error);
    return false;
  }
}

// --- Moderation Reporting ---

export async function reportPost(
  postId: string,
  _userId: string,
  reason: string,
  content: string,
  authorName: string
) {
  try {
    await cfFetch("/api/reports", {
      method: "POST",
      body: {
        targetType: "post",
        targetId: postId,
        postId,
        content: content.substring(0, 150),
        authorName,
        reason,
      },
      requireAuth: true,
    });
    return { success: true };
  } catch (error) {
    console.error("Error reporting post:", error);
    throw new Error("Failed to submit report");
  }
}

// --- Comments ---

export async function createComment(
  postId: string,
  _userId: string,
  userData: { name: string; photo?: string },
  content: string
) {
  try {
    await cfFetch("/api/comments", {
      method: "POST",
      body: {
        contentId: postId,
        contentType: "post",
        authorName: userData.name,
        authorPhoto: userData.photo,
        content,
      },
      requireAuth: true,
    });
    return { success: true };
  } catch (error) {
    console.error("Error creating comment:", error);
    throw new Error("Failed to create comment");
  }
}

export async function getComments(postId: string): Promise<Comment[]> {
  try {
    const res = await cfFetch<{ comments: Comment[] }>(
      `/api/comments?contentId=${encodeURIComponent(postId)}&contentType=post`
    );
    return res.comments || [];
  } catch (error) {
    console.error("Error fetching comments:", error);
    return [];
  }
}

export async function updatePost(postId: string, data: { content?: string; tags?: string[] }) {
  await cfFetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: "PATCH",
    body: data,
    requireAuth: true,
  });
}

export async function deletePost(postId: string) {
  await cfFetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: "DELETE",
    requireAuth: true,
  });
}

export async function deleteComment(commentId: string) {
  await cfFetch(`/api/comments/${encodeURIComponent(commentId)}`, {
    method: "DELETE",
    requireAuth: true,
  });
}
