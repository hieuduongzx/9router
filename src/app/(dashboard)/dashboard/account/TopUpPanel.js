"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { Check, CircleCheck, Copy, ExternalLink, LoaderCircle } from "lucide-react";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button as UIButton } from "@/shared/components/ui/button";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { fetchJson, formatCents } from "../components/format";

const PRESETS_USD = ["5", "10", "20", "50"];
const POLL_MS = 2000;
const POLL_ATTEMPTS = 150;
const VND = new Intl.NumberFormat("vi-VN");

export const formatVnd = (value) => `${VND.format(Number(value) || 0)} VND`;

/** Dollars as whole cents, or null while the text isn't a valid amount. */
function parseCents(text) {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 ? cents : null;
}

/**
 * Follow one top-up until it settles. "stale" means nothing arrived while we
 * were checking; the transfer can still be credited later.
 */
function useTopupStatus(invoice, onPaid) {
  const [state, setState] = useState("waiting");
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!invoice) return undefined;
    const controller = new AbortController();
    let timer = null;
    let attempts = 0;
    const check = async () => {
      const data = await fetchJson(`/api/account/topup/${encodeURIComponent(invoice)}`, { signal: controller.signal }).catch(() => null);
      if (controller.signal.aborted) return;
      const status = data?.topup?.status;
      if (status === "paid") {
        onPaid(data.topup);
        return;
      }
      if (status === "failed" || status === "cancelled") {
        setState("failed");
        return;
      }
      attempts += 1;
      if (attempts < POLL_ATTEMPTS) timer = setTimeout(check, POLL_MS);
      else setState("stale");
    };
    check();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [invoice, onPaid, round]);

  const recheck = () => {
    setState("waiting");
    setRound((current) => current + 1);
  };
  return { state, recheck };
}

function Detail({ label, value, copyValue, copied, onCopy }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="break-words font-semibold" data-i18n-skip="true">{value}</dd>
      </div>
      {copyValue ? (
        <Button variant="ghost" size="icon" onClick={() => onCopy(copyValue, label)} aria-label={`Copy ${label.toLowerCase()}`} title="Copy">
          {copied === label ? <Check /> : <Copy />}
        </Button>
      ) : null}
    </div>
  );
}
Detail.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string,
  copyValue: PropTypes.string,
  copied: PropTypes.string,
  onCopy: PropTypes.func.isRequired,
};

