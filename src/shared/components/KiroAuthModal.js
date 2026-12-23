"use client";

import { useState, useEffect } from "react";
import PropTypes from "prop-types";
import Button from "./Button";
import Input from "./Input";
import ConnectDialog, { ConnectError, ConnectNotice, ConnectWaiting, MethodList, SecretField } from "./ConnectDialog";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

/**
 * Kiro Auth Method Selection Modal
 * Auto-detects token from AWS SSO cache or allows manual import
 */
export default function KiroAuthModal({ isOpen, onMethodSelect, onClose }) {
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [idcStartUrl, setIdcStartUrl] = useState("");
  const [idcRegion, setIdcRegion] = useState("us-east-1");
  const [refreshToken, setRefreshToken] = useState("");
  const [cliProxyJson, setCliProxyJson] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [apiKeyRegion, setApiKeyRegion] = useState("us-east-1");
  const [error, setError] = useState(null);
  const [detectMessage, setDetectMessage] = useState(null);
  const [importing, setImporting] = useState(false);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const [idcCredentials, setIdcCredentials] = useState(null);

  // Auto-detect token when import method is selected
  useEffect(() => {
    if (selectedMethod !== "import" || !isOpen) return;

    const autoDetect = async () => {
      setAutoDetecting(true);
      setError(null);
      setAutoDetected(false);
      setDetectMessage(null);
      setIdcCredentials(null);

      try {
        const res = await fetch("/api/oauth/kiro/auto-import");
        const data = await res.json();

        if (data.found) {
          setRefreshToken(data.refreshToken);
          setAutoDetected(true);
          // Store IDC/organization credentials if present
          if (data.clientId && data.clientSecret) {
            setIdcCredentials({
              clientId: data.clientId,
              clientSecret: data.clientSecret,
              region: data.region,
              authMethod: data.authMethod,
              profileArn: data.profileArn,
            });
          }
        } else {
          setDetectMessage(data.error || "Paste the refresh token yourself.");
        }
      } catch (err) {
        setDetectMessage("The Kiro app could not be read. Paste the refresh token yourself.");
      } finally {
        setAutoDetecting(false);
      }
    };

    autoDetect();
  }, [selectedMethod, isOpen]);

  const handleMethodSelect = (method) => {
    setSelectedMethod(method);
    setError(null);
  };

  const handleBack = () => {
    setSelectedMethod(null);
    setError(null);
  };

  const handleImportToken = async () => {
    if (!refreshToken.trim()) {
      setError("Please enter a refresh token");
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const res = await fetch("/api/oauth/kiro/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          refreshToken: refreshToken.trim(),
          ...(idcCredentials || {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }

      // Success - notify parent to refresh connections
      onMethodSelect("import");
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleImportCliProxyJson = async () => {
    if (!cliProxyJson.trim()) {
      setError("Please paste CLIProxyAPI auth JSON");
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const res = await fetch("/api/oauth/kiro/import-cli-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ json: cliProxyJson.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "CLIProxyAPI import failed");
      }

      onMethodSelect("import-cli-proxy");
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleIdcContinue = () => {
    if (!idcStartUrl.trim()) {
      setError("Please enter your IDC start URL");
      return;
    }
    onMethodSelect("idc", { startUrl: idcStartUrl.trim(), region: idcRegion });
  };

  const handleApiKeyImport = async () => {
    if (!apiKey.trim()) {
      setError("Please enter an API key");
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const res = await fetch("/api/oauth/kiro/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: apiKey.trim(),
          region: apiKeyRegion.trim() || "us-east-1",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }

      // Success - notify parent to refresh connections
      onMethodSelect("api-key");
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  // Each method: its own explanation, and the one action that finishes it.
  const forms = {
    idc: { description: "Sign in through your organization's AWS IAM Identity Center.", action: "Continue to AWS", run: handleIdcContinue, ready: idcStartUrl.trim() },
    "api-key": { description: "A long-lived Kiro or CodeWhisperer key. It is checked with AWS once and never refreshed.", action: "Connect", run: handleApiKeyImport, ready: apiKey.trim() },
    import: { description: "Router2k reads the sign-in that the Kiro app keeps on this machine, or you paste its refresh token.", action: "Connect", run: handleImportToken, ready: !autoDetecting && refreshToken.trim() },
    "import-cli-proxy": { description: "For Kiro accounts that sign in with Microsoft. Only Microsoft token addresses are accepted.", action: "Connect", run: handleImportCliProxyJson, ready: cliProxyJson.trim() },
  };
  const form = forms[selectedMethod];

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={onClose}
      providerId="kiro"
      name="Kiro"
      description={form ? form.description : "Choose how this Kiro account signs in. AWS Builder ID suits most people."}
      footer={
        form ? (
          <>
            <Button variant="outline" onClick={handleBack} disabled={importing}>Back</Button>
            <Button onClick={form.run} loading={importing} disabled={!form.ready}>{form.action}</Button>
          </>
        ) : (
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        )
      }
    >
      {!selectedMethod ? (
        <MethodList
          methods={[
            {
              id: "builder-id",
              title: "AWS Builder ID",
              description: "Sign in with a free AWS account.",
              onSelect: () => onMethodSelect("builder-id"),
            },
            {
              id: "idc",
              title: "AWS IAM Identity Center",
              description: "For organizations with their own start URL.",
              onSelect: () => handleMethodSelect("idc"),
            },
            {
              id: "api-key",
              title: "API key",
              description: "A long-lived key, with no browser sign-in.",
              onSelect: () => handleMethodSelect("api-key"),
            },
            {
              id: "import",
              title: "Import from the Kiro app",
              description: "Use the session on this machine, or paste a refresh token.",
              onSelect: () => handleMethodSelect("import"),
            },
            {
              id: "import-cli-proxy",
              title: "Import CLIProxyAPI JSON",
              description: "For Microsoft sign-in exported from CLIProxyAPI.",
              onSelect: () => handleMethodSelect("import-cli-proxy"),
            },
          ]}
        />
      ) : null}

      {selectedMethod === "idc" ? (
        <>
          <Input
            label="Start URL"
            required
            hint="Your organization's AWS IAM Identity Center address."
            value={idcStartUrl}
            onChange={(event) => setIdcStartUrl(event.target.value)}
            placeholder="https://your-org.awsapps.com/start"
          />
          <Input
            label="AWS region"
            hint="Where Identity Center runs. The default is us-east-1."
            value={idcRegion}
            onChange={(event) => setIdcRegion(event.target.value)}
            placeholder="us-east-1"
          />
        </>
      ) : null}

      {selectedMethod === "api-key" ? (
        <>
          <SecretField
            label="API key"
            required
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="Kiro API key"
          />
          <Input
            label="AWS region"
            hint="Where the key was issued. The default is us-east-1."
            value={apiKeyRegion}
            onChange={(event) => setApiKeyRegion(event.target.value)}
            placeholder="us-east-1"
          />
        </>
      ) : null}

      {selectedMethod === "import" ? (
        autoDetecting ? (
          <ConnectWaiting>Reading the Kiro app on this machine</ConnectWaiting>
        ) : (
          <>
            {autoDetected ? (
              <ConnectNotice tone="success" title="Found your Kiro sign-in">
                The refresh token is filled in. Choose Connect to add the account.
              </ConnectNotice>
            ) : (
              <ConnectNotice title="No Kiro sign-in was found on this machine">{detectMessage}</ConnectNotice>
            )}
            <SecretField
              label="Refresh token"
              required
              value={refreshToken}
              onChange={(event) => setRefreshToken(event.target.value)}
              placeholder="Kiro refresh token"
            />
          </>
        )
      ) : null}

      {selectedMethod === "import-cli-proxy" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="kiro-cli-proxy-json">CLIProxyAPI auth JSON</Label>
          <Textarea
            id="kiro-cli-proxy-json"
            value={cliProxyJson}
            onChange={(event) => setCliProxyJson(event.target.value)}
            placeholder={'{"auth_method":"external_idp","access_token":"...","refresh_token":"...","client_id":"...","token_endpoint":"https://login.microsoftonline.com/.../oauth2/v2.0/token","profile_arn":"...","scopes":"..."}'}
            autoComplete="off"
            spellCheck={false}
            className="max-h-60 min-h-40 break-all font-mono text-[13px]"
          />
          <p className="text-[13px] text-muted-foreground">
            <span>The file must contain</span> <code className="font-mono">auth_method=external_idp</code>
          </p>
        </div>
      ) : null}

      {form && !autoDetecting ? <ConnectError>{error}</ConnectError> : null}
    </ConnectDialog>
  );
}

KiroAuthModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onMethodSelect: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
