"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import Select from "@/shared/components/Select";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/shared/utils/cn";
import DataSection from "./components/DataSection";
import GeneralSection from "./components/GeneralSection";
import NetworkSection from "./components/NetworkSection";
import RoutingSection from "./components/RoutingSection";
import SecuritySection from "./components/SecuritySection";
import SsoSection from "./components/SsoSection";
import SystemSection from "./components/SystemSection";
import { useSettings } from "./components/useSettings";

const SECTIONS = [
  { id: "general", label: "General", description: "How the dashboard looks in this browser.", Component: GeneralSection },
  { id: "security", label: "Access and security", description: "Who can get in, and what a new account starts with.", Component: SecuritySection },
  { id: "sso", label: "Single sign-on", description: "Let people sign in through your identity provider with SAML 2.0 or OIDC.", Component: SsoSection },
  { id: "routing", label: "Routing", description: "Which models can be called, and how requests are spread over connections.", Component: RoutingSection },
  { id: "network", label: "Network", description: "How this server reaches providers.", Component: NetworkSection },
  { id: "data", label: "Data and backup", description: "What is recorded, how long it is kept, and how to restore it.", Component: DataSection },
  { id: "system", label: "Server", description: "Diagnostics and shutdown.", Component: SystemSection },
];

const isSection = (id) => SECTIONS.some((section) => section.id === id);

export default function SettingsClient() {
  const pathname = usePathname();
  const requested = useSearchParams().get("section");
  const active = isSection(requested) ? requested : SECTIONS[0].id;
  const store = useSettings();

  // Native history: every section is already here, so there is nothing to ask the server for.
  const open = (id) => window.history.pushState(null, "", `${pathname}?section=${id}`);

  // `#security` works as a deep link too; it is folded into the query once.
  useEffect(() => {
    // Deferred, because the router only starts to watch history in its own effect, after this one.
    const timer = setTimeout(() => {
      const hash = window.location.hash.slice(1);
      if (isSection(hash)) window.history.replaceState(null, "", `${pathname}?section=${hash}`);
    }, 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[13rem_minmax(0,48rem)] lg:gap-12">
      <Select
        label="Section"
        className="lg:hidden"
        value={active}
        onChange={(event) => open(event.target.value)}
        options={SECTIONS.map((section) => ({ value: section.id, label: section.label }))}
      />
      <nav aria-label="Settings sections" className="sticky top-20 hidden self-start lg:block">
        <ul className="flex flex-col gap-0.5">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <button
                type="button"
                aria-current={active === section.id ? "page" : undefined}
                onClick={() => open(section.id)}
                className={cn(
                  "flex h-9 w-full items-center rounded-md px-3 text-left text-sm outline-none transition-colors duration-150",
                  "focus-visible:ring-[3px] focus-visible:ring-ring/60",
                  active === section.id
                    ? "bg-secondary font-semibold text-foreground"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {section.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0">
        {store.error ? (
          <Alert variant="destructive" className="mb-6">
            <AlertTitle>Settings did not load</AlertTitle>
            <AlertDescription>
              <p>{store.error}</p>
              <Button variant="outline" size="sm" className="mt-1" onClick={store.load}>Try again</Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {store.settings ? (
          // Every section stays mounted so a half-filled form survives a look at another section.
          SECTIONS.map(({ id, label, description, Component }) => (
            <div key={id} hidden={active !== id}>
              <div className="mb-5">
                <h2 className="text-lg font-semibold tracking-[-0.01em]">{label}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
              </div>
              <div className="flex flex-col gap-8">
                <Component {...store} />
              </div>
            </div>
          ))
        ) : store.error ? null : (
          <div className="flex flex-col gap-3" role="status" aria-label="Loading settings">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-52 rounded-lg" />
          </div>
        )}
      </div>
    </div>
  );
}
