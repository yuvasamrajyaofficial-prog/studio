'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Mail, CheckCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { subscribeNewsletter } from '@/lib/cloudflare/contact';

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus('loading');
    try {
      await subscribeNewsletter(email.trim());
      setStatus('success');
      setEmail('');
      toast.success('Subscribed to weekly wisdom notes.');
      setTimeout(() => setStatus('idle'), 3000);
    } catch (err: any) {
      setStatus('idle');
      toast.error(err?.message || 'Could not subscribe right now. Please try again.');
    }
  };

  return (
    <section className="py-16 border-t border-border/60">
      <div className="container mx-auto px-4">
        <div className="max-w-xl mx-auto text-center">
          <div className="w-11 h-11 mx-auto mb-4 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Mail className="w-5 h-5" />
          </div>
          <h2 className="font-headline text-2xl md:text-3xl font-bold text-foreground mb-2">
            Weekly Wisdom Digest
          </h2>
          <p className="text-sm md:text-base text-muted-foreground mb-6">
            Receive curated verses, essays, and new library additions by email.
          </p>

          <form
            onSubmit={handleSubmit}
            className="flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto"
          >
            <Input
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status === 'loading' || status === 'success'}
              className="h-11"
            />
            <Button
              type="submit"
              disabled={status === 'loading' || status === 'success' || !email.trim()}
              className="h-11 px-6 font-semibold shrink-0"
            >
              {status === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : status === 'success' ? (
                <>
                  <CheckCircle className="w-4 h-4 mr-1.5" />
                  Subscribed
                </>
              ) : (
                'Subscribe'
              )}
            </Button>
          </form>

          <p className="mt-3 text-xs text-muted-foreground">
            Unsubscribe anytime. No spam.
          </p>
        </div>
      </div>
    </section>
  );
}
