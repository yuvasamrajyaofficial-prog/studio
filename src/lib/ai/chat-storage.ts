import { cfFetch } from '@/lib/cloudflare/client';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  tokens?: number;
  model?: string;
  feedback?: 'up' | 'down';
}

export interface Chat {
  id: string;
  title: string;
  preview: string;
  provider: 'gemini' | 'openai' | 'claude';
  createdAt: Date;
  updatedAt: Date;
  messageCount: number;
  messages: Message[];
}

function normalizeChat(raw: any): Chat {
  const messages = (raw.messages || []).map((m: any) => ({
    ...m,
    timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
  }));
  return {
    id: raw.id,
    title: raw.title || 'New Conversation',
    preview: raw.preview || '',
    provider: (raw.provider || 'gemini') as Chat['provider'],
    createdAt: raw.createdAt ? new Date(raw.createdAt) : new Date(),
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt) : new Date(),
    messageCount: messages.length,
    messages,
  };
}

/**
 * Create a new chat in Cloudflare D1
 */
export async function createChat(_userId: string, provider: string): Promise<Chat> {
  const res = await cfFetch<{ chat: any }>('/api/chats', {
    method: 'POST',
    body: { provider, title: 'New Conversation' },
    requireAuth: true,
  });
  return normalizeChat(res.chat);
}

/**
 * Load all user chats from Cloudflare D1
 */
export async function loadUserChats(_userId: string): Promise<Chat[]> {
  try {
    const res = await cfFetch<{ chats: any[] }>('/api/chats', { requireAuth: true });
    return (res.chats || []).map(normalizeChat);
  } catch (error) {
    console.error('Failed to load chats from Cloudflare:', error);
    return [];
  }
}

/**
 * Get a specific chat from Cloudflare D1
 */
export async function getChat(_userId: string, chatId: string): Promise<Chat | null> {
  try {
    const res = await cfFetch<{ chat: any }>(`/api/chats/${encodeURIComponent(chatId)}`, {
      requireAuth: true,
    });
    return res.chat ? normalizeChat(res.chat) : null;
  } catch {
    return null;
  }
}

/**
 * Save a message to a chat in Cloudflare D1
 */
export async function saveMessage(
  _userId: string,
  chatId: string,
  message: Message
): Promise<void> {
  await cfFetch(`/api/chats/${encodeURIComponent(chatId)}/messages`, {
    method: 'POST',
    body: {
      id: message.id,
      role: message.role,
      content: message.content,
    },
    requireAuth: true,
  });
}

/**
 * Save user feedback (thumbs up/down) for a specific message
 */
export async function saveMessageFeedback(
  _userId: string,
  chatId: string,
  messageId: string,
  feedback: 'up' | 'down'
): Promise<void> {
  await cfFetch(
    `/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/feedback`,
    {
      method: 'POST',
      body: { feedback },
      requireAuth: true,
    }
  );
}

/**
 * Update chat title (auto-generate from first message)
 */
export async function updateChatTitle(
  _userId: string,
  chatId: string,
  title: string,
  preview: string
): Promise<void> {
  await cfFetch(`/api/chats/${encodeURIComponent(chatId)}`, {
    method: 'PATCH',
    body: { title, preview },
    requireAuth: true,
  });
}

/**
 * Delete a chat
 */
export async function deleteChat(_userId: string, chatId: string): Promise<void> {
  await cfFetch(`/api/chats/${encodeURIComponent(chatId)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

/**
 * Generate chat title from first message
 */
export function generateChatTitle(firstMessage: string): {
  title: string;
  preview: string;
} {
  const title = firstMessage.slice(0, 50) + (firstMessage.length > 50 ? '...' : '');
  const preview = firstMessage.slice(0, 100) + (firstMessage.length > 100 ? '...' : '');

  return { title, preview };
}
