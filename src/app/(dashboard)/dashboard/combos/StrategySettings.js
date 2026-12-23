"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";

import { ModelSelectModal, SmartPolicyModal } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { readSmartPolicy, smartPolicyLabel } from "@/shared/components/SmartPolicyModal";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { DEFAULT_SYSTEMONE_ROUTER_MODEL, routerModelStatus } from "./routeOptions";

function Setting({ label, value, note, tone, children }) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-[13px] text-muted-foreground">{label}</p>
        <p className="break-words text-sm font-medium text-foreground">{value}</p>
        {note ? <p className={tone === "error" ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"}>{note}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

Setting.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.node.isRequired,
  note: PropTypes.string,
  tone: PropTypes.string,
  children: PropTypes.node,
};

/** What each routing strategy needs besides the member order. */
export default function StrategySettings({ strategy, value, onChange, routeName, firstMember, connections, stickyLimit }) {
  const [dialog, setDialog] = useState("");
  const shellPath = useShellPath();
  const active = connections.filter((item) => item.isActive !== false);
  const close = () => setDialog("");

  if (strategy === "round-robin") {
    return (
      <Setting
        label="Requests before the next member leads"
        value={stickyLimit}
        note="One number for every round robin route."
      >
        <Button asChild variant="outline" size="sm">
          <Link href={shellPath("/dashboard/settings")}>Change in Settings</Link>
        </Button>
      </Setting>
    );
  }

  if (strategy === "fusion") {
    return (
      <>
        <Setting label="Judge model" value={value.judgeModel || firstMember || "First member"} note={value.judgeModel ? "" : "Uses the first member until you choose one."}>
          {value.judgeModel ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ judgeModel: "" })}>Use first member</Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={() => setDialog("judge")}>Choose judge</Button>
        </Setting>
        {dialog === "judge" ? (
          <ModelSelectModal
            isOpen
            onClose={close}
            onSelect={(model) => {
              onChange({ judgeModel: model?.value || "" });
              close();
            }}
            activeProviders={active}
            title="Choose judge model"
            addedModelValues={value.judgeModel ? [value.judgeModel] : []}
            closeOnSelect
          />
        ) : null}
      </>
    );
  }

  if (strategy === "smart") {
    const status = routerModelStatus(value.routerModel, connections);
    const policy = readSmartPolicy(value);
    return (
      <div className="divide-y divide-border">
        <Setting
          label="Router model"
          value={value.routerModel || DEFAULT_SYSTEMONE_ROUTER_MODEL}
          tone={status.ready ? undefined : "error"}
          note={status.ready ? (value.routerModel ? "" : "The default. It is free and needs no account.") : `${status.name} has no active account, so members are tried in order.`}
        >
          {status.ready ? null : (
            <Button asChild variant="outline" size="sm">
              <Link href={shellPath(`/dashboard/media-providers/systemone/${status.providerId}`)}>Connect provider</Link>
            </Button>
          )}
          {value.routerModel ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ routerModel: "" })}>Use default</Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={() => setDialog("router")}>Choose router</Button>
        </Setting>
        <Setting label="Switching models" value={smartPolicyLabel(value)}>
          <Button type="button" variant="outline" size="sm" onClick={() => setDialog("policy")}>Change policy</Button>
        </Setting>
        {dialog === "router" ? (
          <ModelSelectModal
            isOpen
            onClose={close}
            onSelect={(model) => {
              onChange({ routerModel: model?.value || "" });
              close();
            }}
            activeProviders={active}
            title="Choose router model"
            kindFilter="systemone"
            addedModelValues={value.routerModel ? [value.routerModel] : []}
            closeOnSelect
          />
        ) : null}
        {dialog === "policy" ? (
          <SmartPolicyModal
            isOpen
            onClose={close}
            comboName={routeName}
            currentPolicy={policy.policy}
            currentThreshold={policy.threshold}
            onSave={onChange}
          />
        ) : null}
      </div>
    );
  }
  return null;
}

StrategySettings.propTypes = {
  strategy: PropTypes.string.isRequired,
  value: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
  routeName: PropTypes.string,
  firstMember: PropTypes.string,
  connections: PropTypes.array.isRequired,
  stickyLimit: PropTypes.number,
};
