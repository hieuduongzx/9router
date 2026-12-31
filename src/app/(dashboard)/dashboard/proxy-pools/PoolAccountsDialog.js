"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Modal from "@/shared/components/Modal";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { providerLabel } from "@/shared/utils/providerLabel";

/** The accounts behind a pool's count, and the way to free the pool so it can be deleted. */
export default function PoolAccountsDialog({ pool, onRelease, onClose }) {
  const shellPath = useShellPath();
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "The accounts did not load");
        if (!cancelled) setAccounts((data.connections || []).filter((item) => item.providerSpecificData?.proxyPoolId === pool.id));
      })
      .catch((failure) => {
        if (!cancelled) setError(failure.message || "The accounts did not load");
      });
    return () => {
      cancelled = true;
    };
  }, [pool.id]);

  const release = async () => {
    setBusy(true);
    await onRelease(accounts.map(({ id }) => id));
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      title="Accounts using this pool"
      description={<><span data-i18n-skip>{pool.name}</span><span aria-hidden>. </span><span>A pool can be deleted once no account uses it.</span></>}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Close</Button>
          <Button onClick={release} loading={busy} disabled={!accounts?.length}>Connect them directly</Button>
        </>
      }
    >
      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      {!accounts && !error ? <div className="flex flex-col gap-3" role="status" aria-label="Loading accounts"><Skeleton className="h-9" /><Skeleton className="h-9" /></div> : null}
      {accounts?.length === 0 ? <p className="text-sm text-muted-foreground">No account uses this pool any more.</p> : null}
      {accounts?.length ? (
        <>
          <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {accounts.map((account) => (
              <li key={account.id}>
                <Link
                  href={shellPath(`/dashboard/providers/${encodeURIComponent(account.provider)}`)}
                  className="flex min-w-0 items-center gap-3 px-4 py-2.5 text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60"
                >
                  <ProviderIcon providerId={account.provider} alt="" size={24} className="size-6 shrink-0 rounded-sm object-contain" fallbackText={account.provider.slice(0, 2).toUpperCase()} />
                  <span className="min-w-0 flex-1" data-i18n-skip>
                    <span className="block truncate font-medium">{account.name || account.email || account.provider}</span>
                    <span className="block truncate text-muted-foreground">{providerLabel(account.provider)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">Connecting them directly means providers see this server&apos;s own address again.</p>
        </>
      ) : null}
    </Modal>
  );
}

PoolAccountsDialog.propTypes = {
  pool: PropTypes.object.isRequired,
  onRelease: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
