"use client";

import { useState } from "react";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { SettingGroup, StatusLine, ToggleSetting } from "./SettingRow";

export default function NetworkSection({ settings, change, save }) {
  const enabled = settings.outboundProxyEnabled === true;
  const [form, setForm] = useState({
    url: settings.outboundProxyUrl || "",
    bypass: settings.outboundNoProxy || "",
  });
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const apply = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await save({ outboundProxyUrl: form.url, outboundNoProxy: form.bypass });
      setStatus({ type: "success", message: "Proxy settings are in use" });
    } catch (failure) {
      setStatus({ type: "error", message: failure.message });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    const proxyUrl = form.url.trim();
    if (!proxyUrl) {
      setStatus({ type: "error", message: "Enter a proxy URL to test" });
      return;
    }
    setTesting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/settings/proxy-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proxyUrl }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok) throw new Error(data?.error || "The proxy did not answer");
      setStatus({ type: "success", message: `Proxy works: status ${data.status} in ${data.elapsedMs} ms` });
    } catch (failure) {
      setStatus({ type: "error", message: failure.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <SettingGroup>
      <ToggleSetting
        title="Outbound proxy"
        description="Send sign-ins and requests to providers through a proxy. Takes effect right away, no restart needed."
        checked={enabled}
        onChange={(next) => change({ outboundProxyEnabled: next }, next ? "Outbound proxy is on" : "Outbound proxy is off")}
      />
      {enabled ? (
        <form onSubmit={apply} className="flex max-w-[36rem] flex-col gap-4 px-5 py-5 sm:px-6">
          <Input
            label="Proxy URL"
            placeholder="http://127.0.0.1:7897"
            inputClassName="font-mono"
            hint="Leave empty to use the proxy from the server's environment, if there is one."
            value={form.url}
            onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))}
          />
          <Input
            label="Skip the proxy for"
            placeholder="localhost,127.0.0.1"
            inputClassName="font-mono"
            hint="Host names or domains, separated by commas."
            value={form.bypass}
            onChange={(event) => setForm((current) => ({ ...current, bypass: event.target.value }))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" loading={saving} disabled={testing}>Save proxy</Button>
            <Button type="button" variant="outline" loading={testing} disabled={saving} onClick={test}>Test proxy</Button>
          </div>
          <StatusLine status={status} />
        </form>
      ) : null}
    </SettingGroup>
  );
}
