"use client";

import { useCallback, useEffect, useState } from "react";
import { notify } from "@/store/notificationStore";

/** Loads `/api/settings` once and owns every write to it. */
export function useSettings() {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      setSettings(data);
      return data;
    } catch (failure) {
      setError(failure.message || "The server did not answer");
      return null;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  /** Patch and merge the server's answer. Throws with the server's reason. */
  const save = useCallback(async (patch) => {
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The setting was not saved");
    setSettings((current) => ({ ...current, ...data }));
    return data;
  }, []);

  /** `save` for a single control: confirms or explains in a toast, returns success. */
  const change = useCallback(
    async (patch, message = "Setting saved") => {
      try {
        await save(patch);
        notify.success(message);
        return true;
      } catch (failure) {
        notify.error(failure.message, "Setting not saved");
        return false;
      }
    },
    [save],
  );

  return { settings, error, load, save, change };
}
