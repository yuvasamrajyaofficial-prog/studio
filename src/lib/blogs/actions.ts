import { cfFetch } from '@/lib/cloudflare/client';
import { BlogPost } from '@/lib/admin/blog-actions';

export async function getBlogs(): Promise<BlogPost[]> {
  try {
    const res = await cfFetch<{ blogs: BlogPost[] }>('/api/blogs');
    return res.blogs || [];
  } catch (error) {
    console.error('Failed to fetch blogs from Cloudflare:', error);
    return [];
  }
}

export async function getBlogBySlug(slug: string): Promise<BlogPost | null> {
  try {
    const res = await cfFetch<{ blog: BlogPost }>(`/api/blogs/${encodeURIComponent(slug)}`);
    return res.blog || null;
  } catch {
    return null;
  }
}
