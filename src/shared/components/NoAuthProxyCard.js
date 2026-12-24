"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useNotificationStore } from "@/store/notificationStore";
import Select from "./Select";

const DIRECT = "__none__";
const ROTATE = { "round-robin": "Every pool in turn", random: "A random pool each time" };

async function loadJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the proxy settings");
  return response.json();
}

/** A provider that needs no sign-in has no connections; the only choice is how to reach it. */
export default function NoAuthProxyCard({ providerId }) {
  const notify = useNotificationStore();
  const [proxyPools, setProxyPools] = useState([]);
  const [choice, setChoice] = useState(DIRECT);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadJson("/api/proxy-pools?isActive=true"), loadJson("/api/settings")])
      .then(([poolData, settings]) => {
        if (cancelled) return;
        const saved = settings.providerStrategies?.[providerId] || {};
        setProxyPools(poolData.proxyPools || []);
        setChoice(saved.rotateStrategy || saved.proxyPoolId || DIRECT);
      })
      .catch((error) => { if (!cancelled) notify.error(error.message); });
    return () => { cancelled = true; };
  }, [providerId, notify]);

  const save = async (next) => {
    const previous = choice;
    setChoice(next);
    setSaving(true);
    try {
      const strategies = (await loadJson("/api/settings")).providerStrategies || {};
      const { proxyPoolId, rotateStrategy, ...override } = strategies[providerId] || {};
      if (next in ROTATE) {
        // Rotation uses every active pool; the single pool is kept for when it is turned off.
        override.rotateStrategy = next;
        if (proxyPoolId) override.proxyPoolId = proxyPoolId;
      } else if (next !== DIRECT) {
        override.proxyPoolId = next;
      }
      const updated = { ...strategies, [providerId]: override };
      if (Object.keys(override).length === 0) delete updated[providerId];
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerStrategies: updated }),
      });
      if (!response.ok) throw new Error("Could not save the proxy");
      notify.success("Proxy saved");
    } catch (error) {
      setChoice(previous);
      notify.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const canRotate = proxyPools.length >= 2;
  const options = [
    { value: DIRECT, label: "No proxy" },
    ...proxyPools.map((pool) => ({ value: pool.id, label: pool.name })),
    // A saved choice stays listed even when its pools are gone, so the select shows the truth.
    ...Object.entries(ROTATE).filter(([value]) => canRotate || choice === value).map(([value, label]) => ({ value, label })),
  ];
  if (!options.some((option) => option.value === choice)) options.push({ value: choice, label: "Pool missing or inactive" });

  return (
    <section className="rounded-lg border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold">No sign-in needed</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">This provider is ready to use.</p>
      <Select
        className="mt-5 max-w-sm"
        label="Proxy"
        value={choice}
        onChange={(event) => save(event.target.value)}
        disabled={saving}
        options={options}
        hint={proxyPools.length === 0
          ? "Add a proxy pool to send these requests through another address."
          : canRotate
            ? "Requests count against the proxy's address instead of this server's."
            : "Add a second active pool to rotate between them."}
      />
    </section>
  );
}

NoAuthProxyCard.propTypes = {
  providerId: PropTypes.string.isRequired,
};
