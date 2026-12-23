"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";

import Badge from "@/shared/components/Badge";
import { ConfirmModal } from "@/shared/components/Modal";
import { Button } from "@/shared/components/ui/button";
import { useShellPath } from "@/shared/hooks/useShellPath";
import PasswordForm from "./PasswordForm";
import { NumberSetting, RiskNote, SettingGroup, SettingRow, ToggleSetting } from "./SettingRow";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const noop = () => () => {};
const useHostname = () => useSyncExternalStore(noop, () => window.location.hostname, () => "localhost");

export default function SecuritySection({ settings, change, save }) {
  const shellPath = useShellPath();
  const hostname = useHostname();
  const remote = !LOCAL_HOSTS.includes(hostname);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const requireLogin = settings.requireLogin !== false;

  const turnLoginOff = async () => {
    setSaving(true);
    await change({ requireLogin: false }, "Sign-in is no longer required");
    setSaving(false);
    setConfirmOpen(false);
  };

  return (
    <>
      <SettingGroup title="Access">
        <ToggleSetting
          title="Require sign-in"
          description="People need an account or your identity provider to open the dashboard."
          checked={requireLogin}
          onChange={(next) => (next ? change({ requireLogin: true }, "Sign-in is required") : setConfirmOpen(true))}
          note={
            <RiskNote tone={requireLogin ? "warning" : "destructive"}>
              If this is off, anyone who can reach this address can open the dashboard without an account. Admin pages, balances and keys still need a sign-in.
            </RiskNote>
          }
        />
        <SettingRow
          title="Administrator password"
          description="At least one active administrator must have chosen their own password."
          note={
            settings.hasSecureAdminAccount === false ? (
              <RiskNote tone="destructive">
                Every administrator still has a default or temporary password. Whoever knows it controls this server. Change it before you share the address.
              </RiskNote>
            ) : null
          }
        >
          {settings.hasSecureAdminAccount === false ? <Badge variant="error" dot>At risk</Badge> : <Badge variant="success" dot>Changed</Badge>}
        </SettingRow>
        <SettingRow
          title="API key on every request"
          description="Calls to /v1 without a valid key are refused. This can't be turned off, because every request is billed to the account that owns the key."
        >
          <Badge variant="success" dot>Always on</Badge>
        </SettingRow>
        <SettingRow
          title="Remote access"
          description={
            remote ? (
              <>You opened this page at <code className="break-all font-mono text-[13px] text-foreground">{hostname}</code>, so other machines may be able to as well.</>
            ) : (
              "You opened this page on the machine that runs the server."
            )
          }
          note={
            <RiskNote>
              Anyone who can reach the address can try to sign in. Put it behind HTTPS. Which addresses the server listens on is set by HOSTNAME and PORT when it starts, so changing them needs a restart.
            </RiskNote>
          }
        >
          {remote ? <Badge variant="warning" dot>Remote</Badge> : <Badge>Local</Badge>}
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="New accounts">
        <ToggleSetting
          title="Open registration"
          description="Visitors can create their own account from the sign-in page. Administrators can always create accounts."
          checked={settings.registrationEnabled !== false}
          onChange={(next) => change({ registrationEnabled: next }, next ? "Registration is open" : "Registration is closed")}
          note={
            settings.registrationEnabled !== false && Number(settings.signupCreditCents) > 0 ? (
              <RiskNote>Every new sign-up gets starting credit, so one person can collect it with several addresses.</RiskNote>
            ) : null
          }
        />
        <NumberSetting
          title="Starting credit"
          description="Added to the balance when someone registers. Use 0 for none."
          prefix="$"
          unit="USD"
          step={0.01}
          max={1000000}
          value={(Number(settings.signupCreditCents) || 0) / 100}
          onCommit={(dollars) => change({ signupCreditCents: Math.round(dollars * 100) }, "Starting credit saved")}
        />
        <SettingRow title="Accounts" description="Roles, suspension, balances and password resets.">
          <Button asChild variant="outline">
            <Link href={shellPath("/dashboard/users")}>Open accounts</Link>
          </Button>
        </SettingRow>
      </SettingGroup>

      {settings.currentUser ? <PasswordForm save={save} username={settings.currentUser.username} /> : null}

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={turnLoginOff}
        title="Stop requiring sign-in?"
        message="Anyone who can reach this address can open the dashboard without an account. Admin pages, balances and keys still need a sign-in, so you can turn this back on here."
        confirmText="Stop requiring sign-in"
        loading={saving}
      />
    </>
  );
}
