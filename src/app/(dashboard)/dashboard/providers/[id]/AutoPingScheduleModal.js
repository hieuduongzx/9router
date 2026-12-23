"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Button, Input, Modal, SegmentedControl } from "@/shared/components";
import { connectionName } from "../connectionHealth";
import {
  PING_SCHEDULE_DEFAULTS,
  getLocalTimezone,
  getScheduleSlotLabels,
  maxSlotsPerDay,
  parseAnchor,
} from "@/shared/services/quotaPingSchedule";

const MODE_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "reset", label: "On reset" },
  { value: "schedule", label: "On a schedule" },
];

function toFormState(schedule, reactive) {
  return {
    mode: schedule?.enabled === true ? "schedule" : reactive === true ? "reset" : "off",
    anchor: schedule?.anchor || PING_SCHEDULE_DEFAULTS.anchor,
    timezone: getLocalTimezone(),
    windowHours: String(schedule?.windowHours ?? PING_SCHEDULE_DEFAULTS.windowHours),
    slotsPerDay: String(schedule?.slotsPerDay ?? PING_SCHEDULE_DEFAULTS.slotsPerDay),
  };
}

export default function AutoPingScheduleModal({ isOpen, onClose, onSave, connection, reactive = false, schedule = null }) {
  // Mounted only while the modal is open, so the initial state is always fresh.
  const [form, setForm] = useState(() => toFormState(schedule, reactive));

  const windowHours = Number(form.windowHours);
  const slotsPerDay = Number(form.slotsPerDay);
  const anchorValid = Boolean(parseAnchor(form.anchor));
  const windowValid = Number.isFinite(windowHours) && windowHours >= 0.5 && windowHours <= 24;
  const slotsMax = windowValid ? maxSlotsPerDay(windowHours) : 24;
  const slotsValid = Number.isInteger(slotsPerDay) && slotsPerDay >= 1 && slotsPerDay <= slotsMax;
  const canSaveSchedule = anchorValid && windowValid && slotsValid;
  const canSave = form.mode !== "schedule" || canSaveSchedule;

  const previewSlots = canSaveSchedule
    ? getScheduleSlotLabels({ enabled: true, ...form, windowHours, slotsPerDay })
    : [];

  // Last slot's window end — the moment coverage stops until the next anchor.
  const coverageEnd = previewSlots.length && windowValid
    ? (() => {
      const { hour, minute } = parseAnchor(form.anchor);
      const total = Math.round(hour * 60 + minute + slotsPerDay * windowHours * 60) % 1440;
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    })()
    : "";

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      reactive: form.mode === "reset",
      schedule: form.mode === "schedule"
        ? {
          enabled: true,
          anchor: form.anchor,
          timezone: form.timezone,
          windowHours,
          slotsPerDay,
        }
        : { enabled: false },
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Auto-ping"
      description="Sends a tiny request so this account's 5-hour quota window starts when you want it to."
      size="lg"
      footer={(
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!canSave}>Save</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 truncate text-sm font-medium">{connection ? connectionName(connection, true) : null}</span>
          <SegmentedControl ariaLabel="When to ping" options={MODE_OPTIONS} value={form.mode} onChange={(mode) => update({ mode })} />
        </div>

        {form.mode === "off" ? (
          <p className="text-sm text-muted-foreground">Nothing is sent. The window starts with your first request.</p>
        ) : null}
        {form.mode === "reset" ? (
          <p className="text-sm text-muted-foreground">Pings as soon as the window resets, so the next one starts straight away.</p>
        ) : null}
        {form.mode === "schedule" ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="First ping"
                type="time"
                value={form.anchor}
                onChange={(e) => update({ anchor: e.target.value })}
                error={anchorValid ? "" : "Use HH:MM"}
              />
              <Input
                label="Window (hours)"
                type="number"
                min="0.5"
                max="24"
                step="0.5"
                value={form.windowHours}
                onChange={(e) => update({ windowHours: e.target.value })}
                error={windowValid ? "" : "Between 0.5 and 24"}
              />
              <Input
                label="Pings per day"
                type="number"
                min="1"
                max={String(slotsMax)}
                step="1"
                value={form.slotsPerDay}
                onChange={(e) => update({ slotsPerDay: e.target.value })}
                error={slotsValid ? "" : `Between 1 and ${slotsMax}`}
                hint={slotsValid ? `At most ${slotsMax}` : ""}
              />
            </div>
            {previewSlots.length > 0 ? (
              <div className="rounded-lg bg-muted px-4 py-3 text-sm">
                <p className="font-medium tabular-nums">{previewSlots.join(", ")}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {`${form.timezone}. Covers ${previewSlots[0]} to ${coverageEnd}, then waits until ${previewSlots[0]} the next day.`}
                </p>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  );
}

AutoPingScheduleModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  connection: PropTypes.object,
  reactive: PropTypes.bool,
  schedule: PropTypes.object,
};
