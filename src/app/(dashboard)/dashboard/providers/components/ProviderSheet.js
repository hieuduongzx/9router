"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { useShellPath } from "@/shared/hooks/useShellPath";
import ProviderDetailClient from "../[id]/ProviderDetailClient";
import { providerPath } from "../providerInfo";
import ProviderMark from "./ProviderMark";

/** Set a provider up without losing your place in the catalogue. Mounted while open. */
export default function ProviderSheet({ providerId, info, onClose }) {
  const shellPath = useShellPath();
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-full gap-0 bg-background sm:max-w-2xl lg:max-w-3xl">
        <SheetHeader className="flex-row items-center gap-3 py-3 pr-14 pl-4 sm:pl-6">
          <ProviderMark providerId={providerId} info={info} />
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate text-base">{info.name}</SheetTitle>
            <SheetDescription className="sr-only">Connections, models and settings</SheetDescription>
          </div>
          <Button asChild size="sm" variant="ghost">
            <Link href={shellPath(providerPath(providerId))}>Open page</Link>
          </Button>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <ProviderDetailClient providerId={providerId} embedded onClose={onClose} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

ProviderSheet.propTypes = {
  providerId: PropTypes.string.isRequired,
  info: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
};
