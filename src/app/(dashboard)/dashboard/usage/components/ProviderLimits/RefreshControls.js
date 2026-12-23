"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { RefreshCw } from "lucide-react";

import Toggle from "@/shared/components/Toggle";
import { PageActions } from "@/shared/components/shell/PageTitle";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";
import { REFRESH_INTERVAL_MS } from "./utils";

const ROUND_SECONDS = REFRESH_INTERVAL_MS / 1000;

// Keeps its own clock so the whole page does not re-render every second.
function RefreshCountdown() {
  const [seconds, setSeconds] = useState(ROUND_SECONDS);

  useEffect(() => {
    let timer = null;
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.hidden) return stop();
      // The refresh timer also starts over when the tab comes back.
      setSeconds(ROUND_SECONDS);
      if (!timer) timer = setInterval(() => setSeconds((current) => Math.max(0, current - 1)), 1000);
    };
    timer = setInterval(() => setSeconds((current) => Math.max(0, current - 1)), 1000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <span className="inline-block w-8 text-right text-[13px] text-muted-foreground">{seconds}s</span>;
}

export default function RefreshControls({ autoRefresh, onAutoRefresh, refreshing, onRefresh, cycle }) {
  return (
    <PageActions>
      <div className="mr-2 flex items-center gap-2">
        <Toggle size="sm" checked={autoRefresh} onChange={onAutoRefresh} label="Auto-refresh" />
        {autoRefresh && cycle ? <RefreshCountdown key={cycle} /> : null}
      </div>
      <Button onClick={onRefresh} disabled={refreshing}>
        <RefreshCw aria-hidden className={cn(refreshing && "animate-spin")} />
        <span>Refresh all</span>
      </Button>
    </PageActions>
  );
}

RefreshControls.propTypes = {
  autoRefresh: PropTypes.bool.isRequired,
  onAutoRefresh: PropTypes.func.isRequired,
  refreshing: PropTypes.bool.isRequired,
  onRefresh: PropTypes.func.isRequired,
  cycle: PropTypes.number,
};
