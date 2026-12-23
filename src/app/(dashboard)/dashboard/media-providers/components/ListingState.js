"use client";

import PropTypes from "prop-types";

import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";

export function ListingSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="mt-6 h-6 w-32" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function ListingError({ message, onRetry }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        <p>{message}</p>
        <Button variant="outline" size="sm" className="mt-1" onClick={onRetry}>Try again</Button>
      </AlertDescription>
    </Alert>
  );
}

ListingError.propTypes = { message: PropTypes.string.isRequired, onRetry: PropTypes.func.isRequired };
