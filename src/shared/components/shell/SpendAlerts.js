"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { BellRing } from "lucide-react";

import { saveSpendAlerts, useSpendAlerts } from "@/shared/hooks/useSpendAlerts";
import { spendState } from "@/shared/utils/spendAlerts";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import Button from "../Button";
import Input from "../Input";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { PILL } from "./pill";

const toField = (cents) => (cents === null ? "" : String(cents / 100));

/** "" is off (null); anything that is not an amount of money becomes NaN for the server to refuse. */
function toCents(text) {
  const trimmed = text.trim();
  return trimmed === "" ? null : Math.round(Number(trimmed) * 100);
}

function AlertsForm({ alerts, onDone }) {
  const [low, setLow] = useState(toField(alerts.lowBalanceCents));
  const [budget, setBudget] = useState(toField(alerts.monthlyBudgetCents));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await saveSpendAlerts({ lowBalanceCents: toCents(low), monthlyBudgetCents: toCents(budget) });
      notify.success("Spend alerts saved");
      onDone();
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  };

  const money = { type: "number", inputMode: "decimal", min: "0.01", step: "0.01", placeholder: "Off" };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div>
        <h2 className="text-sm font-semibold">Spend alerts</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">They turn the top bar red here. To stop a key from spending, give it a limit.</p>
      </div>
      <Input id="alert-low" label="Warn when the balance is under (USD)" value={low} onChange={(event) => setLow(event.target.value)} {...money} />
      <Input id="alert-budget" label="Monthly budget (USD)" value={budget} onChange={(event) => setBudget(event.target.value)} {...money} />
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" loading={saving}>Save alerts</Button>
    </form>
  );
}
AlertsForm.propTypes = { alerts: PropTypes.object.isRequired, onDone: PropTypes.func.isRequired };

export default function SpendAlerts() {
  const { alerts } = useSpendAlerts();
  const [open, setOpen] = useState(false);
  if (!alerts) return null;
  const over = spendState({ alerts })?.overBudget;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={cn(PILL, over && "text-destructive")} aria-label={over ? "Monthly budget passed. Spend alerts" : "Spend alerts"}>
          <span className="relative">
            <BellRing aria-hidden />
            {over ? <span aria-hidden className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-destructive" /> : null}
          </span>
          <span className="max-lg:hidden">{over ? "Over monthly budget" : "Spend alerts"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <AlertsForm alerts={alerts} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
