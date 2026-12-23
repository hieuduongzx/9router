"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import PropTypes from "prop-types";

import Badge from "@/shared/components/Badge";
import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { ConfirmModal } from "@/shared/components/Modal";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import SamlGuide from "./SamlGuide";
import { RiskNote, SettingGroup, SettingRow, StatusLine } from "./SettingRow";
import { DEFAULT_ENTITY_ID, normalizeMode, useSsoForms } from "./useSsoForms";

const PROTOCOLS = [
  { value: "saml", label: "SAML 2.0" },
  { value: "oidc", label: "OIDC" },
];
const MODES = [
  { value: "password", title: "Password only", detail: "Single sign-on stays off. You can still fill in and test the settings below." },
  { value: "both", title: "Password or single sign-on", detail: "The sign-in page offers both. Safest while you are setting it up." },
  { value: "sso", title: "Single sign-on only", detail: "Passwords and registration stop working. If the identity provider is down, nobody can sign in." },
];
const noop = () => () => {};
const useOrigin = () => useSyncExternalStore(noop, () => window.location.origin, () => "");

/** A value the administrator pastes into their identity provider. */
function CopyValue({ label, value, copied, onCopy, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-[13px] text-muted-foreground">{label}</p>
        <code className="mt-0.5 block break-all font-mono text-[13px]">{value}</code>
      </div>
      <span className="flex items-center gap-2">
        {action}
        <Button type="button" variant="outline" size="sm" icon={copied === label ? "check" : "content_copy"} onClick={() => onCopy(value, label)} aria-label={`Copy ${label}`}>
          {copied === label ? "Copied" : "Copy"}
        </Button>
      </span>
    </div>
  );
}

CopyValue.propTypes = { label: PropTypes.string, value: PropTypes.string, copied: PropTypes.string, onCopy: PropTypes.func, action: PropTypes.node };

