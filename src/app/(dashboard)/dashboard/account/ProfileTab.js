"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { Check, Copy } from "lucide-react";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { fetchJson, formatCompact, formatDate, formatUsd } from "../components/format";
import FormStatus from "./FormStatus";

function Fact({ label, children }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-2">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}
Fact.propTypes = { label: PropTypes.string.isRequired, children: PropTypes.node };

const FACT_LINK = "rounded-sm underline underline-offset-4 outline-none hover:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60";

export default function ProfileTab({ account, isSso, onUserChange }) {
  const user = account.user;
  const shellPath = useShellPath();
  const { copied, copy } = useCopyToClipboard();
  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState({ loading: true, keys: null, usage: null });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.allSettled([
      fetchJson("/api/keys", { signal }),
      fetchJson("/api/usage/stats?period=30d&apiKeyId=all", { signal }),
    ]).then(([keys, usage]) => {
      if (signal.aborted) return;
      setSummary({
        loading: false,
        keys: keys.status === "fulfilled" ? keys.value.keys || [] : null,
        usage: usage.status === "fulfilled" ? usage.value : null,
      });
    });
    return () => controller.abort();
  }, []);

  const shownEmail = (isSso ? account.oidcEmail || account.samlEmail : "") || user?.email || "";
  const shownName = (isSso ? account.oidcName || account.samlName : "") || user?.username || account.displayName || "";
  const dirty = Boolean(user) && (username !== user.username || email !== user.email);

  const submit = async (event) => {
    event.preventDefault();
    if (!dirty || saving) return;
    setSaving(true);
    setStatus(null);
    try {
      const data = await fetchJson("/api/account/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, currentPassword: password }),
      });
      setUsername(data.user.username);
      setEmail(data.user.email);
      setPassword("");
      onUserChange(data.user);
      setStatus({ type: "success", message: "Profile saved." });
      window.dispatchEvent(new CustomEvent("account-profile-updated"));
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setUsername(user.username);
    setEmail(user.email);
    setPassword("");
    setStatus(null);
  };

  const { loading, keys, usage } = summary;
  const pending = <Skeleton className="ml-auto h-4 w-20" />;

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <section aria-labelledby="identity" className="rounded-xl border bg-card p-5 sm:p-6">
        <h2 id="identity" className="text-base font-semibold">Name and email</h2>
        {isSso || !user ? (
          <p className="mt-2 max-w-[60ch] text-sm text-muted-foreground">
            {isSso
              ? "You sign in through your identity provider, so your name and email are changed there."
              : "This session is not tied to an account, so there is nothing to edit."}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-5 flex max-w-xl flex-col gap-5">
            <Input label="Username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
            <Input label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            {dirty ? (
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                hint="Needed to change your name or email."
                required
              />
            ) : null}
            <FormStatus status={status} />
            <div className="flex gap-2">
              <Button type="submit" loading={saving} disabled={!dirty || !password}>Save profile</Button>
              {dirty ? <Button type="button" variant="ghost" onClick={reset} disabled={saving}>Discard</Button> : null}
            </div>
          </form>
        )}
      </section>

      <section aria-labelledby="account-facts" className="rounded-xl border bg-card p-5 sm:p-6">
        <h2 id="account-facts" className="text-base font-semibold">This account</h2>
        <dl className="mt-3 divide-y text-sm">
          <Fact label="Signed in as"><span className="block truncate" data-i18n-skip="true">{shownName}</span></Fact>
          {shownEmail ? (
            <Fact label="Email">
              <span className="flex min-w-0 items-center justify-end gap-1">
                <span className="truncate" data-i18n-skip="true">{shownEmail}</span>
                <Button variant="ghost" size="icon" className="-my-1.5 -mr-2 size-8" onClick={() => copy(shownEmail)} aria-label="Copy email" title="Copy email">
                  {copied ? <Check /> : <Copy />}
                </Button>
              </span>
            </Fact>
          ) : null}
          <Fact label="Role">{(user?.role || account.role) === "admin" ? "Administrator" : "Member"}</Fact>
          {user?.createdAt ? <Fact label="Created">{formatDate(user.createdAt)}</Fact> : null}
          <Fact label="Keys">
            {loading ? pending : keys ? (
              <Link href={shellPath("/dashboard/api-keys")} className={FACT_LINK}>
                {keys.filter((key) => key.isActive !== false).length} <span>of</span> {keys.length} <span>on</span>
              </Link>
            ) : "—"}
          </Fact>
          <Fact label="Tokens, last 30 days">
            {loading ? pending : usage ? formatCompact((usage.totalPromptTokens || 0) + (usage.totalCompletionTokens || 0)) : "—"}
          </Fact>
          <Fact label="Spend, last 30 days">
            {loading ? pending : usage ? (
              <Link href={shellPath("/dashboard/usage")} className={FACT_LINK}>{formatUsd(usage.totalCost)}</Link>
            ) : "—"}
          </Fact>
        </dl>
      </section>
    </div>
  );
}

ProfileTab.propTypes = {
  account: PropTypes.object.isRequired,
  isSso: PropTypes.bool.isRequired,
  onUserChange: PropTypes.func.isRequired,
};
