import { cfFetch } from '@/lib/cloudflare/client';

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string; // Markdown or HTML
  coverImage: string;
  author: string;
  tags: string[];
  published: boolean;
  scriptureId?: string;
  orderIndex?: number;
  format?: 'markdown' | 'html' | 'text';
  createdAt: any;
  updatedAt: any;
}

export async function getAllBlogs(): Promise<BlogPost[]> {
  const res = await cfFetch<{ blogs: BlogPost[] }>('/api/blogs?all=1');
  return res.blogs || [];
}

export async function getBlogById(id: string): Promise<BlogPost | null> {
  try {
    const res = await cfFetch<{ blog: BlogPost }>(`/api/blogs/${encodeURIComponent(id)}`);
    return res.blog || null;
  } catch {
    return null;
  }
}

export async function createBlog(data: Partial<BlogPost>): Promise<string> {
  const res = await cfFetch<{ id: string }>('/api/blogs', {
    method: 'POST',
    body: data,
    requireAuth: true,
  });
  return res.id;
}

export async function updateBlog(id: string, data: Partial<BlogPost>) {
  await cfFetch(`/api/blogs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

export async function deleteBlog(id: string) {
  await cfFetch(`/api/blogs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}
