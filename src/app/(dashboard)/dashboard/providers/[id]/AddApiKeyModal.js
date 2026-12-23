"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { parseAzureDeploymentNames } from "open-sse/providers/azureDeployment.js";
import { Badge, Button, Input, Modal, SegmentedControl, Select } from "@/shared/components";
import { Icon } from "@/shared/components/ui/icon";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import AzureDeploymentPoolFields from "@/shared/components/AzureDeploymentPoolFields";
import { AI_PROVIDERS } from "@/shared/constants/providers";
import { nextConnectionName, planBulkAdd } from "@/shared/utils/bulkAdd";
import { requestJson } from "../request";

const NO_POOL = "__none__";
const isQoder = (provider) => provider === "qoder" || provider === "qoder-cn";

function credentialWords(provider, isCookie) {
  if (isCookie) return { label: "Cookie value", placeholder: provider === "grok-web" ? "sso=… or just the value" : "eyJhbGciOi…" };
  if (isQoder(provider)) return { label: "Personal access token (PAT)", placeholder: "pt-…" };
  return { label: "API key", placeholder: provider === "xai" ? "xai-…" : "" };
}

function bulkWords(provider) {
  if (provider === "cloudflare-ai") return { format: "name|apiKey|accountId", example: "work|sk-key1|acc123456\nhome|sk-key2|def789012" };
  if (isQoder(provider)) return { format: "name|pt-…", example: "work|pt-xxxxx\npt-only-named-for-you" };
  return { format: "name|apiKey", example: "work|sk-key1\nsk-key-only-named-for-you" };
}

async function validateKey(provider, apiKey, providerSpecificData) {
  try {
    const data = await requestJson("/api/providers/validate", { method: "POST", body: { provider, apiKey, providerSpecificData } });
    return Boolean(data.valid);
  } catch {
    return false;
  }
}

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

/**
 * Add one credential, or paste many. Mounted while open, so each opening starts fresh.
 * `onSave` rejects with the server's message, shown beside the form.
 */
