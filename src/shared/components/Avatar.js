"use client";

import { Avatar as UIAvatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { cn } from "@/shared/utils/cn";

const SIZES = {
  xs: "size-6 text-[10px]",
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-12 text-base",
  xl: "size-16 text-lg",
};

const TINTS = ["bg-tint-blue", "bg-tint-orange", "bg-tint-violet", "bg-tint-teal", "bg-tint-pink", "bg-tint-green"];

/** The same name always gets the same colour, so a person is easy to spot again in a list. */
function tintFor(name) {
  let sum = 0;
  for (const char of name || "") sum = (sum * 31 + char.codePointAt(0)) % 9973;
  return TINTS[sum % TINTS.length];
}

function getInitials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function Avatar({ src, alt = "Avatar", name, size = "md", className }) {
  return (
    <UIAvatar className={cn(SIZES[size] || SIZES.md, className)}>
      {src ? <AvatarImage src={src} alt={alt} /> : null}
      <AvatarFallback className={cn("font-medium uppercase text-foreground", tintFor(name))}>{getInitials(name)}</AvatarFallback>
    </UIAvatar>
  );
}
