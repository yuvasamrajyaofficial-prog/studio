"use client";

import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { SudharshanaChakraIcon } from "@/components/icons/sudharshana-chakra";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  BookOpen,
  Compass,
  User,
  Newspaper,
  ShieldCheck,
  Headphones,
  Globe,
  Heart,
  Shield,
  MessageSquare,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Card } from "@/components/ui/card";
import { isAdminProfile } from "@/lib/admin-config";
import { ScripturesCarousel } from "@/components/home/scriptures-carousel";
import { DailyWisdom } from "@/components/home/daily-wisdom";
import { HowItWorks } from "@/components/home/how-it-works";
import { Testimonials } from "@/components/home/testimonials";
import { Newsletter } from "@/components/home/newsletter";
import { JsonLd } from "@/components/seo/json-ld";

export default function HomePage() {
  const { user, userProfile } = useAuth();
  const isAdmin = Boolean(user && isAdminProfile(userProfile));

  const mobileActions = [
    {
      title: "Global Library",
      description: "Read books & PDFs",
      icon: BookOpen,
      href: "/scriptures",
    },
    {
      title: "AI Films",
      description: "Watch book summaries",
      icon: Globe,
      href: "/films",
    },
    {
      title: "Sanctuary",
      description: "Daily practice",
      icon: Compass,
      href: "/cosmos",
    },
    {
      title: "AI Guide",
      description: "Ask questions",
      icon: MessageSquare,
      href: "/ai-guide",
    },
  ];

  if (isAdmin) {
    mobileActions.push(
      {
        title: "Profile",
        description: "Account & goals",
        icon: User,
        href: "/profile",
      },
      {
        title: "Admin",
        description: "Manage library",
        icon: ShieldCheck,
        href: "/admin",
      },
    );
  }

  return (
    <>
      <JsonLd
        type="WebSite"
        data={{
          name: "MALOLA",
          description: "Universal spiritual reading, timeless world philosophy, and AI short films.",
        }}
      />

      <div className="min-h-screen flex flex-col selection:bg-primary/20">
        <Header />

        <main className="flex-1 pt-header pb-24 md:pb-0">
          {/* ================= MOBILE APP HOME ================= */}
          <div className="md:hidden px-4 pt-3 pb-4">
            <div className="rounded-2xl bg-card border border-border p-5 mb-5 shadow-sm">
              <div className="flex flex-col items-center text-center mb-4">
                <div className="relative inline-flex items-center justify-center mb-3">
                  <div className="absolute inset-0 bg-primary/20 blur-2xl rounded-full animate-pulse pointer-events-none" />
                  <SudharshanaChakraIcon className="w-20 h-20 text-primary animate-spin-slow motion-reduce:animate-none relative z-10" />
                </div>
                <h1 className="font-headline text-xl font-bold text-foreground leading-tight">
                  {user
                    ? `Welcome, ${user.displayName?.split(" ")[0] || "Seeker"}`
                    : "Welcome to MALOLA"}
                </h1>
                <p className="text-xs text-muted-foreground mt-1">
                  World wisdom, philosophy &amp; short AI films
                </p>
              </div>
              <div className="flex gap-2.5 mt-4">
                <Button asChild size="sm" className="flex-1 font-semibold">
                  <Link href="/scriptures">
                    Open Library <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link href={user ? "/dashboard" : "/login"}>
                    {user ? "Dashboard" : "Sign In"}
                  </Link>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-2">
              {mobileActions.map((item) => (
                <Link key={item.title} href={item.href} className="block">
                  <Card className="p-4 h-full bg-card border border-border hover:border-primary/50 transition-colors active:scale-[0.98]">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-2.5">
                      <item.icon className="w-4 h-4" />
                    </div>
                    <h2 className="font-headline text-sm font-bold text-foreground leading-snug">
                      {item.title}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {item.description}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          </div>

          {/* ================= DESKTOP HERO ================= */}
          <div className="hidden md:block">
            <section className="relative py-16 lg:py-24 overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent pointer-events-none" />
              <div className="container mx-auto px-4 relative z-10 flex flex-col items-center text-center max-w-3xl">
                <div className="mb-8 relative inline-flex items-center justify-center">
                  <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full animate-pulse pointer-events-none" />
                  <SudharshanaChakraIcon className="w-44 h-44 lg:w-56 lg:h-56 text-primary animate-spin-slow motion-reduce:animate-none relative z-10" />
                </div>

                <h1 className="font-headline text-5xl lg:text-6xl font-bold tracking-tight mb-6 text-foreground leading-tight">
                  Universal Wisdom &amp;{" "}
                  <span className="text-primary">Spiritual Intelligence</span>
                </h1>

                <p className="text-lg text-muted-foreground mb-10 leading-relaxed max-w-2xl">
                  Explore classic philosophy, spiritual texts, and short AI book
                  films from every culture — built for quiet reflection without
                  boundaries or noise.
                </p>

                <div className="flex items-center gap-3">
                  {user ? (
                    <>
                      <Button asChild size="lg" className="h-12 px-7 font-semibold">
                        <Link href="/films">Watch AI Films</Link>
                      </Button>
                      <Button asChild size="lg" variant="outline" className="h-12 px-7">
                        <Link href="/scriptures">Browse Library</Link>
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button asChild size="lg" className="h-12 px-7 font-semibold">
                        <Link href="/register">Start Reading</Link>
                      </Button>
                      <Button asChild size="lg" variant="outline" className="h-12 px-7">
                        <Link href="/login">Sign In</Link>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </section>

            <HowItWorks />

            <section className="py-16 border-t border-border/60">
              <div className="container mx-auto px-4">
                <div className="text-center max-w-2xl mx-auto mb-12">
                  <h2 className="font-headline text-3xl font-bold mb-3 text-foreground">
                    Built for Quiet Study
                  </h2>
                  <p className="text-muted-foreground text-base">
                    Everything you need to read, listen, and reflect without distractions.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <FeatureCard
                    icon={BookOpen}
                    title="Global Wisdom Library"
                    description="Read public-domain classics from India, China, Greece, Rome, Egypt, Japan, and beyond in a clean book layout."
                  />
                  <FeatureCard
                    icon={Headphones}
                    title="AI Short Films & Audio"
                    description="Absorb key ideas from dense books in 3–5 minute AI films and curated audio narrations."
                  />
                  <FeatureCard
                    icon={MessageSquare}
                    title="Contextual Study Guide"
                    description="Ask questions grounded in specific chapters, concepts, and historical traditions."
                  />
                  <FeatureCard
                    icon={Globe}
                    title="All Traditions Welcomed"
                    description="Comparative philosophy across Eastern, Western, ancient, and modern mindfulness traditions."
                  />
                  <FeatureCard
                    icon={Heart}
                    title="Daily Practice"
                    description="Simple daily reflection prompts and reading streaks without dogma or clutter."
                  />
                  <FeatureCard
                    icon={Shield}
                    title="Private & Synced"
                    description="Your reading history, bookmarks, and personal reflections stay under your control."
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Shared Single-Mount Sections (No Duplicate Network Calls) */}
          <ScripturesCarousel />
          <div id="daily-wisdom" className="scroll-mt-20">
            <DailyWisdom />
          </div>

          <div className="hidden md:block">
            <Testimonials />
            <Newsletter />
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="p-6 rounded-2xl bg-card border border-border hover:border-primary/40 transition-colors">
      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-4">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="font-headline text-lg font-bold mb-2 text-foreground">{title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}
