'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAIState } from './ai-actions';
import { Bot, Send, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { getScriptureSummaryAction } from '@/lib/ai/ai-actions';
import { Form, FormControl, FormField, FormItem, FormMessage } from '../ui/form';
import { useAuth } from '@/contexts/auth-context';

const chatSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty.'),
});

type ChatInput = z.infer<typeof chatSchema>;

type Message = {
  role: 'user' | 'bot';
  text: string;
};

export function AIModal() {
  const { user } = useAuth();
  const { open, setOpen } = useAIState();
  const [messages, setMessages] = React.useState<Message[]>([
        {
      role: 'bot',
      text: 'Namaste! I am Lola, your guide to cosmic knowledge. Ask me anything about scriptures, philosophy, or spiritual wisdom.',
    },
  ]);

  const form = useForm<ChatInput>({
    resolver: zodResolver(chatSchema),
    defaultValues: {
      message: '',
    },
  });

  const { isSubmitting } = form.formState;

  const onSubmit = async (data: ChatInput) => {
    const userMessage: Message = { role: 'user', text: data.message };
    setMessages((prev) => [...prev, userMessage]);
    form.reset();

    const result = await getScriptureSummaryAction({
      scriptureContent: data.message,
      era: "Kali", 
      category: "General Inquiry",
      userContext: user ? {
        name: user.displayName || undefined,
        // We would ideally fetch the full profile here or have it in context, 
        // but for now we'll just pass what we have from AuthUser
      } : undefined,
      pageContext: {
        path: window.location.pathname,
        title: document.title
      }
    });

    let botResponse = "I'm sorry, I couldn't process your request. Please try again.";
    if (result.summary) {
      botResponse = `${result.summary}\n\nBias Context: ${result.biasContext}`;
    } else if (result.error) {
      botResponse = result.error;
    }

    const botMessage: Message = {
      role: 'bot',
      text: botResponse,
    };
    setMessages((prev) => [...prev, botMessage]);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[95vw] max-w-2xl h-[85vh] p-0 flex flex-col ai-modal-overlay">
        <DialogHeader className="p-4 ai-modal-header-bg text-white rounded-t-lg">
          <DialogTitle className="flex items-center gap-2 text-xl font-headline">
            🌺 Lola AI - Ask Anything
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1 p-4">
          <div className="flex flex-col gap-4">
            {messages.map((msg, index) => (
              <div
                key={index}
                className={cn('flex items-start gap-3', {
                  'justify-end': msg.role === 'user',
                })}
              >
                {msg.role === 'bot' && (
                  <Avatar>
                    <AvatarFallback>🌺</AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={cn(
                    'p-3 rounded-lg max-w-[80%] break-words whitespace-pre-wrap',
                    msg.role === 'user' ? 'ai-message-user' : 'ai-message-bot'
                  )}
                >
                  <p>{msg.text}</p>
                </div>
                {msg.role === 'user' && (
                  <Avatar>
                    <AvatarFallback>
                      <User />
                    </AvatarFallback>
                  </Avatar>
                )}
              </div>
            ))}
             {isSubmitting && (
                <div className="flex items-start gap-3">
                    <Avatar>
                        <AvatarFallback>🌺</AvatarFallback>
                    </Avatar>
                    <div className="p-3 rounded-lg max-w-[80%] break-words ai-message-bot">
                        <p>Lola is thinking...</p>
                    </div>
                </div>
            )}
          </div>
        </ScrollArea>

        <div className="p-4 border-t">
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex items-center gap-2">
                    <FormField
                    control={form.control}
                    name="message"
                    render={({ field }) => (
                        <FormItem className='flex-1'>
                            <FormControl>
                                <Input 
                                    placeholder="Ask your question..." 
                                    {...field}
                                    disabled={isSubmitting}
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                    />
                    <Button type="submit" size="icon" disabled={isSubmitting}>
                        <Send />
                    </Button>
                </form>
            </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
