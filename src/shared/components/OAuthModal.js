"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "./Button";
import Input from "./Input";
import SegmentedControl from "./SegmentedControl";
import ConnectDialog, {
  ConnectError,
  ConnectFailure,
  ConnectFallback,
  ConnectNotice,
  ConnectStep,
  ConnectSteps,
  ConnectSuccess,
  ConnectWaiting,
  DeviceCode,
  SecretField,
  SignInLink,
} from "./ConnectDialog";
import { PASTE_TOKEN_PROVIDERS, PROXY_OAUTH_PROVIDERS, useOAuthFlow } from "./connect/useOAuthFlow";

const DEFAULT_PASTE = {
  label: "Address of that page",
  hint: "Copy the whole address from the browser's address bar, even if the page shows an error. It carries the approval.",
};

/** What the paste-back field accepts, where it is more than the callback address. */
const PASTE_COPY = {
  xai: {
    label: "Address of that page, or the code xAI shows",
    hint: "If xAI shows a code instead of leaving the page, paste the code.",
  },
  kimchi: {
    label: "Address of that page, or the token it shows",
    hint: "Copy the whole address from the browser's address bar, or the token on its own.",
  },
  "google-ai-plan": {
    label: "Address of that page, or the authorization code",
    hint: "Copy the whole address from the browser's address bar, or the code on its own.",
  },
};

function pastePlaceholder(provider, authData, placeholderUrl) {
  if (provider === "xai") return "http://127.0.0.1:56121/callback?code=...";
  if (provider === "kimchi") return placeholderUrl.replace("code=...", "token=...");
  if (provider === "google-ai-plan") return `${authData?.redirectUri || ""}?code=...&state=...`;
  if (PROXY_OAUTH_PROVIDERS.has(provider)) return "http://127.0.0.1:.../callback?...";
  if (authData?.redirectUri) return `${authData.redirectUri}?code=...`;
  return placeholderUrl;
}

