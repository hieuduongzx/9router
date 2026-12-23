"use client";

import { useId, useState } from "react";
import PropTypes from "prop-types";
import { TriangleAlert } from "lucide-react";

import { Input } from "@/shared/components/ui/input";
import { Switch } from "@/shared/components/ui/switch";
import { cn } from "@/shared/utils/cn";

/** A titled group of rows. */
export function SettingGroup({ title, description, children }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      {title ? (
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          {description ? <p className="mt-0.5 max-w-[70ch] text-sm text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}
      <div className="divide-y divide-border rounded-xl border border-border bg-card">{children}</div>
    </section>
  );
}

SettingGroup.propTypes = { title: PropTypes.node, description: PropTypes.node, children: PropTypes.node };

/** The plain statement of what a risky setting exposes. */
export function RiskNote({ tone = "warning", children }) {
  return (
    <p className="mt-2 flex items-start gap-2 text-[13px] text-foreground">
      <TriangleAlert
        aria-hidden
        className={cn("mt-0.5 size-4 shrink-0", tone === "destructive" ? "text-destructive" : "text-warning")}
      />
      <span>{children}</span>
    </p>
  );
}

RiskNote.propTypes = { tone: PropTypes.oneOf(["warning", "destructive"]), children: PropTypes.node };

/** Name and explanation left, control right. `stack` drops the control below on phones. */
export function SettingRow({ title, titleId, htmlFor, description, note, stack = false, children }) {
  const Title = htmlFor ? "label" : "p";
  return (
    <div
      className={cn(
        "flex gap-x-8 gap-y-3 px-5 py-4 sm:px-6",
        stack ? "flex-col sm:flex-row sm:items-center sm:justify-between" : "items-center justify-between",
      )}
    >
      <div className="min-w-0 max-w-[62ch]">
        <Title id={titleId} htmlFor={htmlFor} className="block text-sm font-semibold">
          {title}
        </Title>
        {description ? <div className="mt-1 text-sm text-muted-foreground">{description}</div> : null}
        {note}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}

SettingRow.propTypes = {
  title: PropTypes.node.isRequired,
  titleId: PropTypes.string,
  htmlFor: PropTypes.string,
  description: PropTypes.node,
  note: PropTypes.node,
  stack: PropTypes.bool,
  children: PropTypes.node,
};

/** An on/off row. `onChange` may return a promise; the switch locks until it settles. */
export function ToggleSetting({ title, description, note, checked, onChange, disabled = false }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const toggle = async (next) => {
    setBusy(true);
    try {
      await onChange(next);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingRow title={title} htmlFor={id} description={description} note={note}>
      <Switch id={id} size="lg" checked={checked} disabled={disabled || busy} onCheckedChange={toggle} />
    </SettingRow>
  );
}

ToggleSetting.propTypes = {
  title: PropTypes.node.isRequired,
  description: PropTypes.node,
  note: PropTypes.node,
  checked: PropTypes.bool.isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

/** A number row that saves on blur or Enter, so half-typed values are never sent. */
export function NumberSetting({ title, description, note, value, min = 0, max, step = 1, prefix, unit, onCommit }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const commit = async () => {
    if (draft === null) return;
    const next = Number(draft);
    const whole = step === 1;
    if (draft.trim() === "" || !Number.isFinite(next) || next < min || (max !== undefined && next > max) || (whole && !Number.isInteger(next))) {
      const kind = whole ? "whole number" : "number";
      setError(max === undefined ? `Enter a ${kind}, ${min} or more.` : `Enter a ${kind} from ${min} to ${max}.`);
      return;
    }
    setError("");
    if (next === value) {
      setDraft(null);
      return;
    }
    setBusy(true);
    try {
      await onCommit(next);
      setDraft(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingRow title={title} htmlFor={id} description={description} note={note} stack>
      <div className="flex flex-col gap-1 sm:items-end">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          {prefix ? <span>{prefix}</span> : null}
          <Input
            id={id}
            type="number"
            inputMode={step === 1 ? "numeric" : "decimal"}
            min={min}
            max={max}
            step={step}
            value={draft ?? String(value)}
            disabled={busy}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                setDraft(null);
                setError("");
              }
            }}
            className="w-28 text-right"
          />
          {unit ? <span>{unit}</span> : null}
        </span>
        {error ? <span id={`${id}-error`} role="alert" className="text-[13px] text-destructive">{error}</span> : null}
      </div>
    </SettingRow>
  );
}

NumberSetting.propTypes = {
  title: PropTypes.node.isRequired,
  description: PropTypes.node,
  note: PropTypes.node,
  value: PropTypes.number.isRequired,
  min: PropTypes.number,
  max: PropTypes.number,
  step: PropTypes.number,
  prefix: PropTypes.node,
  unit: PropTypes.node,
  onCommit: PropTypes.func.isRequired,
};

/** Result of a save or a connection test, printed beside the buttons that caused it. */
export function StatusLine({ status }) {
  if (!status?.message) return null;
  const failed = status.type === "error";
  return (
    <p role={failed ? "alert" : "status"} className={cn("text-sm", failed ? "text-destructive" : "text-success")}>
      {status.message}
    </p>
  );
}

StatusLine.propTypes = { status: PropTypes.shape({ type: PropTypes.string, message: PropTypes.string }) };
