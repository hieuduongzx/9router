"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowRight, Copy, Ellipsis, Pencil, RefreshCw, RotateCcw, Trash2, Zap } from "lucide-react";

import ProviderIcon from "@/shared/components/ProviderIcon";
import Toggle from "@/shared/components/Toggle";
import { Button } from "@/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { AI_PROVIDERS } from "@/shared/constants/providers";
import { cn } from "@/shared/utils/cn";
import LimitList from "./LimitList";
import { accountDetails, credentialRefused, isEnabled, lastTestFailed, providerLabel, reportedLimits } from "./accounts";
import { filterQuotasByVisibility, getHiddenQuotaRows, getQuotaVisibilityKey } from "./utils";

function LimitSkeleton() {
  return (
    <div className="flex flex-col gap-4 py-1" role="status" aria-label="Loading quota">
      {["w-full", "w-4/5"].map((width) => (
        <Skeleton key={width} className={cn("h-3.5", width)} />
      ))}
    </div>
  );
}

/** One upstream account: who it is, each limit it runs into, and what can be done about it. */
export default function AccountRow({
  connection,
  identity,
  entry,
  loading,
  error,
  busy,
  quotaVisibility,
  autoPing,
  credits,
  providerHref,
  onRefresh,
  onToggle,
  onEdit,
  onDelete,
  onAutoPing,
  onUseReset,
  onViewResets,
  onCopyArn,
  onLimitShown,
  onAddCredential,
}) {
  const { provider } = connection;
  const enabled = isEnabled(connection);
  const all = reportedLimits(entry);
  const refused = credentialRefused(entry, error);
  const shown = filterQuotasByVisibility(provider, all, quotaVisibility);
  const hidden = getHiddenQuotaRows(provider, all, quotaVisibility);
  const hiddenKeys = new Set(hidden.map(getQuotaVisibilityKey));
  const credential = AI_PROVIDERS?.[provider]?.usageCredential;
  const profileArn = connection.providerSpecificData?.profileArn;
  const accountName = identity.primary || providerLabel(provider);
  const details = [identity.primary ? providerLabel(provider) : null, entry?.plan && entry.plan !== providerLabel(provider) ? entry.plan : null, ...accountDetails(connection)].filter(Boolean);

  const renderLimits = () => {
    if (!entry && !error) return <LimitSkeleton />;
    return (
      <div className="flex min-w-0 flex-col gap-3">
        {error ? (
          <div className="text-sm">
            <p className="font-medium text-destructive">The quota could not be read</p>
            <p className="break-words text-muted-foreground [overflow-wrap:anywhere]">{error}</p>
          </div>
        ) : null}
        {shown.length > 0 ? <LimitList quotas={shown} /> : null}
        {!error && entry?.message ? (
          <p className={cn("break-words text-sm [overflow-wrap:anywhere]", refused ? "text-destructive" : "text-muted-foreground")}>{entry.message}</p>
        ) : null}
        {refused && !loading ? (
          // A key is replaced right here; a sign-in is repeated on the provider page.
          connection.authType === "oauth" ? (
            <Button asChild size="sm" variant="outline" className="self-start"><Link href={providerHref}>Open provider</Link></Button>
          ) : (
            <Button size="sm" variant="outline" className="self-start" onClick={onEdit} disabled={busy}>Replace key</Button>
          )
        ) : null}
        {credential && !loading && all.length === 0 ? (
          <div className="flex flex-col items-start gap-2 text-sm">
            <p className="max-w-[70ch] text-muted-foreground">{credential.prompt}</p>
            <Button size="sm" variant="outline" onClick={onAddCredential}>
              <span><span>Add</span> <span>{credential.title}</span></span>
            </Button>
          </div>
        ) : null}
        {!error && !entry?.message && all.length === 0 && !credential ? (
          <p className="text-sm text-muted-foreground">The provider reported no limits for this account.</p>
        ) : null}
        {hidden.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            <span>{hidden.length}</span> <span>hidden. Choose them again under Limits shown.</span>
          </p>
        ) : null}
        {credits?.count > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span>
              <span className="font-semibold">{credits.count}</span> <span className="text-muted-foreground">limit resets available</span>
            </span>
            <Button size="xs" variant="outline" onClick={onUseReset} disabled={busy || loading}>
              <RotateCcw aria-hidden />
              <span>Use one</span>
            </Button>
            <Button size="xs" variant="ghost" onClick={onViewResets}>See dates</Button>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-4 px-5 py-5 sm:px-6 xl:grid-cols-[13rem_minmax(0,1fr)_auto] xl:gap-x-6">
      <div className={cn("flex min-w-0 items-start gap-3", !enabled && "opacity-60")}>
        <ProviderIcon
          providerId={provider}
          alt=""
          size={28}
          className="mt-0.5 size-7 shrink-0 rounded-sm object-contain"
          fallbackText={provider?.slice(0, 2).toUpperCase() || "?"}
        />
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold" title={accountName} data-i18n-skip>{accountName}</h2>
          <p className="truncate text-sm text-muted-foreground" data-i18n-skip>{details.join(" · ")}</p>
          {identity.secondary ? (
            <p className="truncate text-sm text-muted-foreground" title={identity.secondary} data-i18n-skip>{identity.secondary}</p>
          ) : null}
          {!enabled ? <p className="text-sm font-medium">Turned off</p> : null}
          {enabled && lastTestFailed(connection) ? <p className="text-sm font-medium text-destructive">Last check failed</p> : null}
          {autoPing?.reactive || autoPing?.schedule ? (
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <Zap aria-hidden className="size-3.5 shrink-0" />
              <span>Auto-ping</span>
              <span className="truncate">{[autoPing.reactive ? "on reset" : "", autoPing.schedule].filter(Boolean).join(", ")}</span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 max-xl:order-3 max-xl:col-span-2" aria-busy={loading || undefined}>{renderLimits()}</div>

      <div className="flex items-start gap-1">
        <Button size="icon" variant="ghost" onClick={onRefresh} disabled={loading || busy} aria-label={`Refresh ${accountName}`} title="Refresh">
          <RefreshCw aria-hidden className={cn(loading && "animate-spin")} />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" disabled={busy} aria-label={`More actions for ${accountName}`} title="More actions">
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden className="size-4" />
              <span>Edit account</span>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={providerHref}>
                <ArrowRight aria-hidden className="size-4" />
                <span>Open provider</span>
              </Link>
            </DropdownMenuItem>
            {autoPing ? (
              <DropdownMenuItem onSelect={onAutoPing}>
                <Zap aria-hidden className="size-4" />
                <span>Set up auto-ping</span>
              </DropdownMenuItem>
            ) : null}
            {credits ? (
              <DropdownMenuItem onSelect={onViewResets}>
                <RotateCcw aria-hidden className="size-4" />
                <span>Limit resets</span>
              </DropdownMenuItem>
            ) : null}
            {profileArn ? (
              <DropdownMenuItem onSelect={onCopyArn}>
                <Copy aria-hidden className="size-4" />
                <span>Copy profile ARN</span>
              </DropdownMenuItem>
            ) : null}
            {all.length > 0 ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger inset>Limits shown</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-80 max-w-[min(18rem,80vw)] overflow-y-auto">
                  {all.map((quota, index) => {
                    const key = getQuotaVisibilityKey(quota);
                    return (
                      <DropdownMenuCheckboxItem
                        key={`${key}-${index}`}
                        checked={!hiddenKeys.has(key)}
                        onSelect={(event) => event.preventDefault()}
                        onCheckedChange={(next) => onLimitShown(quota, next === true)}
                      >
                        <span className="truncate">{quota.name}</span>
                      </DropdownMenuCheckboxItem>
                    );
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden className="size-4" />
              <span>Delete account</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="flex h-9 items-center pl-1">
          <Toggle size="sm" checked={enabled} disabled={busy} onChange={onToggle} ariaLabel={`Use ${accountName}`} title={enabled ? "Turn off" : "Turn on"} />
        </span>
      </div>
    </li>
  );
}

AccountRow.propTypes = {
  connection: PropTypes.object.isRequired,
  identity: PropTypes.shape({ primary: PropTypes.string, secondary: PropTypes.string }).isRequired,
  entry: PropTypes.object,
  loading: PropTypes.bool,
  error: PropTypes.string,
  busy: PropTypes.bool,
  quotaVisibility: PropTypes.object,
  autoPing: PropTypes.object,
  credits: PropTypes.object,
  providerHref: PropTypes.string.isRequired,
  onRefresh: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onAutoPing: PropTypes.func.isRequired,
  onUseReset: PropTypes.func.isRequired,
  onViewResets: PropTypes.func.isRequired,
  onCopyArn: PropTypes.func.isRequired,
  onLimitShown: PropTypes.func.isRequired,
  onAddCredential: PropTypes.func.isRequired,
};