/** Sign in to a provider with a browser window, a device code or a pasted token. */
export default function OAuthModal({ isOpen, provider, providerInfo, onSuccess, onClose, oauthMeta, idcConfig, reconnectConnectionId }) {
  const flow = useOAuthFlow({ isOpen, provider, onSuccess, onClose, oauthMeta, idcConfig, reconnectConnectionId });
  const { step, error, authData, deviceData } = flow;
  const [busy, setBusy] = useState(null); // null | "retry" | "submit"

  if (!provider || !providerInfo) return null;

  const name = provider === "xai" ? "Grok Build" : providerInfo.name;
  const pasteTokenConfig = PASTE_TOKEN_PROVIDERS[provider];
  const failed = step === "error" && busy !== "retry";
  const finished = step === "success";
  const pasteMode = Boolean(pasteTokenConfig) && flow.authMode === "paste-token";
  const paste = PASTE_COPY[provider] || DEFAULT_PASTE;

  const run = async (kind, action) => {
    setBusy(kind);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  };
  const submit = (event) => {
    event.preventDefault();
    run("submit", flow.submitManual);
  };
  const submitting = busy === "submit" || flow.manualSubmitting;
  const openPopup = () => window.open(authData?.authUrl, "oauth_popup", "width=600,height=700");

  const pasteBack = (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Input
        label={paste.label}
        value={flow.callbackUrl}
        onChange={(event) => flow.setCallbackUrl(event.target.value)}
        placeholder={pastePlaceholder(provider, authData, flow.placeholderUrl)}
        hint={paste.hint}
        inputClassName="font-mono text-[13px]"
        autoComplete="off"
        spellCheck={false}
      />
      {provider === "google-ai-plan" ? <ConnectError>{error}</ConnectError> : null}
      <Button type="submit" className="self-start" loading={submitting} disabled={!flow.callbackUrl.trim() || !authData}>
        <span>Connect</span>
      </Button>
    </form>
  );

  const renderBody = () => {
    if (finished) return <ConnectSuccess name={name} />;

    if (failed) return <ConnectFailure message={error} />;

    if (pasteMode) {
      return (
        <form id="connect-token" onSubmit={submit} className="flex flex-col gap-4">
          {flow.ideStatus && !flow.ideStatus.installed ? (
            <ConnectNotice tone={pasteTokenConfig.ideOptional ? "info" : "warning"}>
              <p>
                <span>{pasteTokenConfig.ideName}</span> <span>is not installed on this machine.</span>{" "}
                <span>
                  {pasteTokenConfig.ideOptional
                    ? "You can still copy the token from the website."
                    : "Install it to get a token, or sign in with the browser."}
                </span>
              </p>
            </ConnectNotice>
          ) : null}
          <SecretField
            label={pasteTokenConfig.label}
            hint={pasteTokenConfig.instructions}
            placeholder={pasteTokenConfig.placeholder}
            value={flow.pasteToken}
            onChange={(event) => flow.setPasteToken(event.target.value)}
          />
        </form>
      );
    }

    if (flow.isDeviceCode) {
      if (!deviceData || busy === "retry") return <ConnectWaiting>Asking the provider for a sign-in code</ConnectWaiting>;
      const loginUrl = deviceData.verification_uri_complete || deviceData.verification_uri || "";
      return (
        <>
          <ConnectSteps>
            <ConnectStep title="Open the sign-in page" hint="It should already be open in a new tab.">
              <SignInLink url={loginUrl} onOpen={() => window.open(loginUrl, "_blank", "noopener,noreferrer")} />
            </ConnectStep>
            <ConnectStep
              title={deviceData.user_code ? "Enter or confirm this code" : "Approve the request"}
              hint={deviceData.user_code ? "Only approve if the page shows the same code." : null}
            >
              {deviceData.user_code ? <DeviceCode code={deviceData.user_code} /> : null}
            </ConnectStep>
          </ConnectSteps>
          {flow.polling ? (
            <ConnectWaiting hint="This dialog updates by itself once you approve.">Waiting for your approval</ConnectWaiting>
          ) : null}
        </>
      );
    }

    if (!authData || busy === "retry") return <ConnectWaiting>Preparing the sign-in page</ConnectWaiting>;

    if (step === "input") {
      return (
        <ConnectSteps>
          <ConnectStep title="Approve access on the sign-in page" hint="If no window opened, your browser blocked it. Open it here.">
            <SignInLink url={authData.authUrl} onOpen={openPopup} />
          </ConnectStep>
          <ConnectStep title="Bring the result back" hint="After you approve, the browser may land on a page that does not load. That is expected.">
            {pasteBack}
          </ConnectStep>
        </ConnectSteps>
      );
    }

    return (
      <>
        <ConnectWaiting hint="This dialog updates by itself once you approve.">Waiting for your approval in the sign-in window</ConnectWaiting>
        <SignInLink url={authData.authUrl} onOpen={openPopup} openLabel="Reopen sign-in window" />
        <ConnectFallback>{pasteBack}</ConnectFallback>
      </>
    );
  };

  const cancel = <Button variant="outline" onClick={flow.close}>Cancel</Button>;
  let footer = cancel;
  if (finished) footer = <Button onClick={flow.close}>Done</Button>;
  else if (failed) footer = <>{cancel}<Button onClick={() => run("retry", flow.retry)}>Try again</Button></>;
  else if (pasteMode) {
    footer = (
      <>
        {cancel}
        <Button type="submit" form="connect-token" loading={submitting} disabled={!flow.pasteToken.trim()}>Connect</Button>
      </>
    );
  }

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={flow.close}
      providerId={provider}
      action={reconnectConnectionId ? "Reconnect" : "Connect"}
      name={name}
      description={
        reconnectConnectionId
          ? "Sign in again to renew this account. It stays in place and no new account is added."
          : "You approve access on the provider's own page. Router2k stores the access it grants, never your password."
      }
      footer={footer}
    >
      {pasteTokenConfig && !finished ? (
        <SegmentedControl
          ariaLabel="How to connect"
          className="self-start"
          value={flow.authMode}
          onChange={flow.chooseMode}
          options={[
            { value: "browser", label: "Sign in with browser" },
            { value: "paste-token", label: "Paste a token" },
          ]}
        />
      ) : null}
      {renderBody()}
    </ConnectDialog>
  );
}

OAuthModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  provider: PropTypes.string,
  providerInfo: PropTypes.shape({ name: PropTypes.string }),
  onSuccess: PropTypes.func,
  onClose: PropTypes.func.isRequired,
  /** Extra metadata passed to /authorize and /exchange (e.g. gitlab clientId/baseUrl) */
  oauthMeta: PropTypes.object,
  /** Optional Kiro IDC config for AWS IAM Identity Center device flow */
  idcConfig: PropTypes.shape({
    startUrl: PropTypes.string,
    region: PropTypes.string,
  }),
  /** When set, the OAuth result refreshes this existing connection instead of adding one */
  reconnectConnectionId: PropTypes.string,
};
