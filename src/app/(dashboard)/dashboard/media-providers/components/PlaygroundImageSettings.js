"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CircleAlert } from "lucide-react";

import { DiscountBadge } from "@/shared/components/ModelRate";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Switch } from "@/shared/components/ui/switch";
import { useImageModels } from "@/shared/hooks/usePlaygroundData";
import { formatRate, isFreePricing } from "@/shared/utils/modelPricing";
import { notify } from "@/store/notificationStore";
import RoutePricingModal from "../../combos/RoutePricingModal";
import { writeRoutePricing } from "../../combos/useRouteData";

export default function PlaygroundImageSettings() {
  const { models, error, loading, refresh } = useImageModels({ manage: true });
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);

  const toggle = async (model, checked) => {
    const ids = models.filter((entry) => entry.id === model.id ? checked : entry.enabled).map((entry) => entry.id);
    setBusy(true);
    try {
      const result = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playgroundImageModels: ids }),
      });
      if (!result.ok) throw new Error();
      await refresh();
      notify.success(checked ? "Image model enabled" : "Image model turned off");
    } catch {
      notify.error("The image model setting could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="playground-models" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="playground-models" className="text-base font-semibold">Playground image models</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Enable each model for Playground, Images and Chat Completions. Each call uses the caller’s key.</p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/admin/basic-chat?mode=image">Open Playground<ArrowUpRight /></Link>
        </Button>
      </div>
      {loading ? <Skeleton className="h-40" /> : error ? (
        <div role="alert" className="flex items-center gap-3 text-sm"><span>{error}</span><Button variant="outline" onClick={refresh}>Try again</Button></div>
      ) : (
        <div className="@container divide-y rounded-lg border bg-card">
          {models.map((model) => {
            const ready = model.connected && !model.disabled;
            const unpriced = isFreePricing(model.pricing);
            return (
              <div key={model.id} className="group flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
                <div className="min-w-0 flex-1 basis-44">
                  <label htmlFor={model.id} className={`block break-all font-mono text-sm font-medium transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 ${model.available ? "" : "opacity-60"}`}>{model.id}</label>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span aria-hidden className={`size-1.5 rounded-full ${model.available ? "bg-success" : "bg-muted-foreground"}`} />
                    <span>{model.disabled ? "Disabled by provider" : !model.connected ? "No eligible connection" : model.enabled ? "Published" : "Off"}</span>
                  </div>
                </div>
                <div className="flex w-full items-center justify-between gap-2 @min-[36rem]:w-auto @min-[36rem]:gap-4">
                  <div className="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                    {unpriced ? <><CircleAlert className="size-3.5 text-warning" /><span>{model.pricing ? "Free" : "No rate set"}</span></> : (
                      <><DiscountBadge percent={model.discount} /><span>{formatRate(model.pricing.input)} / {formatRate(model.pricing.output)}</span></>
                    )}
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setEditing(model)}>Edit rate</Button>
                  <Switch id={model.id} disabled={busy || (!ready && !model.enabled)} checked={model.enabled} onCheckedChange={(checked) => toggle(model, checked)} />
                </div>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-muted-foreground">
            <div className="min-w-0 flex-1 basis-56">
              {models.some((model) => !model.connected) ? (
                <p className="mb-1 text-foreground">Connect a Codex account with image access and allow these models.</p>
              ) : null}
              <p>Rates are per million input / output tokens. If no rate is set or no tokens are reported, the call has no charge.</p>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/admin/providers/codex">Manage Codex<ArrowUpRight /></Link></Button>
          </div>
        </div>
      )}
      {editing ? (
        <RoutePricingModal
          route={{ ...editing, name: editing.id }}
          onClose={() => setEditing(null)}
          onSave={async (change) => {
            await writeRoutePricing({ name: editing.id, modelProvider: editing.pricingTarget.provider }, change);
            await refresh();
            notify.success("Rate saved");
          }}
        />
      ) : null}
    </section>
  );
}
