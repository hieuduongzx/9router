import Link from "next/link";

import { Button } from "@/shared/components/ui/button";
import PublicPage from "./landing/components/PublicPage";

export const metadata = { title: "Page not found | Router2k" };

export default function NotFound() {
  return (
    <PublicPage title="Page not found" description="The address may be mistyped, or the page has moved.">
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg"><Link href="/">Home page</Link></Button>
        <Button asChild variant="outline" size="lg"><Link href="/models">Models and prices</Link></Button>
        <Button asChild variant="outline" size="lg"><Link href="/dashboard">Go to dashboard</Link></Button>
      </div>
    </PublicPage>
  );
}
