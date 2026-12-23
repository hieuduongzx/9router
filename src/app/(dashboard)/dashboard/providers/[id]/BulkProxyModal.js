"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Button, Modal } from "@/shared/components";
import { cn } from "@/shared/utils/cn";

const NONE = "none";
const ROTATE = "rotate";

/** Pick one proxy arrangement for several connections, then apply it. Mounted while open. */
export default function BulkProxyModal({ targets, isSelection, proxyPools, onApply, onClose }) {
  const currentPools = new Set(targets.map((connection) => connection.providerSpecificData?.proxyPoolId || NONE));
  const [choice, setChoice] = useState(currentPools.size === 1 ? [...currentPools][0] : "");
  const [saving, setSaving] = useState(false);
  const activePools = proxyPools.filter((pool) => pool.isActive === true);

  const options = [
    { value: NONE, label: "No pool", hint: "Connect directly." },
    {
      value: ROTATE,
      label: "Spread across all pools",
      hint: activePools.length > 0 ? "Hands out the active pools in turn, one per connection." : "Needs at least one active pool.",
      disabled: activePools.length === 0,
    },
    ...proxyPools.map((pool) => ({
      value: pool.id,
      label: pool.name,
      hint: pool.isActive === true ? null : "Inactive",
      disabled: pool.isActive !== true,
    })),
  ];

  const apply = async () => {
    setSaving(true);
    await onApply(targets.map((connection, index) => ({
      connectionId: connection.id,
      proxyPoolId: choice === NONE ? null : choice === ROTATE ? activePools[index % activePools.length].id : choice,
    })));
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title="Assign a proxy"
      description={`Applies to ${isSelection ? "the" : "all"} ${targets.length} ${isSelection ? "selected " : ""}connections.`}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={apply} loading={saving} disabled={!choice}>Apply</Button>
        </>
      )}
    >
      <fieldset className="divide-y rounded-lg border">
        <legend className="sr-only">Proxy</legend>
        {options.map((option) => (
          <label key={option.value} className={cn("flex min-h-11 items-center gap-3 px-3 py-2 text-sm", option.disabled ? "opacity-50" : "cursor-pointer")}>
            <input
              type="radio"
              name="proxy-choice"
              className="size-4 accent-foreground"
              checked={choice === option.value}
              disabled={option.disabled || saving}
              onChange={() => setChoice(option.value)}
            />
            <span className="min-w-0">
              <span className="block truncate font-medium">{option.label}</span>
              {option.hint ? <span className="block text-[13px] text-muted-foreground">{option.hint}</span> : null}
            </span>
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}

BulkProxyModal.propTypes = {
  targets: PropTypes.array.isRequired,
  isSelection: PropTypes.bool,
  proxyPools: PropTypes.array.isRequired,
  onApply: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
