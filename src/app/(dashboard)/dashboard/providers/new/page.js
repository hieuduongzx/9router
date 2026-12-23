"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useShellPath } from "@/shared/hooks/useShellPath";

/** Adding a provider happens in the catalogue on the providers page; this keeps old links working. */
export default function NewProviderPage() {
  const router = useRouter();
  const target = useShellPath()("/dashboard/providers?add=1");
  useEffect(() => { router.replace(target); }, [router, target]);
  return <p role="status" className="text-sm text-muted-foreground">Opening the provider catalogue…</p>;
}
