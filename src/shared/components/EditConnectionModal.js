"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { getAzureDeploymentPool, parseAzureDeploymentNames } from "open-sse/providers/azureDeployment.js";
import { AI_PROVIDERS, isAnthropicCompatibleProvider, isOpenAICompatibleProvider } from "@/shared/constants/providers";
import AzureDeploymentPoolFields from "./AzureDeploymentPoolFields";
import Badge from "./Badge";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";
import Select from "./Select";
import { Alert, AlertDescription } from "./ui/alert";
import { Checkbox } from "./ui/checkbox";
import { Icon } from "./ui/icon";

async function postForValidity(url, body) {
  try {
    const response = await fetch(url, {
      method: "POST",
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    return { valid: Boolean(data.valid), error: data.error || "" };
  } catch {
    return { valid: false, error: "Could not reach the server" };
  }
}

function Outcome({ result, good, bad }) {
  if (!result) return null;
  return (
    <span role="status" className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]">
      <Badge variant={result.valid ? "success" : "error"} dot>{result.valid ? good : bad}</Badge>
      {!result.valid && result.error ? <span className="min-w-0 break-words text-destructive">{result.error}</span> : null}
    </span>
  );
}

Outcome.propTypes = { result: PropTypes.object, good: PropTypes.string.isRequired, bad: PropTypes.string.isRequired };

function FieldGroup({ title, children }) {
  return (
    <fieldset className="flex flex-col gap-4 border-t pt-5">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden className="text-sm font-semibold">{title}</p>
      {children}
    </fieldset>
  );
}

FieldGroup.propTypes = { title: PropTypes.string.isRequired, children: PropTypes.node };

function EditConnectionForm({ connection, onSave, onClose, onReconnect }) {
  const { provider } = connection;
  const saved = connection.providerSpecificData || {};
  const registry = AI_PROVIDERS[provider] || {};
  const regions = registry.regions || null;
  const isOAuth = connection.authType === "oauth";
  const isAzure = provider === "azure";
  const isCloudflare = provider === "cloudflare-ai";
  const usesAws = registry.credentialForm === "aws";
  const isCompatible = isOpenAICompatibleProvider(provider) || isAnthropicCompatibleProvider(provider);
  const credentialLabel = connection.authType === "cookie" ? "Cookie value" : usesAws ? "Secret access key" : "API key";

  const [form, setForm] = useState({ name: connection.name || "", priority: String(connection.priority || 1), apiKey: "" });
  const [azure, setAzure] = useState({
    azureEndpoint: saved.azureEndpoint || "",
    apiVersion: saved.apiVersion || "2024-10-01-preview",
    deployment: saved.deployment || "",
    deploymentMode: saved.deploymentMode === "pool" ? "pool" : "fixed",
    deploymentNames: getAzureDeploymentPool(saved).join(", "),
    organization: saved.organization || "",
  });
  const [accountId, setAccountId] = useState(saved.accountId || "");
  const [aws, setAws] = useState({
    profile: saved.profile || "",
    region: saved.region || "",
    accessKeyId: saved.accessKeyId || "",
    sessionToken: "",
  });
  const [removeSessionToken, setRemoveSessionToken] = useState(false);
  const [region, setRegion] = useState(saved.region || registry.defaultRegion || regions?.[0]?.id || "");
  const [showSecret, setShowSecret] = useState(false);
  const [busy, setBusy] = useState(null); // null | "check" | "test" | "save"
  const [checkResult, setCheckResult] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [error, setError] = useState("");

  const set = (patch) => setForm((previous) => ({ ...previous, ...patch }));
  const azurePool = parseAzureDeploymentNames(azure.deploymentNames);
  const poolEmpty = isAzure && azure.deploymentMode === "pool" && azurePool.length === 0;

  const buildProviderData = () => {
    if (isAzure) {
      const { deploymentNames, ...rest } = azure;
      if (azure.deploymentMode === "pool") return { ...rest, enabledModels: azurePool };
      // The pool names live in enabledModels, which would keep limiting this connection.
      return saved.deploymentMode === "pool" ? { ...rest, enabledModels: [] } : rest;
    }
    if (isCloudflare) return { accountId };
    if (usesAws) {
      // Empty fields are sent to clear them, so a profile can be swapped for static keys. The
      // session token is the exception: the server keeps it when blank and drops it on null.
      return {
        profile: aws.profile.trim(),
        region: aws.region.trim(),
        accessKeyId: aws.accessKeyId.trim(),
        sessionToken: removeSessionToken ? null : aws.sessionToken.trim(),
      };
    }
    if (regions && region) return { ...saved, region };
    return undefined;
  };

  const checkKey = async () => {
    const providerSpecificData = buildProviderData();
    const result = await postForValidity("/api/providers/validate", {
      provider,
      apiKey: form.apiKey,
      ...(providerSpecificData ? { providerSpecificData } : {}),
    });
    setCheckResult(result);
    return result.valid;
  };

  const handleCheck = async () => {
    setBusy("check");
    await checkKey();
    setBusy(null);
  };

  const handleTest = async () => {
    setBusy("test");
    setTestResult(null);
    setTestResult(await postForValidity(`/api/providers/${connection.id}/test`));
    setBusy(null);
  };

  const handleSave = async () => {
    setBusy("save");
    setError("");
    const updates = { name: form.name, priority: Number.parseInt(form.priority, 10) || 1 };
    if (!isOAuth && form.apiKey) {
      updates.apiKey = form.apiKey;
      if (checkResult?.valid || await checkKey()) {
        Object.assign(updates, { testStatus: "active", lastError: null, lastErrorAt: null });
      }
    }
    const providerSpecificData = buildProviderData();
    if (providerSpecificData) updates.providerSpecificData = providerSpecificData;
    try {
      await onSave(updates);
    } catch (saveError) {
      setError(saveError.message || "Could not save the connection");
    } finally {
      setBusy(null);
    }
  };

  const canTest = !isCompatible && !isAzure && !isCloudflare;

  return (
    <Modal
      isOpen
      title="Edit connection"
      onClose={busy === "save" ? undefined : onClose}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={busy === "save"}>Cancel</Button>
          <Button onClick={handleSave} loading={busy === "save"} disabled={poolEmpty}>Save</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_9rem]">
          <Input
            label="Name"
            value={form.name}
            onChange={(event) => set({ name: event.target.value })}
            hint={isOAuth && connection.email && connection.email !== connection.name ? connection.email : undefined}
          />
          <Input label="Place in the order" type="number" min="1" value={form.priority} onChange={(event) => set({ priority: event.target.value })} />
        </div>

        {isOAuth ? null : (
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <Input
                label={credentialLabel}
                type={showSecret ? "text" : "password"}
                autoComplete="off"
                value={form.apiKey}
                onChange={(event) => { setCheckResult(null); set({ apiKey: event.target.value }); }}
                className="min-w-0 flex-1"
                inputClassName="font-mono"
              />
              <Button variant="outline" size="icon" onClick={() => setShowSecret((shown) => !shown)} aria-label={showSecret ? "Hide the value" : "Show the value"}>
                <Icon name={showSecret ? "visibility_off" : "visibility"} />
              </Button>
              <Button variant="outline" onClick={handleCheck} loading={busy === "check"} disabled={!form.apiKey || Boolean(busy)}>Check</Button>
            </div>
            <p className="text-[13px] text-muted-foreground">Leave empty to keep the saved one.</p>
            <Outcome result={checkResult} good="Accepted" bad="Rejected" />
          </div>
        )}

        {isCloudflare ? (
          <Input label="Account ID" value={accountId} onChange={(event) => setAccountId(event.target.value)} hint="In the right sidebar of dash.cloudflare.com." />
        ) : null}

        {isAzure ? (
          <FieldGroup title="Azure OpenAI resource">
            <Input label="Endpoint" value={azure.azureEndpoint} onChange={(event) => setAzure({ ...azure, azureEndpoint: event.target.value })} placeholder="https://your-resource.openai.azure.com" />
            <Input label="Deployment name" value={azure.deployment} onChange={(event) => setAzure({ ...azure, deployment: event.target.value })} placeholder="gpt-4o" />
            <AzureDeploymentPoolFields data={azure} onChange={setAzure} />
            <Input label="API version" value={azure.apiVersion} onChange={(event) => setAzure({ ...azure, apiVersion: event.target.value })} />
            <Input label="Organization ID" value={azure.organization} onChange={(event) => setAzure({ ...azure, organization: event.target.value })} />
          </FieldGroup>
        ) : null}

        {usesAws ? (
          <FieldGroup title="AWS credentials">
            <Input
              label="AWS profile"
              value={aws.profile}
              onChange={(event) => setAws({ ...aws, profile: event.target.value })}
              placeholder="my-sso-profile"
              hint="A profile is used before any keys. Clear it to use keys instead."
            />
            <Input label="Region" value={aws.region} onChange={(event) => setAws({ ...aws, region: event.target.value })} placeholder="us-east-1" />
            <Input label="Access key ID" value={aws.accessKeyId} onChange={(event) => setAws({ ...aws, accessKeyId: event.target.value })} placeholder="AKIA…" hint="Only without a profile." />
            <Input
              label="Session token"
              type="password"
              autoComplete="off"
              value={aws.sessionToken}
              onChange={(event) => setAws({ ...aws, sessionToken: event.target.value })}
              hint="Only for temporary keys. Leave empty to keep the saved one."
              disabled={removeSessionToken}
            />
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Checkbox
                checked={removeSessionToken}
                onCheckedChange={(checked) => {
                  setRemoveSessionToken(checked === true);
                  if (checked === true) setAws({ ...aws, sessionToken: "" });
                }}
              />
              Remove the saved session token
            </label>
          </FieldGroup>
        ) : null}

        {regions ? (
          <Select label="Region" value={region} onChange={(event) => setRegion(event.target.value)} options={regions.map((entry) => ({ value: entry.id, label: entry.label }))} />
        ) : null}

        {canTest || (isOAuth && onReconnect) ? (
          <div className="flex flex-col gap-3 border-t pt-5">
            <div className="flex flex-wrap gap-2">
              {canTest ? <Button variant="outline" onClick={handleTest} loading={busy === "test"} disabled={Boolean(busy)}>Test connection</Button> : null}
              {isOAuth && onReconnect ? (
                <Button variant="outline" icon="sync" onClick={() => onReconnect(connection)} disabled={busy === "save"}>Reconnect</Button>
              ) : null}
            </div>
            <Outcome result={testResult} good="Working" bad="Failed" />
            {isOAuth && onReconnect ? (
              <p className="text-[13px] text-muted-foreground">Reconnect signs in again and keeps this connection&apos;s name, order and proxy.</p>
            ) : null}
          </div>
        ) : null}

        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
    </Modal>
  );
}

const connectionShape = PropTypes.shape({
  id: PropTypes.string,
  name: PropTypes.string,
  email: PropTypes.string,
  priority: PropTypes.number,
  authType: PropTypes.string,
  provider: PropTypes.string,
  providerSpecificData: PropTypes.object,
});

EditConnectionForm.propTypes = {
  connection: connectionShape.isRequired,
  onSave: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onReconnect: PropTypes.func,
};

/**
 * Edit a saved connection. The form mounts per opening, so it always starts from the saved
 * values. `onSave` may reject; the message is shown and the dialog stays open.
 */
export default function EditConnectionModal({ isOpen, connection, onSave, onClose, onReconnect }) {
  if (!isOpen || !connection) return null;
  return <EditConnectionForm key={connection.id} connection={connection} onSave={onSave} onClose={onClose} onReconnect={onReconnect} />;
}

EditConnectionModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  connection: connectionShape,
  onSave: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onReconnect: PropTypes.func,
};
