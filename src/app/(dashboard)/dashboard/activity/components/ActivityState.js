"use client";

import PropTypes from "prop-types";
import { TriangleAlert } from "lucide-react";
import EmptyState from "@/shared/components/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/shared/utils/cn";

/** Loading, failed and stale states shared by the tabs that read the same totals. */
export default function ActivityState({ activity, children }) {
  const { data, error, fetching, retry } = activity;
  if (!data && error) {
    return (
      <Card className="py-0">
        <EmptyState title="Activity did not load" description={error} action={<Button variant="outline" onClick={retry}>Try again</Button>} />
      </Card>
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-6" role="status" aria-label="Loading activity">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }
  return (
    <div className={cn("flex min-w-0 flex-col gap-6 transition-opacity", fetching && "opacity-60")} aria-busy={fetching}>
      {error ? (
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <AlertTitle>These figures stopped refreshing</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {children}
    </div>
  );
}

ActivityState.propTypes = { activity: PropTypes.object.isRequired, children: PropTypes.node };
