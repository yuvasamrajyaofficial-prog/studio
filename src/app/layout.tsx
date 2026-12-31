import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "sonner";
import { Poppins, Noto_Serif_Devanagari } from "next/font/google";
import { cn } from "@/lib/utils";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AIModal } from "@/components/ai/ai-modal";
import { AIChatBubble } from "@/components/ai/ai-chat-bubble";
import { AuthProvider } from "@/contexts/auth-context";
import { BottomNav } from "@/components/layout/bottom-nav";
import { CapacitorBridgeProvider } from "@/components/capacitor/capacitor-bridge-provider";

const fontBody = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

const fontHeadline = Noto_Serif_Devanagari({
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-headline",
});

export const metadata: Metadata = {
  title: "MALOLA - Universal Wisdom, Global Books & AI Short Films",
  description: "Read timeless books and watch short AI films across world spirituality, philosophy, and classical traditions — free from any single dogma.",
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' },
      { url: '/icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' },
    ],
    apple: '/icons/icon-512.svg',
  },
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn(fontBody.variable, fontHeadline.variable)} suppressHydrationWarning>
      <body className="min-h-screen bg-background font-body text-foreground antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <AuthProvider>
            {children}
            <Toaster />
            <SonnerToaster position="top-center" richColors closeButton />
            <AIModal />
            <AIChatBubble />
            <BottomNav />
            <CapacitorBridgeProvider />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
