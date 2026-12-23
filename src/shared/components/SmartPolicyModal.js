"use client";

import { useId, useState } from "react";
import PropTypes from "prop-types";

import Button from "./Button";
import Modal from "./Modal";
import { cn } from "@/shared/utils/cn";

const DEFAULT_THRESHOLD = 80;

const POLICIES = [
  {
    id: "smart",
    title: "Switch when the topic changes",
    note: "Recommended",
    description: "Stays on one model so the prompt cache stays warm, and switches when the router is at least 80% sure another model fits better.",
  },
  {
    id: "strict",
    title: "One model per conversation",
    description: "The router chooses on the first turn. Later turns use the same model and add no routing delay.",
  },
  {
    id: "per-turn",
    title: "Choose on every turn",
    description: "The router judges each request on its own. Best match per turn, but the prompt cache is rarely reused.",
  },
  {
    id: "custom",
    title: "Set your own threshold",
    description: "Works like the recommended policy, with the confidence you set here.",
  },
];

/** Saved thresholds are 0–1; older rows hold a percentage. */
export function thresholdPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return DEFAULT_THRESHOLD;
  return Math.round(number <= 1 ? number * 100 : number);
}

export function readSmartPolicy(strategy = {}) {
  const saved = strategy.smartPolicy || (strategy.sessionSticky === false ? "per-turn" : "smart");
  // "smart-switch-70" and "smart-switch-90" predate the custom threshold.
  const legacy = saved.match(/^smart-switch-(\d+)$/);
  if (legacy) return { policy: "custom", threshold: Number(legacy[1]) };
  return {
    policy: POLICIES.some((item) => item.id === saved) ? saved : "smart",
    threshold: thresholdPercent(strategy.confidenceThreshold),
  };
}

/** The part of a route's saved strategy that a policy choice stands for. */
export function smartPolicyPatch(policy, threshold) {
  return {
    smartPolicy: policy,
    sessionSticky: policy !== "per-turn",
    confidenceThreshold: policy === "custom" ? threshold / 100 : policy === "smart" ? 0.8 : 0,
  };
}

export function smartPolicyLabel(strategy) {
  const { policy, threshold } = readSmartPolicy(strategy);
  if (policy === "strict") return "One model per conversation";
  if (policy === "per-turn") return "Chooses on every turn";
  return `Switches at ${policy === "custom" ? threshold : DEFAULT_THRESHOLD}% confidence`;
}

export function SmartPolicyFields({ policy, threshold, onChange, disabled = false }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="When the router may switch models" className="divide-y divide-border rounded-lg border border-border">
      {POLICIES.map((item) => {
        const selected = policy === item.id;
        return (
          <div key={item.id} className="px-4 py-3">
            <label className={cn("flex items-start gap-3", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
              <input
                type="radio"
                name={name}
                checked={selected}
                disabled={disabled}
                onChange={() => onChange({ policy: item.id, threshold })}
                className="mt-0.5 size-4 shrink-0"
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
                  {item.title}
                  {item.note ? <span className="text-[13px] font-normal text-muted-foreground">{item.note}</span> : null}
                </span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">{item.description}</span>
              </span>
            </label>
            {item.id === "custom" && selected ? (
              <div className="mt-3 flex items-center gap-4 pl-7">
                <input
                  type="range"
                  min="50"
                  max="95"
                  step="1"
                  value={threshold}
                  disabled={disabled}
                  aria-label="Confidence needed to switch"
                  aria-valuetext={`${threshold}%`}
                  onChange={(event) => onChange({ policy: "custom", threshold: Number(event.target.value) })}
                  className="h-6 min-w-0 flex-1"
                />
                <span className="w-12 shrink-0 text-right text-sm font-semibold text-foreground">{threshold}%</span>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

SmartPolicyFields.propTypes = {
  policy: PropTypes.string.isRequired,
  threshold: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default function SmartPolicyModal({ isOpen, onClose, comboName, currentPolicy = "smart", currentThreshold = DEFAULT_THRESHOLD, onSave }) {
  const [value, setValue] = useState(() =>
    readSmartPolicy({ smartPolicy: currentPolicy || "smart", confidenceThreshold: currentThreshold }),
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Routing policy"
      description={comboName ? `When the router may switch models in ${comboName}.` : "When the router may switch models."}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              onSave(smartPolicyPatch(value.policy, value.threshold));
              onClose();
            }}
          >
            Save policy
          </Button>
        </>
      }
    >
      <SmartPolicyFields policy={value.policy} threshold={value.threshold} onChange={setValue} />
    </Modal>
  );
}

SmartPolicyModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  comboName: PropTypes.string,
  currentPolicy: PropTypes.string,
  currentThreshold: PropTypes.number,
  onSave: PropTypes.func.isRequired,
};
