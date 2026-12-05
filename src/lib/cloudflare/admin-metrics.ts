import { cfFetch } from '@/lib/cloudflare/client';
import type { SystemConfig } from '@/lib/admin/config-actions';

export interface AdminOverviewData {
  counts: {
    users: number;
    scriptures: number;
    chapters: number;
    verses: number;
    blogs: number;
    media: number;
    pdfBooks: number;
    posts: number;
    pendingReports: number;
    unreadContacts: number;
    newsletterSubscribers: number;
    wisdomEntries: number;
    aiChats: number;
    storageBytes: number;
  };
  activity: Array<{
    id: string;
    type: 'user' | 'post' | 'media';
    title: string;
    description: string;
    timestamp: string;
  }>;
  health: {
    api: string;
    database: string;
    storage: string;
    aiStatus: string;
    maintenanceMode: boolean;
  };
}

export interface AiMetricsData {
  totalRequests: number;
  totalTokens: number;
  avgLatencyMs: number;
  errorCount: number;
  totalChats: number;
  totalMessages: number;
  byProvider: Array<{
    provider: string;
    model: string;
    requests: number;
    tokens: number;
  }>;
  recentLogs: Array<{
    id: string;
    userId: string;
    provider: string;
    model: string;
    action: string;
    estimatedTokens: number;
    latencyMs: number;
    status: string;
    errorMessage: string;
    createdAt: string;
  }>;
  systemConfig: SystemConfig;
}

export interface ContactMessageItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read' | 'replied' | 'archived';
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStatsData {
  publishedBooks: number;
  pdfBooks: number;
  chapters: number;
  verses: number;
  publishedBlogs: number;
  communityPosts: number;
  seekers: number;
}

export async function getPublicStats(): Promise<PublicStatsData> {
  try {
    return await cfFetch<PublicStatsData>('/api/stats/public');
  } catch {
    return {
      publishedBooks: 0,
      pdfBooks: 0,
      chapters: 0,
      verses: 0,
      publishedBlogs: 0,
      communityPosts: 0,
      seekers: 0,
    };
  }
}

export async function getAdminOverview(): Promise<AdminOverviewData> {
  return cfFetch<AdminOverviewData>('/api/admin/overview', { requireAuth: true });
}

export async function getAiMetrics(): Promise<AiMetricsData> {
  return cfFetch<AiMetricsData>('/api/admin/ai-metrics', { requireAuth: true });
}

export async function logAiUsage(input: {
  provider: string;
  model: string;
  action: string;
  inputChars?: number;
  outputChars?: number;
  estimatedTokens?: number;
  latencyMs?: number;
  status?: 'success' | 'error';
  errorMessage?: string;
}): Promise<void> {
  try {
    await cfFetch('/api/ai-logs', {
      method: 'POST',
      body: input,
      requireAuth: true,
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function getContactMessages(): Promise<ContactMessageItem[]> {
  const res = await cfFetch<{ messages: ContactMessageItem[] }>('/api/admin/contacts', {
    requireAuth: true,
  });
  return res.messages || [];
}

export async function updateContactMessage(
  id: string,
  data: { status?: ContactMessageItem['status']; adminNote?: string }
): Promise<void> {
  await cfFetch(`/api/admin/contacts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

export async function deleteContactMessage(id: string): Promise<void> {
  await cfFetch(`/api/admin/contacts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}
