"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BookOpen, Compass, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { shouldHideMobileChrome } from "@/lib/navigation/routes";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/scriptures", label: "Scriptures", icon: BookOpen },
  { href: "/cosmos", label: "Cosmos", icon: Compass },
  { href: "/profile", label: "Profile", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();

  if (shouldHideMobileChrome(pathname)) {
    return null;
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-header border-t border-border/80 md:hidden pb-safe">
      <nav className="flex items-center justify-around h-16 px-2" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center w-full h-full gap-1 transition-colors active:scale-95",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center rounded-full px-3 py-1 transition-colors",
                  isActive ? "bg-primary/12" : "bg-transparent",
                )}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
              </span>
              <span className={cn("text-[11px]", isActive ? "font-semibold" : "font-medium")}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
