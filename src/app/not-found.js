import Link from "next/link";
import { ArrowRight } from "lucide-react";

import PublicPage from "./landing/components/PublicPage";

export { publicViewport as viewport } from "./landing/viewport";

export const metadata = { title: "Page not found | Router2k" };

const PLACES = [
  ["/", "Home page", "What Router2k does and how to connect a client."],
  ["/dashboard", "Dashboard", "Your keys, balance, usage and logs."],
  ["/models", "Models and prices", "What each model costs per million tokens."],
  ["/ranking", "Model ranking", "What people call most through this gateway."],
];

export default function NotFound() {
  return (
    <PublicPage title="Page not found" description="The address may be mistyped, or the page has moved. One of these is probably what you were after.">
      <ul className="border-t border-grid-line">
        {PLACES.map(([href, label, description]) => (
          <li key={href} className="border-b border-grid-line">
            <Link href={href} className="group flex min-h-16 items-center gap-4 rounded-sm py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60">
              <span className="min-w-0 flex-1 sm:grid sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-baseline sm:gap-4">
                <span className="block text-base font-semibold">{label}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-[color,transform] duration-200 ease-snappy group-hover:translate-x-1 group-hover:text-chart-2" />
            </Link>
          </li>
        ))}
      </ul>
    </PublicPage>
  );
}
