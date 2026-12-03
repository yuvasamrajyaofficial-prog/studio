import { cfFetch } from '@/lib/cloudflare/client';

export interface ModerationReport {
  id: string;
  targetType: 'post' | 'comment';
  targetId: string;
  postId?: string;
  content: string;
  authorName: string;
  reportedBy: string;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt?: any;
}

export async function getPendingReports(): Promise<ModerationReport[]> {
  try {
    const res = await cfFetch<{ reports: ModerationReport[] }>('/api/reports?status=pending', {
      requireAuth: true,
    });
    return res.reports || [];
  } catch (error) {
    console.error('Failed to fetch moderation reports:', error);
    return [];
  }
}

export async function dismissReport(reportId: string) {
  await cfFetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    body: { action: 'dismiss' },
    requireAuth: true,
  });
}

export async function resolveReportAndDelete(
  reportId: string,
  targetType: 'post' | 'comment',
  targetId: string,
  _postId?: string
) {
  await cfFetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    body: { action: 'resolve', targetType, targetId },
    requireAuth: true,
  });
}
