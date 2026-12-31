"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import PeriodDropdown from "@/shared/components/PeriodDropdown";
import RequestLogger from "@/shared/components/RequestLogger";
import { CUSTOM_PERIOD, lastWeekRange } from "@/shared/components/UsageFilterBar";
import { PageActions } from "@/shared/components/shell/PageTitle";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { USAGE_PERIODS, USAGE_PERIOD_VALUES } from "@/shared/constants/usagePeriods";
import { useActivityData } from "./components/useActivityData";
import { useLiveActivity } from "./components/useLiveActivity";
import SystemUsageTab from "./components/SystemUsageTab";
import ProviderActivityTab from "./components/ProviderActivityTab";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "providers", label: "Providers" },
  { value: "requests", label: "Requests" },
];

/** Only the request list can be cut at arbitrary dates; the totals come in fixed periods. */
const REQUEST_PERIODS = [...USAGE_PERIODS, { value: CUSTOM_PERIOD, label: "Custom range" }];

const readDate = (value) => (value && !Number.isNaN(new Date(value).getTime()) ? value : "");

export default function ActivityPageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.value === requestedTab) ? requestedTab : "overview";
  const requestedPeriod = searchParams.get("period");
  const period = USAGE_PERIOD_VALUES.includes(requestedPeriod) ? requestedPeriod : "24h";
  const showsTotals = activeTab !== "requests";
  const startDate = readDate(searchParams.get("startDate"));
  const endDate = readDate(searchParams.get("endDate"));
  const hasRange = !showsTotals && Boolean(startDate || endDate);
  const activity = useActivityData(period, showsTotals);
  const live = useLiveActivity(showsTotals);

  const update = (patch, method) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [name, value] of Object.entries(patch)) {
      if (value) params.set(name, value);
      else params.delete(name);
    }
    router[method](`${pathname}?${params.toString()}`, { scroll: false });
  };
  // A custom range lives in its dates, so the period underneath stays valid on the other tabs.
  const setPeriod = (value) => update(
    value === CUSTOM_PERIOD ? lastWeekRange() : { period: value, startDate: "", endDate: "" },
    "replace",
  );

  return (
    <>
      <PageActions>
        <PeriodDropdown
          value={hasRange ? CUSTOM_PERIOD : period}
          onChange={setPeriod}
          options={showsTotals ? USAGE_PERIODS : REQUEST_PERIODS}
        />
      </PageActions>
      <Tabs value={activeTab} onValueChange={(value) => update({ tab: value }, "push")} className="min-w-0 gap-6">
        <TabsList>
          {TABS.map((tab) => <TabsTrigger key={tab.value} value={tab.value}>{tab.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview" className="min-w-0"><SystemUsageTab activity={activity} live={live} /></TabsContent>
        <TabsContent value="providers" className="min-w-0"><ProviderActivityTab activity={activity} live={live} /></TabsContent>
        <TabsContent value="requests" className="min-w-0"><RequestLogger key={period} period={period} startDate={startDate} endDate={endDate} /></TabsContent>
      </Tabs>
    </>
  );
}
