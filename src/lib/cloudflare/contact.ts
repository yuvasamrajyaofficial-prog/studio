import { cfFetch } from '@/lib/cloudflare/client';

export async function submitContactMessage(input: {
  firstName: string;
  lastName?: string;
  email: string;
  subject?: string;
  message: string;
}): Promise<{ success: boolean; id: string }> {
  return cfFetch<{ success: boolean; id: string }>('/api/contact', {
    method: 'POST',
    body: input,
  });
}

export async function subscribeNewsletter(email: string): Promise<{ success: boolean; email: string }> {
  return cfFetch<{ success: boolean; email: string }>('/api/newsletter', {
    method: 'POST',
    body: { email },
  });
}
