"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { fetchJson } from "../components/format";
import ProfileTab from "./ProfileTab";
import SecurityTab from "./SecurityTab";

const TABS = [
  { id: "profile", label: "Profile" },
  { id: "security", label: "Security" },
];

function AccountSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading your account">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-80 rounded-lg" />
    </div>
  );
}

function AccountPage() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const billingHref = useShellPath()("/dashboard/billing");
  const requested = searchParams?.get("tab");
  // The wallet used to be a tab here; old links and payment returns still say so.
  const movedToBilling = requested === "wallet";
  useEffect(() => {
    if (movedToBilling) router.replace(billingHref);
  }, [movedToBilling, billingHref, router]);
  const activeTab = TABS.some((tab) => tab.id === requested) ? requested : "profile";
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async (signal) => {
    setError("");
    try {
      const auth = await fetchJson("/api/auth/status", { signal });
      if (!auth.authenticated) throw new Error("You are signed out. Sign in again.");
      setAccount(auth);
    } catch (reason) {
      if (reason?.name !== "AbortError") setError(reason.message);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  const setTab = (tab) => {
    const params = new URLSearchParams(searchParams?.toString() || "");
    if (tab === "profile") params.delete("tab");
    else params.set("tab", tab);
    const query = params.toString();
    // Same page, other panel: Next follows this without asking the server again.
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  };

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Your account did not load</AlertTitle>
        <AlertDescription>
          <p>{error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => load()}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (!account || movedToBilling) return <AccountSkeleton />;

  // Identity and password belong to the provider for single sign-on sessions.
  const isSso = account.oidcLogin === true || account.samlLogin === true;

  return (
    <Tabs value={activeTab} onValueChange={setTab} className="min-w-0 gap-6">
      <TabsList aria-label="Account sections">
        {TABS.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>{tab.label}</TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="profile">
        <ProfileTab
          account={account}
          isSso={isSso}
          onUserChange={(user) => setAccount((current) => ({ ...current, displayName: user.username, user }))}
        />
      </TabsContent>
      <TabsContent value="security">
        <SecurityTab isSso={isSso} username={account.user?.username || ""} />
      </TabsContent>
    </Tabs>
  );
}

export default function AccountPageSuspense() {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <AccountPage />
    </Suspense>
  );
}
