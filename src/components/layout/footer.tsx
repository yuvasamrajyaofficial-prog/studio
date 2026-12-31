import Link from "next/link";
import { Youtube, Instagram, Twitter, Facebook, Send, Flag } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-card/30 border-t border-border/50 pt-16 pb-8">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12 mb-12 md:mb-16 text-center md:text-left">
          {/* Column 1: Resources */}
          <div className="space-y-4">
            <h3 className="font-headline text-lg font-bold text-primary mb-4">Resources</h3>
            <ul className="space-y-3 text-sm text-muted-foreground font-body">
              <li><Link href="/scriptures" className="hover:text-primary transition-colors">Global Library</Link></li>
              <li><Link href="/films" className="hover:text-primary transition-colors">AI Book Films</Link></li>
              <li><Link href="/blogs" className="hover:text-primary transition-colors">Blogs & Articles</Link></li>
              <li><Link href="/community" className="hover:text-primary transition-colors">Community</Link></li>
              <li><Link href="/cosmos" className="hover:text-primary transition-colors">Daily Sanctuary</Link></li>
            </ul>
          </div>

          {/* Column 2: About */}
          <div className="space-y-4">
            <h3 className="font-headline text-lg font-bold text-primary mb-4">About</h3>
            <ul className="space-y-3 text-sm text-muted-foreground font-body">
              <li><Link href="/about" className="hover:text-primary transition-colors">About MALOLA</Link></li>
              <li><Link href="/contact" className="hover:text-primary transition-colors">Contact Us</Link></li>
              <li><Link href="/legal/ethical-ai" className="hover:text-primary transition-colors">Ethical AI Policy</Link></li>
              <li><Link href="/legal/community-guidelines" className="hover:text-primary transition-colors">Community Guidelines</Link></li>
            </ul>
          </div>

          {/* Column 3: Legal */}
          <div className="space-y-4">
            <h3 className="font-headline text-lg font-bold text-primary mb-4">Legal</h3>
            <ul className="space-y-3 text-sm text-muted-foreground font-body">
              <li><Link href="/legal/terms" className="hover:text-primary transition-colors">Terms of Service</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-primary transition-colors">Privacy Policy</Link></li>
              <li><Link href="/legal/cookies" className="hover:text-primary transition-colors">Cookie Policy</Link></li>
              <li><Link href="/legal/dmca" className="hover:text-primary transition-colors">DMCA / Copyright</Link></li>
            </ul>
          </div>
        </div>

        {/* Social Icons & Mantra */}
        <div className="flex flex-col items-center justify-center space-y-6 border-t border-border/30 pt-8">
          <div className="flex gap-6">
            <Link href="#" className="text-primary hover:text-primary/80 transition-colors"><Youtube className="h-5 w-5" /></Link>
            <Link href="#" className="text-primary hover:text-primary/80 transition-colors"><Instagram className="h-5 w-5" /></Link>
            <Link href="#" className="text-primary hover:text-primary/80 transition-colors"><Twitter className="h-5 w-5" /></Link>
            <Link href="#" className="text-primary hover:text-primary/80 transition-colors"><Facebook className="h-5 w-5" /></Link>
            <Link href="#" className="text-primary hover:text-primary/80 transition-colors"><Send className="h-5 w-5" /></Link>
          </div>
          
          <div className="text-center space-y-2">
            <p className="font-headline text-xl text-primary">
              May all beings everywhere know peace, clarity, and well-being.
            </p>
          </div>

          <div className="text-center text-xs text-muted-foreground/60 font-body">
            <p>© 2026 MALOLA. All Rights Reserved.</p>
            <p>Timeless spirituality, philosophy, and wisdom from every tradition around the world.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