export default function SsoSection({ settings, save }) {
  const forms = useSsoForms({ settings, save });
  const { protocol, mode, busy } = forms;
  const origin = useOrigin();
  const { copied, copy } = useCopyToClipboard();
  const metadataRef = useRef(null);
  const certRef = useRef(null);
  const certId = useId();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const savedMode = normalizeMode(settings.authMode);
  const savedProtocol = settings.ssoType === "saml" || settings.authMode === "saml" ? "SAML 2.0" : "OIDC";
  const acsUrl = `${origin}/api/auth/saml/acs`;
  const metadataUrl = `${origin}/api/auth/saml/metadata`;
  const redirectUri = `${origin}/api/auth/oidc/callback`;
  const entityId = forms.saml.samlIssuer || DEFAULT_ENTITY_ID;
  const locked = Boolean(busy);

  const requestSave = (event) => {
    event.preventDefault();
    const problem = forms.missing();
    if (problem) {
      forms.setStatus({ type: "error", message: problem });
      return;
    }
    if (mode === "sso" && savedMode !== "sso") setConfirmOpen(true);
    else forms.submit();
  };

  const pickFile = (handler) => (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) handler(file);
  };

  return (
    <form onSubmit={requestSave} className="flex flex-col gap-8">
      <SettingGroup>
        <SettingRow
          title="In use now"
          description={
            savedMode === "password" ? "People sign in with a username or email and a password."
              : savedMode === "both" ? "People can use a password or single sign-on."
                : "Password sign-in is off until you change this."
          }
        >
          <Badge>{savedMode === "password" ? "Password" : savedProtocol}</Badge>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="How people sign in">
        <fieldset disabled={locked}>
          <legend className="sr-only">How people sign in</legend>
          <div className="divide-y divide-border">
            {MODES.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-start gap-3 px-5 py-4 sm:px-6">
                <input
                  type="radio"
                  name="sso-mode"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => forms.setMode(option.value)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{option.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{option.detail}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </SettingGroup>

      <SettingGroup title="Identity provider">
        <SettingRow title="Protocol" description="Use the one your identity provider supports." stack>
          <SegmentedControl ariaLabel="Single sign-on protocol" options={PROTOCOLS} value={protocol} onChange={forms.setProtocol} />
        </SettingRow>

        {protocol === "saml" ? (
          <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
            <SamlGuide acsUrl={acsUrl} entityId={entityId} />
            <div className="divide-y divide-border border-y border-border">
              <CopyValue label="ACS URL" value={acsUrl} copied={copied} onCopy={copy} />
              <CopyValue
                label="Service provider metadata"
                value={metadataUrl}
                copied={copied}
                onCopy={copy}
                action={
                  <a
                    href={metadataUrl}
                    download="Router2k-sp-metadata.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-sm px-1 text-[13px] font-semibold underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
                  >
                    Download
                  </a>
                }
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 max-w-[44ch] text-sm text-muted-foreground">Have a metadata file from your provider? It fills in the sign-on URL and certificate.</p>
              <Button type="button" variant="outline" icon="upload" disabled={locked} onClick={() => metadataRef.current?.click()}>Import metadata</Button>
              <input ref={metadataRef} type="file" accept=".xml,application/xml,text/xml" className="hidden" aria-label="Metadata file" onChange={pickFile(forms.importMetadata)} />
            </div>
            <Input label="Sign-on URL" placeholder="https://idp.example.com/app/saml/sso" inputClassName="font-mono" value={forms.saml.samlEntryPoint} onChange={forms.setSamlField("samlEntryPoint")} disabled={locked} />
            <Input label="Entity ID or audience" placeholder={DEFAULT_ENTITY_ID} inputClassName="font-mono" hint="Must match what you entered at the identity provider." value={forms.saml.samlIssuer} onChange={forms.setSamlField("samlIssuer")} disabled={locked} />
            <div className="flex flex-col gap-2">
              <div className="flex items-end justify-between gap-3">
                <Label htmlFor={certId}>X.509 certificate</Label>
                <Button type="button" variant="outline" size="sm" icon="upload" disabled={locked} onClick={() => certRef.current?.click()}>Load file</Button>
                <input ref={certRef} type="file" accept=".crt,.pem,.cer,text/plain" className="hidden" aria-label="Certificate file" onChange={pickFile(forms.importCertificate)} />
              </div>
              <Textarea
                id={certId}
                rows={5}
                placeholder={"-----BEGIN CERTIFICATE-----\nMIIC...\n-----END CERTIFICATE-----"}
                value={forms.saml.samlCert}
                onChange={forms.setSamlField("samlCert")}
                disabled={locked}
                aria-describedby={`${certId}-hint`}
                className="font-mono text-[13px]"
              />
              <p id={`${certId}-hint`} className="text-xs text-muted-foreground">PEM block or plain Base64.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Email attribute" placeholder="email" inputClassName="font-mono" value={forms.saml.samlAttributeEmail} onChange={forms.setSamlField("samlAttributeEmail")} disabled={locked} />
              <Input label="Display name attribute" placeholder="name" inputClassName="font-mono" value={forms.saml.samlAttributeName} onChange={forms.setSamlField("samlAttributeName")} disabled={locked} />
            </div>
            <Input label="Text on the sign-in button" placeholder="Sign in with SAML SSO" value={forms.saml.samlLoginLabel} onChange={forms.setSamlField("samlLoginLabel")} disabled={locked} />
          </div>
        ) : (
          <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
            <div className="border-y border-border">
              <CopyValue label="Redirect URI" value={redirectUri} copied={copied} onCopy={copy} />
            </div>
            <Input label="Issuer URL" placeholder="https://auth.example.com/application/o/router2k/" inputClassName="font-mono" value={forms.oidc.oidcIssuerUrl} onChange={forms.setOidcField("oidcIssuerUrl")} disabled={locked} />
            <Input label="Client ID" placeholder="router2k-dashboard" inputClassName="font-mono" value={forms.oidc.oidcClientId} onChange={forms.setOidcField("oidcClientId")} disabled={locked} />
            <Input
              label="Client secret"
              type="password"
              autoComplete="off"
              placeholder={settings.oidcConfigured ? "Leave empty to keep the saved secret" : ""}
              hint="Can't be read back after you save it."
              value={forms.secret}
              onChange={(event) => forms.setSecret(event.target.value)}
              disabled={locked}
            />
            <Input label="Scopes" placeholder="openid profile email" inputClassName="font-mono" value={forms.oidc.oidcScopes} onChange={forms.setOidcField("oidcScopes")} disabled={locked} />
            <Input label="Text on the sign-in button" placeholder="Sign in with OIDC" value={forms.oidc.oidcLoginLabel} onChange={forms.setOidcField("oidcLoginLabel")} disabled={locked} />
          </div>
        )}

        <div className="flex flex-col gap-3 px-5 py-4 sm:px-6">
          {mode === "sso" ? <RiskNote>Test the connection, and sign in with it once while passwords still work.</RiskNote> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" loading={busy === "save"} disabled={locked}>Save single sign-on</Button>
            <Button type="button" variant="outline" loading={busy === "test"} disabled={locked} onClick={forms.test}>
              {protocol === "saml" ? "Test settings" : "Save fields and test"}
            </Button>
          </div>
          <StatusLine status={forms.status} />
        </div>
      </SettingGroup>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          forms.submit();
        }}
        title="Turn off password sign-in?"
        message="Everyone, including you, will have to sign in through the identity provider. If it is set up wrong, nobody can get back in from the sign-in page."
        confirmText="Use single sign-on only"
      />
    </form>
  );
}
