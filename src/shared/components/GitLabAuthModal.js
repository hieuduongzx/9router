"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import Button from "./Button";
import Input from "./Input";
import OAuthModal from "./OAuthModal";
import ConnectDialog, { ConnectError, ConnectStep, ConnectSteps, MethodList, SecretField } from "./ConnectDialog";

const GITLAB_COM = "https://gitlab.com";

function getRedirectUri() {
  if (typeof window === "undefined") return "http://localhost/callback";
  const port = window.location.port || (window.location.protocol === "https:" ? "443" : "80");
  return `http://localhost:${port}/callback`;
}

/**
 * GitLab Duo Authentication Modal
 * Supports two modes:
 * - OAuth (PKCE): requires OAuth App Client ID (and optional Client Secret)
 * - PAT: requires Personal Access Token
 */
export default function GitLabAuthModal({ isOpen, providerInfo, onSuccess, onClose }) {
  const [mode, setMode] = useState(null); // null | "oauth" | "pat"
  const [baseUrl, setBaseUrl] = useState(GITLAB_COM);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [pat, setPat] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showOAuth, setShowOAuth] = useState(false);
  const [oauthMeta, setOauthMeta] = useState(null);

  const reset = () => {
    setMode(null);
    setBaseUrl(GITLAB_COM);
    setClientId("");
    setClientSecret("");
    setPat("");
    setError(null);
    setLoading(false);
    setShowOAuth(false);
    setOauthMeta(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleOAuthStart = () => {
    if (!clientId.trim()) {
      setError("Client ID is required");
      return;
    }
    setError(null);
    setOauthMeta({ baseUrl: baseUrl.trim() || GITLAB_COM, clientId: clientId.trim(), clientSecret: clientSecret.trim() });
    setShowOAuth(true);
  };

  const handlePATSubmit = async () => {
    if (!pat.trim()) {
      setError("Personal Access Token is required");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/oauth/gitlab/pat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pat.trim(), baseUrl: baseUrl.trim() || GITLAB_COM }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      onSuccess?.();
      handleClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  // Sub-modal for OAuth PKCE flow
  if (showOAuth && oauthMeta) {
    return (
      <OAuthModal
        isOpen
        provider="gitlab"
        providerInfo={providerInfo}
        oauthMeta={oauthMeta}
        onSuccess={() => { onSuccess?.(); handleClose(); }}
        onClose={() => { setShowOAuth(false); setOauthMeta(null); }}
      />
    );
  }

  const gitlabUrl = baseUrl.trim() || GITLAB_COM;
  const back = () => {
    setMode(null);
    setError(null);
  };
  const baseUrlField = (
    <Input
      label="GitLab address"
      hint="Change this only for a self-managed GitLab."
      value={baseUrl}
      onChange={(event) => setBaseUrl(event.target.value)}
      placeholder={GITLAB_COM}
    />
  );
  const openGitLab = (path) => window.open(`${gitlabUrl}${path}`, "_blank", "noopener,noreferrer");

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={handleClose}
      providerId="gitlab"
      name="GitLab Duo"
      description="Connect with an OAuth application you register in GitLab, or with a personal access token."
      footer={
        mode === "oauth" ? (
          <>
            <Button variant="outline" onClick={back}>Back</Button>
            <Button onClick={handleOAuthStart} disabled={!clientId.trim()}>Continue to GitLab</Button>
          </>
        ) : mode === "pat" ? (
          <>
            <Button variant="outline" onClick={back} disabled={loading}>Back</Button>
            <Button onClick={handlePATSubmit} disabled={!pat.trim()} loading={loading}>Connect</Button>
          </>
        ) : (
          <Button variant="outline" onClick={handleClose}>Cancel</Button>
        )
      }
    >
      {!mode ? (
        <MethodList
          methods={[
            {
              id: "oauth",
              title: "OAuth application",
              description: "Sign in through GitLab. Access renews by itself.",
              onSelect: () => setMode("oauth"),
            },
            {
              id: "pat",
              title: "Personal access token",
              description: "Paste a token you create in GitLab. It stops working when it expires.",
              onSelect: () => setMode("pat"),
            },
          ]}
        />
      ) : null}

      {mode === "oauth" ? (
        <ConnectSteps>
          <ConnectStep title="Choose the GitLab server">{baseUrlField}</ConnectStep>
          <ConnectStep title="Register an application there" hint="Use this redirect address:">
            <code className="block break-all rounded-md bg-muted px-3 py-2 font-mono text-[13px]">{getRedirectUri()}</code>
            <Button variant="outline" icon="open_in_new" className="self-start" onClick={() => openGitLab("/-/profile/applications")}>
              <span>Open GitLab applications</span>
            </Button>
          </ConnectStep>
          <ConnectStep title="Paste its credentials">
            <Input
              label="Client ID"
              required
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              placeholder="Application ID"
              autoComplete="off"
            />
            <SecretField
              label="Client secret"
              hint="Leave empty for a public application."
              value={clientSecret}
              onChange={(event) => setClientSecret(event.target.value)}
            />
          </ConnectStep>
        </ConnectSteps>
      ) : null}

      {mode === "pat" ? (
        <ConnectSteps>
          <ConnectStep title="Choose the GitLab server">{baseUrlField}</ConnectStep>
          <ConnectStep title="Create a token with these scopes">
            <p className="flex flex-wrap gap-1.5">
              {["api", "read_user", "ai_features"].map((scope) => (
                <code key={scope} className="rounded-sm bg-muted px-2 py-1 font-mono text-[13px]">{scope}</code>
              ))}
            </p>
            <Button variant="outline" icon="open_in_new" className="self-start" onClick={() => openGitLab("/-/user_settings/personal_access_tokens")}>
              <span>Open GitLab access tokens</span>
            </Button>
          </ConnectStep>
          <ConnectStep title="Paste it here">
            <SecretField
              label="Personal access token"
              required
              value={pat}
              onChange={(event) => setPat(event.target.value)}
              placeholder="glpat-..."
            />
          </ConnectStep>
        </ConnectSteps>
      ) : null}

      {mode ? <ConnectError>{error}</ConnectError> : null}
    </ConnectDialog>
  );
}

GitLabAuthModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  providerInfo: PropTypes.shape({ name: PropTypes.string }),
  onSuccess: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};
