import { cfFetch } from '@/lib/cloudflare/client';
import { UserProfile } from '@/types/user';

export async function getAllUsers(): Promise<UserProfile[]> {
  try {
    const res = await cfFetch<{ users: UserProfile[] }>('/api/admin/users', {
      requireAuth: true,
    });
    return (res.users || []).map((u) => ({
      ...u,
      createdAt:
        typeof u.createdAt === 'string'
          ? u.createdAt.split(' ')[0].split('T')[0]
          : 'Recent',
    }));
  } catch (error) {
    console.error('Failed to fetch users from Cloudflare:', error);
    return [];
  }
}

export async function updateUserRole(uid: string, role: 'user' | 'moderator' | 'admin') {
  await cfFetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: { role },
    requireAuth: true,
  });
}

export async function updateUserStatus(uid: string, status: 'active' | 'suspended') {
  await cfFetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: { status },
    requireAuth: true,
  });
}
