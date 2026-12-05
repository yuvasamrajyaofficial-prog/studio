'use client';

import React, { useState } from 'react';
import { CosmicLayout } from '@/components/cosmic/cosmic-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Mail, MapPin, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { submitContactMessage } from '@/lib/cloudflare/contact';
import { toast } from 'sonner';

export default function ContactPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !email.trim() || !message.trim()) {
      toast.error('Please fill in your name, email, and message.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitContactMessage({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        subject: subject.trim() || 'General Inquiry',
        message: message.trim(),
      });
      setSubmittedId(res.id);
      setFirstName('');
      setLastName('');
      setEmail('');
      setMessage('');
      toast.success('Message received! We have logged it for the MALOLA team.');
    } catch (error: any) {
      toast.error(error?.message || 'Failed to send message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CosmicLayout
      title="Contact Us"
      subtitle="Reach out for manuscript contributions, feedback, or technical collaborations."
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12 p-6">
        <div className="space-y-8">
          <div className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
            <h2 className="text-2xl font-bold text-primary mb-6">Get in Touch</h2>
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <Mail className="w-6 h-6 text-accent mt-1" />
                <div>
                  <h3 className="font-semibold text-foreground">Direct Email</h3>
                  <p className="text-muted-foreground">yuvasamrajyaofficial@gmail.com</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <MapPin className="w-6 h-6 text-primary mt-1" />
                <div>
                  <h3 className="font-semibold text-foreground">Operations</h3>
                  <p className="text-muted-foreground">Bengaluru, India (Global Digital Sangha)</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <ShieldCheck className="w-6 h-6 text-accent mt-1" />
                <div>
                  <h3 className="font-semibold text-foreground">Message Inbox</h3>
                  <p className="text-muted-foreground text-sm">
                    Messages sent through this form are saved directly to our editorial team inbox for review.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-foreground mb-6">Send a Message</h2>

          {submittedId ? (
            <div className="py-10 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto" />
              <h3 className="text-xl font-bold text-foreground">Thank You for Reaching Out</h3>
              <p className="text-sm text-muted-foreground">
                Your inquiry has been stored cleanly in our moderation desk (Ref:{' '}
                <span className="font-mono text-primary">{submittedId.slice(0, 8)}</span>).
              </p>
              <Button variant="outline" onClick={() => setSubmittedId(null)}>
                Send Another Message
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">First Name *</label>
                  <Input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Arjuna"
                    className="bg-muted/20 border-border/50 text-foreground"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Last Name</label>
                  <Input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Pandava"
                    className="bg-muted/20 border-border/50 text-foreground"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm text-muted-foreground">Email *</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seeker@example.com"
                  className="bg-muted/20 border-border/50 text-foreground"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm text-muted-foreground">Subject</label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Scripture Contribution / Feedback / Bug"
                  className="bg-muted/20 border-border/50 text-foreground"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm text-muted-foreground">Message *</label>
                <Textarea
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can we help you?"
                  className="bg-muted/20 border-border/50 text-foreground min-h-[150px]"
                />
              </div>
              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-gradient-to-r from-primary to-accent hover:from-primary/90 hover:to-accent/90 text-primary-foreground font-bold"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send Message'
                )}
              </Button>
            </form>
          )}
        </div>
      </div>
    </CosmicLayout>
  );
}
