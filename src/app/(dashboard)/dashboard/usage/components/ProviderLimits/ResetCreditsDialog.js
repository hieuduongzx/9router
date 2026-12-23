"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import Modal from "@/shared/components/Modal";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { claudeGrantStatus, formatClaudeResetClears, formatCreditDate, formatTimeRemaining } from "./accounts";

const expiryOf = (credit) => (credit.expiresAt ? new Date(credit.expiresAt).getTime() : Number.POSITIVE_INFINITY);

function ClaudeGrants({ grants }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Reset</TableHead>
          <TableHead numeric>Left</TableHead>
          <TableHead className="max-sm:hidden">Refills</TableHead>
          <TableHead>Use by</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {grants.map((grant) => (
          <TableRow key={grant.id}>
            <TableCell className="whitespace-normal">
              <span className="block font-medium">{grant.label || grant.id}</span>
              <span className="block text-[13px] text-muted-foreground">{claudeGrantStatus(grant)}</span>
            </TableCell>
            <TableCell numeric>{grant.resetsLeft} / {grant.resetsTotal}</TableCell>
            <TableCell className="whitespace-normal max-sm:hidden">{formatClaudeResetClears(grant.clears)}</TableCell>
            <TableCell>
              <span className="block">{formatCreditDate(grant.endsAt)}</span>
              <span className="block text-[13px] text-muted-foreground">{formatTimeRemaining(grant.endsAt)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function CodexCredits({ credits }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Status</TableHead>
          <TableHead className="max-sm:hidden">Granted</TableHead>
          <TableHead>Expires</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {credits.map((credit, index) => (
          <TableRow key={`${credit.status}-${credit.expiresAt || index}`}>
            <TableCell className="font-medium first-letter:uppercase">{credit.status || "unknown"}</TableCell>
            <TableCell className="max-sm:hidden">{formatCreditDate(credit.grantedAt)}</TableCell>
            <TableCell>
              <span className="block">{formatCreditDate(credit.expiresAt)}</span>
              <span className="block text-[13px] text-muted-foreground">{formatTimeRemaining(credit.expiresAt)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * When an account's one-off limit resets run out. Claude's arrive with the usage
 * read (`resetCredits`); Codex's need their own request. Mounted while open.
 */
export default function ResetCreditsDialog({ connection, accountName, resetCredits, onClose }) {
  const isClaude = connection.provider === "claude";
  const [state, setState] = useState({ loading: !isClaude, error: null, credits: [] });

  useEffect(() => {
    if (isClaude) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/usage/${connection.id}/codex-reset-credits`, { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || result.message || "Failed to load Codex reset credits");
        const credits = Array.isArray(result.credits) ? [...result.credits] : [];
        credits.sort((a, b) => expiryOf(a) - expiryOf(b));
        if (!cancelled) setState({ loading: false, error: null, credits });
      } catch (error) {
        if (!cancelled) setState({ loading: false, error: error.message || "Failed to load Codex reset credits", credits: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connection.id, isClaude]);

  const grants = resetCredits?.grants || [];
  const empty = isClaude ? grants.length === 0 : state.credits.length === 0;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="2xl"
      title="Limit resets"
      description={<><span data-i18n-skip>{accountName}</span>. <span>Each reset refills the account once, before its normal date.</span></>}
      bodyClassName="px-0 pb-2"
    >
      {state.loading ? (
        <div className="flex flex-col gap-3 px-6 pb-4" role="status" aria-label="Loading limit resets">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : state.error ? (
        <div className="px-6 pb-4">
          <Alert variant="destructive"><AlertDescription>{state.error}</AlertDescription></Alert>
        </div>
      ) : empty ? (
        <EmptyState compact title="No limit resets on this account" description="The provider grants these from time to time. They show up here with their expiry date." />
      ) : isClaude ? (
        <>
          <ClaudeGrants grants={grants} />
          <p className="px-6 py-3 text-[13px] text-muted-foreground">
            <span>The weekly limit still resets on</span> <span>{formatCreditDate(resetCredits.weeklyResetsAt)}</span>
          </p>
        </>
      ) : (
        <CodexCredits credits={state.credits} />
      )}
    </Modal>
  );
}

ResetCreditsDialog.propTypes = {
  connection: PropTypes.object.isRequired,
  accountName: PropTypes.string,
  resetCredits: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};