function Payment({ payment, onPaid, onLeave }) {
  const { state, recheck } = useTopupStatus(payment.transferContent, onPaid);
  const { copied, copy } = useCopyToClipboard();
  const [qrFailed, setQrFailed] = useState(false);

  if (state === "failed") {
    return (
      <Alert variant="destructive">
        <AlertTitle>This top-up was not completed</AlertTitle>
        <AlertDescription>
          <p>Nothing was added to your balance. If money left your bank account, send the administrator this code:</p>
          <code className="font-mono font-semibold" data-i18n-skip="true">{payment.transferContent}</code>
          <Button variant="outline" size="sm" className="mt-2" onClick={onLeave}>Start again</Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-6 sm:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2 sm:items-stretch">
          {/* White in both themes: a QR code needs its quiet zone to scan. */}
          <div className="flex aspect-square w-60 max-w-full items-center justify-center overflow-hidden rounded-lg border bg-white p-2">
            {qrFailed ? (
              <p className="px-4 text-center text-sm text-black">The QR image did not load. Type in the details instead.</p>
            ) : (
              <img src={payment.qrUrl} alt="Bank transfer QR code" width="240" height="240" className="size-full object-contain" onError={() => setQrFailed(true)} />
            )}
          </div>
          {qrFailed ? null : (
            <UIButton asChild variant="ghost" size="sm">
              <a href={payment.qrUrl} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden />
                <span>Open QR image</span>
              </a>
            </UIButton>
          )}
        </div>
        <dl className="divide-y text-sm">
          <Detail label="Amount" value={formatVnd(payment.amountVnd)} copyValue={String(payment.amountVnd)} copied={copied} onCopy={copy} />
          <Detail label="Transfer message" value={payment.transferContent} copyValue={payment.transferContent} copied={copied} onCopy={copy} />
          <Detail label="Account number" value={payment.bankAccount} copyValue={payment.bankAccount} copied={copied} onCopy={copy} />
          <Detail label="Account name" value={payment.accountName} onCopy={copy} />
          <Detail label="Bank" value={payment.bankCode} onCopy={copy} />
        </dl>
      </div>
      <p className="text-sm text-muted-foreground">Keep the amount and the message exactly as shown. They are how the transfer finds your account.</p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        {state === "stale" ? (
          <p role="status" className="text-sm">No transfer seen yet. It is added on its own when it arrives, even after you leave.</p>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm font-medium">
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Waiting for your transfer
          </p>
        )}
        <div className="flex gap-2">
          {state === "stale" ? <Button variant="outline" size="sm" onClick={recheck}>Check again</Button> : null}
          <Button variant="ghost" size="sm" onClick={onLeave}>Choose another amount</Button>
        </div>
      </div>
    </div>
  );
}
Payment.propTypes = {
  payment: PropTypes.object.isRequired,
  onPaid: PropTypes.func.isRequired,
  onLeave: PropTypes.func.isRequired,
};

function AmountForm({ vndPerUsd, onCreated }) {
  const [amount, setAmount] = useState("10");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const cents = parseCents(amount);
  const edit = (value) => {
    setAmount(value);
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!cents || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const data = await fetchJson("/api/account/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountUsd: amount.trim() }),
      });
      onCreated(data);
    } catch (reason) {
      setError(reason.message || "The top-up was not created. Try again.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-5">
      <div role="group" aria-label="Common amounts" className="grid grid-cols-4 gap-2">
        {PRESETS_USD.map((preset) => (
          <Button
            key={preset}
            type="button"
            variant={amount === preset ? "secondary" : "outline"}
            className={amount === preset ? "border border-foreground" : undefined}
            aria-pressed={amount === preset}
            onClick={() => edit(preset)}
          >
            ${preset}
          </Button>
        ))}
      </div>
      <Input
        label="Amount in US dollars"
        inputMode="decimal"
        autoComplete="off"
        icon="attach_money"
        value={amount}
        onChange={(event) => edit(event.target.value)}
        error={error || (amount.trim() && !cents ? "Enter an amount such as 10 or 12.50." : "")}
        required
      />
      <dl className="flex items-baseline justify-between gap-3 border-t pt-4 text-sm">
        <dt className="text-muted-foreground">You transfer</dt>
        <dd className="text-right">
          <span className="font-display block text-xl">{cents ? formatVnd((cents * vndPerUsd) / 100) : "—"}</span>
          <span className="block text-sm text-muted-foreground">$1 = {formatVnd(vndPerUsd)}</span>
        </dd>
      </dl>
      <Button type="submit" className="self-start" loading={submitting} disabled={!cents}>Show payment details</Button>
    </form>
  );
}
AmountForm.propTypes = { vndPerUsd: PropTypes.number.isRequired, onCreated: PropTypes.func.isRequired };

/** Add credit by bank transfer: amount, then QR and details, then the result. */
export default function TopUpPanel({ sepay, payment, onPaymentChange, onSettled, isAdmin }) {
  const [paid, setPaid] = useState(null);

  const handlePaid = useCallback((topup) => {
    setPaid(topup);
    onPaymentChange(null);
    onSettled();
  }, [onPaymentChange, onSettled]);

  let body;
  if (payment) {
    body = <Payment key={payment.transferContent} payment={payment} onPaid={handlePaid} onLeave={() => onPaymentChange(null)} />;
  } else if (paid) {
    body = (
      <div role="status" className="flex flex-col items-start gap-1">
        <CircleCheck aria-hidden className="size-6 text-success" />
        <p className="mt-2 text-lg font-semibold">
          {formatCents(paid.creditCents)} <span>added</span>
        </p>
        <p className="text-sm text-muted-foreground">Your transfer arrived and the balance is ready to use.</p>
        <Button variant="outline" className="mt-4" onClick={() => setPaid(null)}>Add more</Button>
      </div>
    );
  } else if (sepay?.enabled) {
    body = (
      <AmountForm
        vndPerUsd={sepay.vndPerUsd}
        onCreated={(data) => {
          onPaymentChange(data.payment);
          onSettled();
        }}
      />
    );
  } else {
    body = (
      <>
        <p className="max-w-[60ch] text-sm text-muted-foreground">
          {isAdmin
            ? "Bank transfers are off because the SEPAY_* environment variables are not set on this server. Until then, add credit to an account from Accounts."
            : "Bank transfers are not set up on this server. Ask the administrator to add credit to your account."}
        </p>
        {isAdmin ? <UIButton asChild variant="outline" className="mt-4"><Link href="/admin/users">Open Accounts</Link></UIButton> : null}
      </>
    );
  }

  return (
    <section aria-labelledby="add-credit" className="min-w-0 rounded-lg border bg-card p-5 sm:p-6">
      <h2 id="add-credit" className="text-base font-semibold">Add credit</h2>
      {sepay?.enabled && !payment && !paid ? (
        <p className="mb-5 mt-1 text-sm text-muted-foreground">Pay by transfer from a Vietnamese bank account. Credit arrives shortly after the money does.</p>
      ) : (
        <div className="h-3" />
      )}
      {body}
    </section>
  );
}

TopUpPanel.propTypes = {
  sepay: PropTypes.shape({ enabled: PropTypes.bool, vndPerUsd: PropTypes.number }),
  payment: PropTypes.object,
  onPaymentChange: PropTypes.func.isRequired,
  onSettled: PropTypes.func.isRequired,
  isAdmin: PropTypes.bool,
};
