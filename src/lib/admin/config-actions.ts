import { cfFetch } from '@/lib/cloudflare/client';

export interface SystemConfig {
  maintenanceMode: boolean;
  registrationOpen: boolean;
  aiEnabled: boolean;
  sessionTimeoutMinutes: number;
  updatedAt?: any;
}

const DEFAULT_CONFIG: SystemConfig = {
  maintenanceMode: false,
  registrationOpen: true,
  aiEnabled: true,
  sessionTimeoutMinutes: 60,
};

export async function getSystemConfig(): Promise<SystemConfig> {
  try {
    const res = await cfFetch<{ config: SystemConfig }>('/api/system-config');
    return res.config || DEFAULT_CONFIG;
  } catch (error) {
    console.error('Failed to get system config from Cloudflare:', error);
    return DEFAULT_CONFIG;
  }
}

export async function updateSystemConfig(data: Partial<SystemConfig>) {
  await cfFetch('/api/system-config', {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}
