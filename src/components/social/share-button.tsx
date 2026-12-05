"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Share2, Link as LinkIcon, Twitter, Facebook, MessageCircle, Check, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { isNativeApp, openExternalUrl, shareContent } from "@/lib/capacitor/native";

interface ShareButtonProps {
  title: string;
  text?: string;
  url?: string;
  hashtags?: string[];
  className?: string;
}

export function ShareButton({ title, text, url, hashtags, className }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);
  
  const shareUrl = url || (typeof window !== "undefined" ? window.location.href : "");
  const shareText = text || title;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error("Failed to copy link");
    }
  };

  const handleTwitterShare = () => {
    const twitterUrl = new URL("https://twitter.com/intent/tweet");
    twitterUrl.searchParams.append("text", shareText);
    twitterUrl.searchParams.append("url", shareUrl);
    if (hashtags && hashtags.length > 0) {
      twitterUrl.searchParams.append("hashtags", hashtags.join(","));
    }
    void openExternalUrl(twitterUrl.toString());
  };

  const handleFacebookShare = () => {
    const facebookUrl = new URL("https://www.facebook.com/sharer/sharer.php");
    facebookUrl.searchParams.append("u", shareUrl);
    void openExternalUrl(facebookUrl.toString());
  };

  const handleWhatsAppShare = () => {
    const whatsappUrl = new URL("https://wa.me/");
    whatsappUrl.searchParams.append("text", `${shareText} ${shareUrl}`);
    void openExternalUrl(whatsappUrl.toString());
  };

  const handleNativeShare = async () => {
    await shareContent({ title, text: shareText, url: shareUrl });
  };

  if (isNativeApp()) {
    return (
      <Button variant="outline" size="sm" className={className} onClick={handleNativeShare}>
        <Smartphone className="w-4 h-4 mr-2" />
        Share
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={className}>
          <Share2 className="w-4 h-4 mr-2" />
          Share
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={handleCopyLink} className="gap-2">
          {copied ? (
            <>
              <Check className="w-4 h-4 text-green-500" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <LinkIcon className="w-4 h-4" />
              <span>Copy Link</span>
            </>
          )}
        </DropdownMenuItem>
        
        <DropdownMenuItem onClick={handleTwitterShare} className="gap-2">
          <Twitter className="w-4 h-4 text-[#1DA1F2]" />
          <span>Share on Twitter</span>
        </DropdownMenuItem>
        
        <DropdownMenuItem onClick={handleFacebookShare} className="gap-2">
          <Facebook className="w-4 h-4 text-[#1877F2]" />
          <span>Share on Facebook</span>
        </DropdownMenuItem>
        
        <DropdownMenuItem onClick={handleWhatsAppShare} className="gap-2">
          <MessageCircle className="w-4 h-4 text-[#25D366]" />
          <span>Share on WhatsApp</span>
        </DropdownMenuItem>

        {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
          <DropdownMenuItem onClick={handleNativeShare} className="gap-2">
            <Share2 className="w-4 h-4" />
            <span>More Options...</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
