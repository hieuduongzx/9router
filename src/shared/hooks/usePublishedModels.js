"use client";

import { useEffect, useState } from "react";

/** The published catalog: the same models and rates the gateway bills with. */
export function usePublishedModels() {
  const [state, setState] = useState({ models: [], loading: true, error: "" });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/catalog/models", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "The catalog did not load");
        setState({ models: Array.isArray(data.models) ? data.models : [], loading: false, error: "" });
      })
      .catch((reason) => {
        if (reason?.name === "AbortError") return;
        setState({ models: [], loading: false, error: reason.message || "The catalog did not load" });
      });
    return () => controller.abort();
  }, []);

  return state;
}
