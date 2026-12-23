"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import PeriodDropdown from "@/shared/components/PeriodDropdown";
import RequestLogger from "@/shared/components/RequestLogger";
import { PageActions } from "@/shared/components/shell/PageTitle";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { USAGE_PERIOD_VALUES } from "@/shared/constants/usagePeriods";
import { useActivityData } from "./components/useActivityData";
import { useLiveActivity } from "./components/useLiveActivity";
import SystemUsageTab from "./components/SystemUsageTab";
import ProviderActivityTab from "./components/ProviderActivityTab";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "providers", label: "Providers" },
  { value: "requests", label: "Requests" },
];

export default function ActivityPageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.value === requestedTab) ? requestedTab : "overview";
  const requestedPeriod = searchParams.get("period");
  const period = USAGE_PERIOD_VALUES.includes(requestedPeriod) ? requestedPeriod : "24h";
  const showsTotals = activeTab !== "requests";
  const activity = useActivityData(period, showsTotals);
  const live = useLiveActivity(showsTotals);

  const setParam = (name, value, method) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set(name, value);
    router[method](`${pathname}?${params.toString()}`, { scroll: false });
  };

  return (
    <>
      <PageActions>
        <PeriodDropdown value={period} onChange={(value) => setParam("period", value, "replace")} />
      </PageActions>
      <Tabs value={activeTab} onValueChange={(value) => setParam("tab", value, "push")} className="min-w-0 gap-6">
        <TabsList>
          {TABS.map((tab) => <TabsTrigger key={tab.value} value={tab.value}>{tab.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview" className="min-w-0"><SystemUsageTab activity={activity} live={live} /></TabsContent>
        <TabsContent value="providers" className="min-w-0"><ProviderActivityTab activity={activity} live={live} /></TabsContent>
        <TabsContent value="requests" className="min-w-0"><RequestLogger key={period} period={period} /></TabsContent>
      </Tabs>
    </>
  );
}
