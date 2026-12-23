"use client";

import { useState } from "react";

import Button from "@/shared/components/Button";
import { ConfirmModal } from "@/shared/components/Modal";
import Select from "@/shared/components/Select";
import { notify } from "@/store/notificationStore";
import { SettingGroup, SettingRow } from "./SettingRow";

const RANGES = [
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

export default function SystemSection() {
  const [range, setRange] = useState("24h");
  const [building, setBuilding] = useState(false);
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);

  const downloadBundle = async () => {
    setBuilding(true);
    let objectUrl = "";
    try {
      const response = await fetch(`/api/debug/bundle?period=${range}`, { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "The debug file could not be created");
      }
      const name = (response.headers.get("Content-Disposition") || "").match(/filename="([^"]+)"/)?.[1];
      objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = name || "router2k-debug.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (failure) {
      notify.error(failure.message);
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setBuilding(false);
    }
  };

  const shutDown = async () => {
    setStopping(true);
    try {
      const response = await fetch("/api/version/shutdown", { method: "POST" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        notify.error(body.error || "The server refused to shut down");
        setStopping(false);
        return;
      }
    } catch {
      // The connection drops when the server exits before it answers.
    }
    setStopping(false);
    setShutdownOpen(false);
    setStopped(true);
  };

  return (
    <>
      <SettingGroup title="Diagnostics">
        <SettingRow
          title="Debug file"
          description="Environment, routes, recent requests and a usage summary in one JSON file, to attach to a bug report. Keys, tokens and passwords are removed. Prompts and answers are not, so read it before you send it."
          stack
        >
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Debug file time range" value={range} onChange={(event) => setRange(event.target.value)} options={RANGES} className="w-40" />
            <Button variant="outline" icon="download" loading={building} onClick={downloadBundle}>Download</Button>
          </div>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Shut down">
        <SettingRow
          title="Stop the server"
          description={stopped ? "The server is stopping. Start it again from the machine it runs on." : "Every request fails until someone starts it again from the machine it runs on."}
          stack
        >
          <Button variant="outline" icon="power_settings_new" className="text-destructive" disabled={stopped} onClick={() => setShutdownOpen(true)}>
            Shut down
          </Button>
        </SettingRow>
      </SettingGroup>

      <ConfirmModal
        isOpen={shutdownOpen}
        onClose={() => setShutdownOpen(false)}
        onConfirm={shutDown}
        title="Shut down the server?"
        message="Requests in progress are cut off, and every API key stops working until the server is started again. You can't start it from this page."
        confirmText="Shut down"
        loading={stopping}
      />
    </>
  );
}
