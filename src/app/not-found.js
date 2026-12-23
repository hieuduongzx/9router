import Link from "next/link";

import BrandMark from "@/shared/components/BrandMark";
import { Button } from "@/shared/components/ui/button";

export default function NotFound() {
  return (
    <main className="on-field flex min-h-dvh flex-col items-start justify-center gap-6 bg-field px-6 text-field-foreground sm:px-16">
      <BrandMark className="size-14" />
      <h1 className="font-denom max-w-[12ch] text-[clamp(2.75rem,8vw,6rem)]">This page is not in service.</h1>
      <p className="max-w-[46ch] text-lg text-field-muted">The address may be mistyped, or the page has moved.</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="card" size="lg">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
        <Button asChild variant="field" size="lg">
          <Link href="/">Home page</Link>
        </Button>
      </div>
    </main>
  );
}
