import Link from "next/link";

import { APP_CONFIG } from "@/shared/constants/config";
import BrandMark from "@/shared/components/BrandMark";

const GROUPS = [
  {
    label: "Models",
    links: [
      ["/models", "Published rates"],
      ["/ranking", "Model ranking"],
    ],
  },
  {
    label: "Account",
    links: [
      ["/dashboard/api-keys", "API keys"],
      ["/dashboard/account?tab=wallet", "Wallet"],
      ["/dashboard/usage", "Usage"],
    ],
  },
];

export default function PublicFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-5 py-12 sm:px-8 md:flex-row md:justify-between">
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-7" />
            <span className="font-display text-lg">{APP_CONFIG.name}</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Prepaid access to AI models through one OpenAI-compatible API.</p>
        </div>
        <div className="flex gap-16">
          {GROUPS.map((group) => (
            <nav key={group.label} aria-label={group.label}>
              <p className="text-sm font-semibold">{group.label}</p>
              <ul className="mt-3 grid gap-2.5">
                {group.links.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="rounded-sm text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </footer>
  );
}
