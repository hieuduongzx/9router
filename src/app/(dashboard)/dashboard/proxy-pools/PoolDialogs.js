"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { ChevronRight, ExternalLink } from "lucide-react";

import Button from "@/shared/components/Button";
import { ConnectError, ConnectNotice, ConnectStep, ConnectSteps } from "@/shared/components/ConnectDialog";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import Toggle from "@/shared/components/Toggle";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { parseProxyList } from "./proxyUrl";

/** Runs a dialog's one action, keeping its error beside the form. */
function useSubmit(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (event) => {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure.message || "The request failed");
      setBusy(false);
    }
  };
  return { busy, error, submit };
}

function DialogActions({ form, busy, disabled, onClose, children }) {
  return (
    <>
      <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
      <Button type="submit" form={form} loading={busy} disabled={disabled}>{children}</Button>
    </>
  );
}

function SettingRow({ title, description, ...toggle }) {
  return (
    <div className="flex items-start justify-between gap-6 py-4 last:pb-0">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>
      </div>
      <Toggle ariaLabel={title} {...toggle} />
    </div>
  );
}

/** Add or edit one pool. Mounted while open, so the form always starts from `pool`. */
export function PoolFormDialog({ pool, onSave, onClose }) {
  const [form, setForm] = useState(() => ({
    name: pool?.name || "",
    proxyUrl: pool?.proxyUrl || "",
    noProxy: pool?.noProxy || "",
    isActive: pool ? pool.isActive !== false : true,
    strictProxy: pool?.strictProxy === true,
  }));
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
  const { busy, error, submit } = useSubmit(async () => {
    await onSave(pool, { ...form, name: form.name.trim(), proxyUrl: form.proxyUrl.trim(), noProxy: form.noProxy.trim() });
    onClose();
  });

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      title={pool ? "Edit pool" : "Add pool"}
      description={pool ? "Changes apply to the next request of every account that uses it." : "One outbound address. Assign it to accounts afterwards, in each account's own settings."}
      footer={<DialogActions form="pool-form" busy={busy} disabled={!form.name.trim() || !form.proxyUrl.trim()} onClose={onClose}>{pool ? "Save changes" : "Add pool"}</DialogActions>}
    >
      <form id="pool-form" className="flex flex-col gap-4" onSubmit={submit}>
        <Input label="Name" value={form.name} onChange={set("name")} placeholder="Office proxy" />
        <Input
          label="Address"
          value={form.proxyUrl}
          onChange={set("proxyUrl")}
          placeholder="http://user:pass@127.0.0.1:7897"
          hint="Protocol, host and port. Add user:pass@ if the proxy asks for a sign-in."
          inputClassName="font-mono text-[13px]"
          autoComplete="off"
          spellCheck={false}
        />
        <Input
          label="Hosts that skip the proxy"
          value={form.noProxy}
          onChange={set("noProxy")}
          placeholder="localhost,127.0.0.1,.internal"
          hint="Optional. Separate them with commas."
          inputClassName="font-mono text-[13px]"
          autoComplete="off"
          spellCheck={false}
        />
        <div className="divide-y divide-border border-t border-border">
          <SettingRow
            title="In use"
            description="When this is off, its accounts connect directly unless the next setting forbids it."
            checked={form.isActive}
            onChange={(isActive) => setForm((prev) => ({ ...prev, isActive }))}
            disabled={busy}
          />
          <SettingRow
            title="Never connect directly"
            description="If the proxy does not answer, fail the request instead of sending it from this server."
            checked={form.strictProxy}
            onChange={(strictProxy) => setForm((prev) => ({ ...prev, strictProxy }))}
            disabled={busy}
          />
        </div>
        <ConnectError>{error}</ConnectError>
      </form>
    </Modal>
  );
}

