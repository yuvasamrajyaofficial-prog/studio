'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/auth-context';
import { ChatSidebar } from './components/chat-sidebar';
import { ChatMessages } from './components/chat-messages';
import { ChatInput } from './components/chat-input';
import { Menu, Key, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  loadUserChats,
  createChat,
  saveMessage,
  saveMessageFeedback,
  updateChatTitle,
  deleteChat as deleteCloudChat,
  getChat,
} from '@/lib/ai/chat-storage';
import { getAISettings } from '@/lib/ai/settings-storage';
import { getSystemConfig } from '@/lib/admin/config-actions';
import { incrementUserStat } from '@/lib/firebase/firestore';
import { generateAIResponse, AIMessage } from '@/lib/ai/client';
import { useToast } from '@/hooks/use-toast';
import { buildSpiritualContext } from '@/lib/ai/spiritual-context';

interface Chat {
  id: string;
  title: string;
  preview: string;
  updatedAt: Date;
  messages: any[];
}

export default function AIGuidePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [input, setInput] = useState('');
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [aiPaused, setAiPaused] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login');
      return;
    }

    let cancelled = false;
    const initWorkspace = async () => {
      setInitializing(true);
      try {
        const [loadedChats, aiSettings, sysConfig] = await Promise.all([
          loadUserChats(user.uid),
          getAISettings(user.uid),
          getSystemConfig(),
        ]);

        if (cancelled) return;
        setHasApiKey(Boolean(aiSettings?.apiKey));
        setAiPaused(sysConfig.aiEnabled === false);

        if (loadedChats.length > 0) {
          setChats(loadedChats);
          const first = loadedChats[0];
          setActiveChat(first.id);
          const full = await getChat(user.uid, first.id);
          if (!cancelled && full) {
            setMessages(full.messages || []);
          }
        } else {
          const fresh = await createChat(user.uid, aiSettings?.provider || 'gemini');
          if (!cancelled) {
            setChats([fresh]);
            setActiveChat(fresh.id);
            setMessages([]);
          }
        }
      } catch (error) {
        console.error('Failed to initialize AI Guide:', error);
      } finally {
        if (!cancelled) setInitializing(false);
      }
    };

    initWorkspace();
    return () => {
      cancelled = true;
    };
  }, [user, authLoading, router]);

  const handleNewChat = async () => {
    if (!user || isLoading) return;
    try {
      const aiSettings = await getAISettings(user.uid);
      const newChat = await createChat(user.uid, aiSettings?.provider || 'gemini');
      setChats((prev) => [newChat, ...prev]);
      setActiveChat(newChat.id);
      setMessages([]);
      setIsSidebarOpen(false);
    } catch (error) {
      console.error('Failed to create chat:', error);
      toast({
        title: 'Error',
        description: 'Failed to create new chat',
        variant: 'destructive',
      });
    }
  };

  const handleSelectChat = async (chatId: string) => {
    if (!user || isLoading) return;
    try {
      setActiveChat(chatId);
      const chatFromList = chats.find((c) => c.id === chatId);
      setMessages(chatFromList?.messages || []);
      const fullChat = await getChat(user.uid, chatId);
      if (fullChat) {
        setMessages(fullChat.messages || []);
      }
      setIsSidebarOpen(false);
    } catch (error) {
      console.error('Failed to load chat details:', error);
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    if (!user || isLoading) return;
    try {
      await deleteCloudChat(user.uid, chatId);
      const remaining = chats.filter((c) => c.id !== chatId);
      setChats(remaining);
      if (activeChat === chatId) {
        if (remaining.length > 0) {
          setActiveChat(remaining[0].id);
          const full = await getChat(user.uid, remaining[0].id);
          setMessages(full?.messages || []);
        } else {
          const fresh = await createChat(user.uid, 'gemini');
          setChats([fresh]);
          setActiveChat(fresh.id);
          setMessages([]);
        }
      }
    } catch (error) {
      console.error('Failed to delete chat:', error);
    }
  };

  const handleSendMessage = async (content: string) => {
    if (!user || !activeChat || !content.trim() || isLoading) return;

    const priorCount = messages.length;
    const userMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: content.trim(),
      timestamp: new Date(),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setIsLoading(true);
    setInput('');

    const assistantMessageId = `msg_${Date.now() + 1}`;
    let fullResponse = '';

    try {
      await saveMessage(user.uid, activeChat, userMessage as any);
      if (priorCount === 0) {
        void incrementUserStat(user.uid, 'aiChatSessions', 1);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMessageId,
          role: 'assistant',
          content: '',
          timestamp: new Date(),
          isStreaming: true,
        },
      ]);

      const systemPrompt = await buildSpiritualContext(user.uid);
      const aiMessages: AIMessage[] = [
        { role: 'system', content: systemPrompt },
        ...newMessages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
      ];

      await generateAIResponse(user.uid, aiMessages, {
        onToken: (token) => {
          fullResponse += token;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMessageId ? { ...m, content: fullResponse } : m))
          );
        },
        onComplete: async () => {
          setIsLoading(false);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMessageId ? { ...m, isStreaming: false } : m))
          );

          if (fullResponse.trim()) {
            await saveMessage(user.uid, activeChat, {
              id: assistantMessageId,
              role: 'assistant',
              content: fullResponse,
              timestamp: new Date(),
            });
          }

          if (priorCount === 0) {
            const title = content.trim().slice(0, 50) + (content.trim().length > 50 ? '...' : '');
            const preview = content.trim().slice(0, 100) + (content.trim().length > 100 ? '...' : '');
            await updateChatTitle(user.uid, activeChat, title, preview);
            const updatedChats = await loadUserChats(user.uid);
            setChats(updatedChats);
          }
        },
        onError: (error) => {
          setIsLoading(false);
          setMessages((prev) =>
            prev.filter((m) => !(m.id === assistantMessageId && !fullResponse))
          );
          toast({
            title: 'AI Guide Error',
            description: error,
            variant: 'destructive',
          });
        },
      });
    } catch (error) {
      console.error('Failed to send message:', error);
      setIsLoading(false);
      setMessages((prev) => prev.filter((m) => !(m.id === assistantMessageId && !fullResponse)));
      toast({
        title: 'Error',
        description: 'Failed to send message',
        variant: 'destructive',
      });
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    toast({
      title: 'Copied',
      description: 'Message copied to clipboard',
    });
  };

  const handleRegenerate = async (messageId: string) => {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index === -1 || isLoading) return;
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUserMessage) {
      handleSendMessage(lastUserMessage.content);
    }
  };

  const handleFeedback = async (messageId: string, type: 'up' | 'down') => {
    if (!user || !activeChat) return;
    try {
      await saveMessageFeedback(user.uid, activeChat, messageId, type);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback: type } : m)));
      toast({
        title: 'Feedback Saved',
        description: 'Your feedback has been recorded.',
      });
    } catch (error) {
      console.error('Failed to save feedback:', error);
      toast({
        title: 'Error',
        description: 'Failed to record feedback.',
        variant: 'destructive',
      });
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex bg-background overflow-hidden pt-[var(--safe-area-inset-top,env(safe-area-inset-top,0px))] pb-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px))]">
      <ChatSidebar
        isOpen={isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        chats={chats}
        activeChat={activeChat}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onDeleteChat={handleDeleteChat}
      />

      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0">
        <div className="lg:hidden flex items-center gap-3 p-3 sm:p-4 border-b border-border bg-card shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsSidebarOpen(true)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Open chat history"
          >
            <Menu className="w-5 h-5" />
          </Button>
          <h1 className="text-base sm:text-lg font-bold text-foreground truncate">AI Study Guide</h1>
        </div>

        {aiPaused && (
          <div className="mx-3 sm:mx-4 mt-3 px-4 py-2.5 rounded-xl bg-destructive/15 border border-destructive/30 text-sm flex items-center gap-2 text-destructive shrink-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>AI Study Guide is currently paused by an administrator.</span>
          </div>
        )}

        {!initializing && hasApiKey === false && !aiPaused && (
          <div className="mx-3 sm:mx-4 mt-3 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <span className="flex items-center gap-2 text-amber-900 dark:text-amber-200 text-xs sm:text-sm min-w-0">
              <Key className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              Add your Gemini, OpenAI, or Claude API key to begin chatting.
            </span>
            <Button asChild size="sm" variant="outline" className="shrink-0">
              <Link href="/settings/ai">Configure Key</Link>
            </Button>
          </div>
        )}

        <div className="flex-1 overflow-hidden flex flex-col">
          {initializing ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <ChatMessages
              messages={messages}
              isLoading={isLoading}
              onCopy={handleCopy}
              onRegenerate={handleRegenerate}
              onFeedback={handleFeedback}
            />
          )}
        </div>

        <ChatInput
          value={input}
          onChange={setInput}
          onSend={(content) => {
            if (content) {
              handleSendMessage(content);
            } else if (input.trim()) {
              handleSendMessage(input);
            }
          }}
          isLoading={isLoading}
          disabled={!activeChat || aiPaused}
        />
      </div>
    </div>
  );
}
