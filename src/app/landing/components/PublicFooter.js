import Link from "next/link";

import BrandMark from "@/shared/components/BrandMark";
import { APP_CONFIG } from "@/shared/constants/config";

const GROUPS = [
  {
    label: "Models",
    links: [["/models", "Prices"], ["/ranking", "Ranking"], ["/#cost", "Cost estimate"]],
  },
  {
    label: "Build",
    links: [["/#connect", "Connect a client"], ["/dashboard/playground", "Playground"], ["/dashboard/logs", "Logs"]],
  },
  {
    label: "Account",
    links: [["/dashboard/api-keys", "API keys"], ["/dashboard/billing", "Billing"], ["/dashboard/usage", "Usage"]],
  },
];

export default function PublicFooter() {
  return (
    <footer className="px-3 sm:px-6">
      <div className="mx-auto grid w-full max-w-[1080px] gap-10 border-x border-grid-line px-5 py-12 sm:px-10 md:grid-cols-[1fr_auto] lg:px-16">
        <div className="flex items-start gap-2.5">
          <BrandMark className="size-5" />
          <span className="font-mono text-sm font-medium">{APP_CONFIG.name}</span>
        </div>
        <div className="grid grid-cols-2 gap-x-14 gap-y-8 sm:grid-cols-3">
          {GROUPS.map((group) => (
            <nav key={group.label} aria-label={group.label}>
              <p className="text-sm font-medium">{group.label}</p>
              <ul className="mt-2.5 grid gap-2">
                {group.links.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="rounded-sm text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">{label}</Link>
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
