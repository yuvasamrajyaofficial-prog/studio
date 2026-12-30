"use client";

import { usePathname } from "next/navigation";
import { useAIState } from "./ai-actions";
import { SudharshanaChakraIcon } from "../icons/sudharshana-chakra";
import { useAuth } from "@/contexts/auth-context";
import { incrementUserStat } from "@/lib/firebase/firestore";
import { shouldHideMobileChrome } from "@/lib/navigation/routes";

export function AIChatBubble() {
  const pathname = usePathname();
  const { setOpen } = useAIState();
  const { user } = useAuth();

  if (shouldHideMobileChrome(pathname)) {
    return null;
  }

  const handleOpen = () => {
    setOpen(true);
    if (user) {
      incrementUserStat(user.uid, 'aiChatSessions');
    }
  };

  return (
    <button
      type="button"
      onClick={handleOpen}
      aria-label="Open Lola Guide"
      title="Ask Lola Guide"
      className="fixed bottom-20 right-4 md:bottom-7 md:right-7 w-12 h-12 md:w-14 md:h-14 rounded-full flex items-center justify-center ai-chat-bubble border border-white/15 z-30 transition-transform duration-150 hover:scale-105 active:scale-95"
    >
      <SudharshanaChakraIcon className="w-6 h-6 md:w-7 md:h-7 text-primary-foreground drop-shadow-none animate-spin-slow motion-reduce:animate-none" />
    </button>
  );
}
