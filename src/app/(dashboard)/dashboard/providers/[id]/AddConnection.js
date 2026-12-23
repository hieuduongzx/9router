"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import {
  Button,
  ConfirmModal,
  CursorAuthModal,
  GitLabAuthModal,
  IFlowCookieModal,
  KiroOAuthWrapper,
  OAuthModal,
  XiaomiMimoAuthModal,
  ZedAuthModal,
} from "@/shared/components";
import MinimaxLeaseButton from "../components/MinimaxLeaseButton";
import WebLoginButton, { WEB_LOGIN_PROVIDERS } from "../components/WebLoginButton";
import AddApiKeyModal from "./AddApiKeyModal";
import BulkImportModal, { BULK_IMPORT_PROVIDERS } from "./BulkImportModal";

const DESKTOP_LEASE_PROVIDERS = new Set(["minimax-code", "minimax-code-global"]);
const RISK_ACCEPTED_KEY = "ag_risk_confirmed";

function SignInModal({ providerId, info, isOpen, reconnectConnectionId, onSuccess, onClose }) {
  const props = { isOpen, onSuccess, onClose };
  if (providerId === "kiro") return <KiroOAuthWrapper {...props} providerInfo={info} />;
  if (providerId === "cursor") return <CursorAuthModal {...props} />;
  if (providerId === "zed") return <ZedAuthModal {...props} providerInfo={info} />;
  if (providerId === "gitlab") return <GitLabAuthModal {...props} providerInfo={info} />;
  return <OAuthModal {...props} provider={providerId} providerInfo={info} reconnectConnectionId={reconnectConnectionId} />;
}

SignInModal.propTypes = {
  providerId: PropTypes.string.isRequired,
  info: PropTypes.object,
  isOpen: PropTypes.bool.isRequired,
  reconnectConnectionId: PropTypes.string,
  onSuccess: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

/**
 * Every way to add a connection to one provider, with the dialogs behind them. Keep it mounted
 * in one place: moving it when the first connection arrives would drop an open dialog.
 */
export default function AddConnection({ provider, traits, reconnecting, onReconnectEnd }) {
  const { providerId, connections, proxyPools, reload } = provider;
  const { info, isCompatible, isAnthropic, isOAuth, hasDualAuth } = traits;
  const [dialog, setDialog] = useState(null); // key | oauth | xiaomi | cookie | bulk | risk

  const close = () => {
    setDialog(null);
    if (reconnecting) onReconnectEnd?.();
  };
  const finish = () => {
    reload();
    close();
  };

  const startSignIn = () => {
    if (providerId === "antigravity" && window.localStorage.getItem(RISK_ACCEPTED_KEY) !== "true") {
      setDialog("risk");
      return;
    }
    // The Xiaomi desktop app's own sign-in is tried first; its dialog offers OAuth as well.
    setDialog(providerId === "xiaomi-mimo" ? "xiaomi" : "oauth");
  };

  const acceptRisk = () => {
    window.localStorage.setItem(RISK_ACCEPTED_KEY, "true");
    setDialog("oauth");
  };

  return (
    <>
      {BULK_IMPORT_PROVIDERS.has(providerId) ? (
        <Button size="sm" variant="ghost" onClick={() => setDialog("bulk")}>Add several</Button>
      ) : null}
      {providerId === "iflow" ? <Button size="sm" variant="outline" icon="cookie" onClick={() => setDialog("cookie")}>Use a cookie</Button> : null}
      {WEB_LOGIN_PROVIDERS.has(providerId) ? <WebLoginButton providerId={providerId} onConnected={reload} /> : null}
      {DESKTOP_LEASE_PROVIDERS.has(providerId) ? <MinimaxLeaseButton providerId={providerId} onConnected={reload} /> : null}
      {hasDualAuth ? (
        <>
          <Button size="sm" variant="outline" icon="login" onClick={startSignIn}>{traits.oauthLabel}</Button>
          <Button size="sm" icon="add" onClick={() => setDialog("key")}>{traits.apiKeyLabel}</Button>
        </>
      ) : (
        <Button size="sm" icon="add" onClick={isOAuth ? startSignIn : () => setDialog("key")}>
          {isCompatible ? "Add API key" : "Add connection"}
        </Button>
      )}

      {isOAuth ? (
        <SignInModal
          providerId={providerId}
          info={info}
          isOpen={dialog === "oauth" || Boolean(reconnecting)}
          reconnectConnectionId={reconnecting?.id || null}
          onSuccess={finish}
          onClose={close}
        />
      ) : null}
      {providerId === "xiaomi-mimo" ? <XiaomiMimoAuthModal isOpen={dialog === "xiaomi"} onSuccess={finish} onClose={close} /> : null}
      {providerId === "iflow" ? <IFlowCookieModal isOpen={dialog === "cookie"} onSuccess={finish} onClose={close} /> : null}
      {dialog === "bulk" ? <BulkImportModal providerId={providerId} onImported={reload} onClose={close} /> : null}
      {dialog === "key" ? (
        <AddApiKeyModal
          provider={providerId}
          providerName={info?.name}
          isCompatible={isCompatible}
          isAnthropic={isAnthropic}
          authType={info?.authType}
          authHint={info?.authHint}
          website={info?.website}
          proxyPools={proxyPools}
          existingNames={connections.map((connection) => connection.name).filter(Boolean)}
          connectionCount={connections.length}
          onSave={async (data) => { await provider.create(data); close(); }}
          onBulkDone={reload}
          onClose={close}
        />
      ) : null}
      <ConfirmModal
        isOpen={dialog === "risk"}
        onClose={close}
        onConfirm={acceptRisk}
        title={`Before you connect ${info?.name || "this provider"}`}
        message={info?.deprecationNotice}
        confirmText="Continue"
        variant="primary"
      />
    </>
  );
}

AddConnection.propTypes = {
  /** Result of useProviderConnections */
  provider: PropTypes.object.isRequired,
  /** Result of getProviderTraits */
  traits: PropTypes.object.isRequired,
  reconnecting: PropTypes.object,
  onReconnectEnd: PropTypes.func,
};