export default function AddApiKeyModal({
  provider, providerName, isCompatible, isAnthropic, authType, authHint, website,
  proxyPools, existingNames, connectionCount, onSave, onBulkDone, onClose,
}) {
  const registry = AI_PROVIDERS[provider] || {};
  const isOllamaLocal = provider === "ollama-local";
  const isAzure = provider === "azure";
  const isCloudflare = provider === "cloudflare-ai";
  const isCookie = authType === "cookie";
  // Read from the registry, not the id: more than one provider signs with AWS credentials.
  const usesAws = registry.credentialForm === "aws";
  const regions = registry.regions || null;
  const { label: credentialLabel, placeholder: credentialPlaceholder } = credentialWords(provider, isCookie);
  const bulk = bulkWords(provider);
  // Priority 1 is the front of the line; a new connection joins the back unless told otherwise.
  const lastPlace = connectionCount + 1;

  const [mode, setMode] = useState("single");
  const [form, setForm] = useState(() => ({
    name: nextConnectionName(isOllamaLocal ? "Ollama Local" : providerName || provider, existingNames),
    apiKey: "",
    defaultModel: "",
    priority: String(lastPlace),
    proxyPoolId: NO_POOL,
    ollamaHostUrl: "",
  }));
  const [azure, setAzure] = useState({
    azureEndpoint: "",
    apiVersion: "2024-10-01-preview",
    deployment: "",
    deploymentMode: "fixed",
    deploymentNames: "",
    organization: "",
  });
  const [accountId, setAccountId] = useState("");
  const [aws, setAws] = useState({ profile: "", region: "", accessKeyId: "", sessionToken: "" });
  const [region, setRegion] = useState(registry.defaultRegion || regions?.[0]?.id || "");
  const [showSecret, setShowSecret] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState(null);

  const set = (patch) => setForm((previous) => ({ ...previous, ...patch }));
  const editCredential = (change) => { setCheckResult(null); change(); };
  const azurePool = parseAzureDeploymentNames(azure.deploymentNames);

  const buildProviderData = () => {
    if (isOllamaLocal) {
      const baseUrl = form.ollamaHostUrl.trim();
      return baseUrl ? { baseUrl } : undefined;
    }
    if (isAzure) {
      const { deploymentNames, ...rest } = azure;
      return { ...rest, ...(azure.deploymentMode === "pool" ? { enabledModels: azurePool } : {}) };
    }
    if (isCloudflare) return { accountId };
    if (usesAws) {
      // Only what was filled in: an empty profile would still select profile mode and hide static keys.
      const filled = Object.entries(aws).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value);
      return filled.length > 0 ? Object.fromEntries(filled) : undefined;
    }
    return regions && region ? { region } : undefined;
  };

  const credentialReady = () => {
    if (isOllamaLocal) return true;
    const data = buildProviderData();
    if (registry.apiKeyOptionalWith && data?.[registry.apiKeyOptionalWith]) return true;
    // AWS static keys are a pair: a secret alone saves a connection that can never sign.
    if (usesAws) return Boolean(form.apiKey && data?.accessKeyId);
    return Boolean(form.apiKey);
  };

  const azureReady = !isAzure || Boolean(
    azure.azureEndpoint && azure.deployment && azure.organization
    && (azure.deploymentMode !== "pool" || azurePool.length > 0),
  );
  const canSave = Boolean(form.name.trim()) && credentialReady() && azureReady && (!isCloudflare || Boolean(accountId));

  const check = async () => {
    setChecking(true);
    setCheckResult(null);
    const valid = await validateKey(provider, form.apiKey, buildProviderData());
    setCheckResult(valid ? "valid" : "invalid");
    setChecking(false);
    return valid;
  };

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    setError("");
    try {
      const valid = await check();
      await onSave({
        name: form.name.trim(),
        apiKey: form.apiKey,
        defaultModel: isCompatible ? form.defaultModel.trim() || undefined : undefined,
        priority: Number.parseInt(form.priority, 10) || lastPlace,
        proxyPoolId: form.proxyPoolId === NO_POOL ? null : form.proxyPoolId,
        testStatus: valid ? "active" : "unknown",
        providerSpecificData: buildProviderData(),
      });
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  };

  const saveBulk = async () => {
    // Names are planned against the saved ones; the server refuses a name that is already taken.
    const plan = planBulkAdd(bulkText.split("\n"), existingNames, { isCloudflareAi: isCloudflare });
    if (plan.length === 0) return;
    setSaving(true);
    setBulkResult(null);
    let added = 0;
    for (const [index, entry] of plan.entries()) {
      const valid = await validateKey(provider, entry.apiKey, entry.providerSpecificData);
      try {
        await requestJson("/api/providers", {
          method: "POST",
          body: {
            provider,
            apiKey: entry.apiKey,
            name: entry.name,
            priority: lastPlace + index,
            testStatus: valid ? "active" : "unknown",
            ...(entry.providerSpecificData ? { providerSpecificData: entry.providerSpecificData } : {}),
          },
        });
        added += 1;
      } catch { /* counted below */ }
    }
    setSaving(false);
    setBulkResult({ added, failed: plan.length - added });
    if (added > 0) {
      setBulkText("");
      onBulkDone?.();
    }
  };

  const importFromCli = async () => {
    setDetecting(true);
    setError("");
    try {
      const data = await requestJson("/api/oauth/commandcode/auto-import");
      if (!data.found || !data.apiKey) throw new Error(data.error || "No Command Code sign-in was found on this server.");
      set({ apiKey: data.apiKey, name: data.userName || data.keyName || form.name });
    } catch (importError) {
      setError(importError.message);
    } finally {
      setDetecting(false);
    }
  };

  const checkBadge = checkResult ? (
    <Badge variant={checkResult === "valid" ? "success" : "error"} dot>{checkResult === "valid" ? "Accepted" : "Rejected"}</Badge>
  ) : null;

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title={`Add ${providerName || provider}`}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>{bulkResult ? "Done" : "Cancel"}</Button>
          {mode === "bulk" ? (
            <Button onClick={saveBulk} loading={saving} disabled={!bulkText.trim()}>Add all</Button>
          ) : (
            <Button onClick={save} loading={saving} disabled={!canSave}>Add connection</Button>
          )}
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        {/* A pasted line only carries a key, so an AWS connection added that way could never sign. */}
        {!usesAws && !isOllamaLocal ? (
          <SegmentedControl
            ariaLabel="How many to add"
            className="self-start"
            value={mode}
            onChange={(next) => { setMode(next); setBulkResult(null); setError(""); }}
            options={[{ value: "single", label: "One" }, { value: "bulk", label: "Several" }]}
          />
        ) : null}

        {mode === "bulk" ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="bulk-keys">One per line</Label>
            <Textarea
              id="bulk-keys"
              className="max-h-80 min-h-36 resize-y font-mono text-[13px]"
              placeholder={bulk.example}
              spellCheck={false}
              value={bulkText}
              disabled={saving}
              onChange={(event) => setBulkText(event.target.value)}
            />
            <p className="text-[13px] text-muted-foreground">
              <span>Write each line as</span> <code className="font-mono">{bulk.format}</code>
              <span>. Without a name, one is made up for you.</span>
            </p>
            {bulkResult ? (
              <Alert variant={bulkResult.failed > 0 ? "warning" : "success"} role="status">
                <AlertDescription>
                  {bulkResult.failed > 0 ? `${bulkResult.added} added, ${bulkResult.failed} failed.` : `${bulkResult.added} added.`}
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : (
          <>
            <Input label="Name" value={form.name} onChange={(event) => set({ name: event.target.value })} hint="Only shown here, to tell connections apart." />

            {provider === "commandcode" ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3">
                <p className="min-w-0 text-[13px] text-muted-foreground">Signed in to the Command Code CLI on this server? Use that key.</p>
                <Button size="sm" variant="outline" onClick={importFromCli} loading={detecting} disabled={saving}>Import from CLI</Button>
              </div>
            ) : null}

            {isOllamaLocal ? (
              <div className="flex flex-col gap-2">
                <Input
                  label="Ollama address"
                  value={form.ollamaHostUrl}
                  onChange={(event) => editCredential(() => set({ ollamaHostUrl: event.target.value }))}
                  placeholder="http://localhost:11434"
                  hint="Leave empty for Ollama on this server."
                />
                <div className="flex items-center gap-3">
                  <Button size="sm" variant="outline" onClick={check} loading={checking && !saving} disabled={saving}>Check address</Button>
                  {checkBadge}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-end gap-2">
                  <Input
                    label={usesAws ? "Secret access key" : credentialLabel}
                    type={showSecret ? "text" : "password"}
                    autoComplete="off"
                    value={form.apiKey}
                    onChange={(event) => editCredential(() => set({ apiKey: event.target.value }))}
                    placeholder={credentialPlaceholder}
                    className="min-w-0 flex-1"
                    inputClassName="font-mono"
                  />
                  <Button variant="outline" size="icon" onClick={() => setShowSecret((shown) => !shown)} aria-label={showSecret ? "Hide the value" : "Show the value"}>
                    <Icon name={showSecret ? "visibility_off" : "visibility"} />
                  </Button>
                </div>
                {isCookie && (authHint || website) ? (
                  <p className="text-[13px] text-muted-foreground">
                    {authHint ? <span>{authHint}</span> : null}{" "}
                    {website ? <a href={website} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-4">Open the site</a> : null}
                  </p>
                ) : null}
                {provider === "xai" ? <p className="text-[13px] text-muted-foreground">A key from console.x.ai. Grok Build uses its own sign-in.</p> : null}
                <div className="flex items-center gap-3">
                  <Button size="sm" variant="outline" onClick={check} loading={checking && !saving} disabled={!credentialReady() || saving}>Check</Button>
                  {checkBadge}
                </div>
              </div>
            )}

            {regions ? (
              <Select
                label="Region"
                value={region}
                onChange={(event) => editCredential(() => setRegion(event.target.value))}
                options={regions.map((entry) => ({ value: entry.id, label: entry.label }))}
              />
            ) : null}

            {isCompatible ? (
              <Input
                label="Default model"
                value={form.defaultModel}
                onChange={(event) => set({ defaultModel: event.target.value })}
                placeholder={isAnthropic ? "claude-sonnet-4-5" : "gpt-4o-mini"}
                hint="Optional. Leave empty if the provider lists its models."
              />
            ) : null}

            {isCloudflare ? (
              <Input
                label="Account ID"
                value={accountId}
                onChange={(event) => editCredential(() => setAccountId(event.target.value))}
                hint="In the right sidebar of dash.cloudflare.com."
              />
            ) : null}

            {usesAws ? (
              <FieldGroup title="AWS credentials">
                <Input
                  label="AWS profile"
                  value={aws.profile}
                  onChange={(event) => editCredential(() => setAws({ ...aws, profile: event.target.value }))}
                  placeholder="my-sso-profile"
                  hint="From ~/.aws/config on this server. With a profile you need no keys; run aws sso login for it once."
                />
                <Input label="Region" value={aws.region} onChange={(event) => editCredential(() => setAws({ ...aws, region: event.target.value }))} placeholder="us-east-1" />
                <Input
                  label="Access key ID"
                  value={aws.accessKeyId}
                  onChange={(event) => editCredential(() => setAws({ ...aws, accessKeyId: event.target.value }))}
                  placeholder="AKIA…"
                  hint="Only without a profile. Put the secret access key in the field above."
                />
                <Input
                  label="Session token"
                  type="password"
                  autoComplete="off"
                  value={aws.sessionToken}
                  onChange={(event) => editCredential(() => setAws({ ...aws, sessionToken: event.target.value }))}
                  hint="Only for temporary keys, which start with ASIA."
                />
              </FieldGroup>
            ) : null}

            {isAzure ? (
              <FieldGroup title="Azure OpenAI resource">
                <Input label="Endpoint" value={azure.azureEndpoint} onChange={(event) => editCredential(() => setAzure({ ...azure, azureEndpoint: event.target.value }))} placeholder="https://your-resource.openai.azure.com" />
                <Input label="Deployment name" value={azure.deployment} onChange={(event) => editCredential(() => setAzure({ ...azure, deployment: event.target.value }))} placeholder="gpt-4o" />
                <AzureDeploymentPoolFields data={azure} onChange={setAzure} />
                <Input label="API version" value={azure.apiVersion} onChange={(event) => editCredential(() => setAzure({ ...azure, apiVersion: event.target.value }))} />
                <Input label="Organization ID" value={azure.organization} onChange={(event) => setAzure({ ...azure, organization: event.target.value })} />
              </FieldGroup>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Place in the order"
                type="number"
                min="1"
                value={form.priority}
                onChange={(event) => set({ priority: event.target.value })}
                hint="1 is tried first."
              />
              {proxyPools.length > 0 ? (
                <Select
                  label="Proxy pool"
                  value={form.proxyPoolId}
                  onChange={(event) => set({ proxyPoolId: event.target.value })}
                  options={[{ value: NO_POOL, label: "No pool" }, ...proxyPools.map((pool) => ({ value: pool.id, label: pool.name }))]}
                />
              ) : null}
            </div>
          </>
        )}

        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
    </Modal>
  );
}

AddApiKeyModal.propTypes = {
  provider: PropTypes.string.isRequired,
  providerName: PropTypes.string,
  isCompatible: PropTypes.bool,
  isAnthropic: PropTypes.bool,
  authType: PropTypes.string,
  authHint: PropTypes.string,
  website: PropTypes.string,
  proxyPools: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, name: PropTypes.string })).isRequired,
  existingNames: PropTypes.arrayOf(PropTypes.string).isRequired,
  connectionCount: PropTypes.number.isRequired,
  onSave: PropTypes.func.isRequired,
  onBulkDone: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};