PoolFormDialog.propTypes = {
  pool: PropTypes.object,
  onSave: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

/** Paste a list, see what will be added before adding it. */
export function ImportDialog({ onImport, onClose }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const { entries, invalid } = parseProxyList(text);
  const { busy, error, submit } = useSubmit(async () => {
    setResult(await onImport(entries));
  });

  if (result) {
    return (
      <Modal isOpen onClose={onClose} title="Import finished" footer={<Button onClick={onClose}>Done</Button>}>
        <dl className="divide-y divide-border text-sm">
          {[["Added", result.created], ["Already in the list", result.skipped], ["Failed", result.failed]].map(([label, value]) => (
            <div key={label} className="flex justify-between py-2.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      title="Import a proxy list"
      description="One proxy per line. Each line becomes its own pool, turned on. Lines already in the list are skipped."
      size="lg"
      footer={<DialogActions form="pool-import" busy={busy} disabled={entries.length === 0 || invalid.length > 0} onClose={onClose}>Import</DialogActions>}
    >
      <form id="pool-import" className="flex flex-col gap-3" onSubmit={submit}>
        <Label htmlFor="pool-list">Proxies</Label>
        <Textarea
          id="pool-list"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={"http://user:pass@127.0.0.1:7897\n127.0.0.1:7897:user:pass"}
          disabled={busy}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid.length > 0 || undefined}
          className="max-h-72 min-h-40 break-all font-mono text-[13px]"
        />
        <p className="text-[13px] text-muted-foreground">
          <span>Accepted:</span> <code className="font-mono">protocol://user:pass@host:port</code> <span>or</span> <code className="font-mono">host:port:user:pass</code>
        </p>
        <div aria-live="polite" className="text-sm">
          {invalid.length > 0 ? (
            <p className="text-destructive">
              <span>These line numbers cannot be read:</span> <span className="font-semibold">{invalid.join(", ")}</span>
            </p>
          ) : entries.length > 0 ? (
            <p>
              <span>Ready to import:</span> <span className="font-semibold">{entries.length}</span>
            </p>
          ) : null}
        </div>
        <ConnectError>{error}</ConnectError>
      </form>
    </Modal>
  );
}

ImportDialog.propTypes = { onImport: PropTypes.func.isRequired, onClose: PropTypes.func.isRequired };

/** Put a relay on the person's own cloud account and add it to the list. */
export function DeployRelayDialog({ relay, onDeploy, onClose }) {
  const [form, setForm] = useState(relay.defaults);
  const { busy, error, submit } = useSubmit(async () => {
    await onDeploy(relay, form);
    onClose();
  });
  const missing = relay.fields.some((field) => field.required && !form[field.key].trim());

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      closeOnOverlay={!busy}
      title={<><span>Deploy a relay on</span> <span>{relay.name}</span></>}
      description="A small forwarder in your own cloud account. Accounts assigned to it reach their provider from that cloud's address instead of this server's."
      size="lg"
      footer={<DialogActions form="relay-form" busy={busy} disabled={missing} onClose={onClose}>{busy ? "Deploying" : "Deploy relay"}</DialogActions>}
    >
      <form id="relay-form" className="flex flex-col gap-5" onSubmit={submit}>
        <p className="text-sm">{relay.summary}</p>
        <ConnectSteps>
          <ConnectStep title="Create a token">
            <details className="group">
              <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md py-0.5 pr-1.5 text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                <ChevronRight aria-hidden className="size-3.5 transition-transform duration-150 group-open:rotate-90" />
                <span>Where to find it</span>
              </summary>
              <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-[13px]">
                {relay.tokenSteps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </details>
            <Button type="button" variant="outline" className="self-start" onClick={() => window.open(relay.tokenUrl, "_blank", "noopener,noreferrer")}>
              <ExternalLink aria-hidden />
              <span>Open the token page</span>
            </Button>
          </ConnectStep>
          <ConnectStep title="Fill in the deployment" hint="The token is used for this deployment and is not stored.">
            {relay.fields.map((field) => (
              <Input
                key={field.key}
                label={field.label}
                type={field.secret ? "password" : "text"}
                value={form[field.key]}
                onChange={(event) => setForm((prev) => ({ ...prev, [field.key]: event.target.value }))}
                placeholder={field.placeholder}
                hint={field.hint}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
              />
            ))}
          </ConnectStep>
        </ConnectSteps>
        {busy ? <ConnectNotice>Keep this dialog open. It closes when the relay is in the list.</ConnectNotice> : null}
        <ConnectError>{error}</ConnectError>
      </form>
    </Modal>
  );
}

DeployRelayDialog.propTypes = {
  relay: PropTypes.object.isRequired,
  onDeploy: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
