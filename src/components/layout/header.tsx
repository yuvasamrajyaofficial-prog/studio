"use client";

import { Button } from "@/components/ui/button";
import { ThemeToggleButton } from "@/components/theme-toggle";
import Link from "next/link";
import { SudharshanaChakraIcon } from "../icons/sudharshana-chakra";
import { usePathname } from "next/navigation";
import { Home, Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAuth } from "@/contexts/auth-context";
import { isAdminProfile } from "@/lib/admin-config";
import { BackButton } from "../ui/back-button";
import { cn } from "@/lib/utils";
import { isBookReaderPath } from "@/lib/navigation/routes";

export function Header() {
  const pathname = usePathname();
  const { user, userProfile } = useAuth();
  const isHome = pathname === "/";
  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  const isReadingMode = isBookReaderPath(pathname);

  useEffect(() => {
    const controlHeader = () => {
      const currentY = window.scrollY;
      if (currentY > lastScrollYRef.current && currentY > 140) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }
      lastScrollYRef.current = currentY;
    };

    window.addEventListener("scroll", controlHeader, { passive: true });
    return () => window.removeEventListener("scroll", controlHeader);
  }, []);

  if (isReadingMode) return null;

  const navLinks = [
    { href: "/", label: "Home", showHomeIcon: true },
    { href: "/scriptures", label: "Library", showHomeIcon: false },
    { href: "/films", label: "Films", showHomeIcon: false },
    { href: "/blogs", label: "Blogs", showHomeIcon: false },
  ];

  const isAdmin = Boolean(user && isAdminProfile(userProfile));

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 w-full bg-header border-b border-border/70 pt-safe transition-transform duration-200 will-change-transform",
        isVisible ? "translate-y-0" : "-translate-y-full",
      )}
    >
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <div className="flex items-center gap-3">
          {!isHome && <BackButton className="mr-1" />}

          <Link href="/" className="flex items-center gap-2.5">
            <SudharshanaChakraIcon className="h-7 w-7 text-primary" />
            <span className="font-headline text-xl sm:text-2xl font-bold text-foreground tracking-wide">
              MALOLA
            </span>
          </Link>
        </div>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-6">
          <nav className="flex gap-7 items-center" aria-label="Main navigation">
            {navLinks.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "text-sm font-medium transition-colors flex items-center gap-1.5",
                    active
                      ? "text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.showHomeIcon && <Home className="h-4 w-4" />}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggleButton />
            {user ? (
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Button
                    asChild
                    size="sm"
                    variant="ghost"
                    className="text-primary hover:bg-primary/10"
                  >
                    <Link href="/admin">Admin</Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="outline">
                  <Link href="/profile">Profile</Link>
                </Button>
                <Button asChild size="sm" className="font-semibold">
                  <Link href="/cosmos">Sanctuary</Link>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href="/login">Log In</Link>
                </Button>
                <Button asChild size="sm" className="font-semibold">
                  <Link href="/register">Get Started</Link>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggleButton />
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open menu"
                className="text-muted-foreground hover:text-foreground"
              >
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="bg-background border-border text-foreground w-[82vw] max-w-[300px] z-[60]"
            >
              <SheetHeader>
                <SheetTitle className="text-left text-foreground font-headline text-xl flex items-center gap-2">
                  <SudharshanaChakraIcon className="h-6 w-6 text-primary" />
                  MALOLA
                </SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-6 mt-8">
                <nav className="flex flex-col gap-3">
                  {navLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setIsOpen(false)}
                      className={cn(
                        "text-base font-medium py-1.5 transition-colors flex items-center gap-3",
                        pathname === item.href
                          ? "text-primary font-semibold"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {item.showHomeIcon && <Home className="h-4 w-4" />}
                      {item.label}
                    </Link>
                  ))}
                  <Link
                    href="/dashboard"
                    onClick={() => setIsOpen(false)}
                    className="text-base font-medium py-1.5 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Dashboard
                  </Link>
                  <Link
                    href="/community"
                    onClick={() => setIsOpen(false)}
                    className="text-base font-medium py-1.5 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Community
                  </Link>
                  <Link
                    href="/about"
                    onClick={() => setIsOpen(false)}
                    className="text-base font-medium py-1.5 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    About
                  </Link>
                </nav>

                <div className="h-px bg-border" />

                <div className="flex flex-col gap-3">
                  {user ? (
                    <>
                      <Button asChild className="w-full font-semibold">
                        <Link href="/cosmos" onClick={() => setIsOpen(false)}>
                          Daily Sanctuary
                        </Link>
                      </Button>
                      <Button asChild variant="outline" className="w-full">
                        <Link href="/profile" onClick={() => setIsOpen(false)}>
                          Profile
                        </Link>
                      </Button>
                      {isAdmin && (
                        <Button
                          asChild
                          variant="ghost"
                          className="w-full text-primary hover:bg-primary/10"
                        >
                          <Link href="/admin" onClick={() => setIsOpen(false)}>
                            Admin Dashboard
                          </Link>
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <Button asChild className="w-full font-semibold">
                        <Link href="/register" onClick={() => setIsOpen(false)}>
                          Create Account
                        </Link>
                      </Button>
                      <Button asChild variant="outline" className="w-full">
                        <Link href="/login" onClick={() => setIsOpen(false)}>
                          Log In
                        </Link>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
