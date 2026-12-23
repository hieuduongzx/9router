import Link from "next/link";

import BrandMark from "@/shared/components/BrandMark";
import { Button } from "@/shared/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col items-start justify-center gap-5 px-5 sm:px-8">
      <BrandMark className="size-10" />
      <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02]">Page not found</h1>
      <p className="max-w-[46ch] text-lg text-muted-foreground">The address may be mistyped, or the page has moved.</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="/">Home page</Link>
        </Button>
      </div>
    </main>
  );
}
