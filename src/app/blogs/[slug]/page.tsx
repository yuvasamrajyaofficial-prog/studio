import { BlogDetailClient } from '@/components/blogs/blog-detail-client';

export function generateStaticParams() {
  return [{ slug: 'featured' }];
}

export default async function BlogDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <BlogDetailClient slug={slug} />;
}
