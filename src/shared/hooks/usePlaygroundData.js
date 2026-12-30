"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { imageModelId, imageModelsForKey } from "@/shared/constants/imageModels";

/** Refresh grants changed in another tab without discarding a draft or result. */
function useAccountList(url, field, message) {
  const [state, setState] = useState({ [field]: [], loading: true, error: "" });
  const pending = useRef(null);
  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const response = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error();
      const data = (await response.json())[field];
      if (!Array.isArray(data)) throw new Error();
      if (!controller.signal.aborted) setState({ [field]: data, loading: false, error: "" });
    } catch {
      if (!controller.signal.aborted) setState({ [field]: [], loading: false, error: message });
    }
  }, [url, field, message]);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(initial);
      pending.current?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  return { ...state, refresh };
}

export function useImageModels({ manage = false } = {}) {
  return useAccountList(`/api/account/image-models${manage ? "?manage=1" : ""}`, "models", "Image models did not load.");
}

export function usePlaygroundKeys() {
  const { keys, ...state } = useAccountList("/api/keys", "keys", "Your API keys did not load");
  return { ...state, keys: keys.filter((key) => key.isActive !== false) };
}

// The form and the code preview must refer to the same selection, including
// when a change of key makes the previously selected model unavailable.
export function useImageForm(catalog, apiKey, initialModel) {
  const [draft, setDraft] = useState({ prompt: "", size: "auto", quality: "auto", format: "png", references: [] });
  const [chosen, setChosen] = useState(() => imageModelId(initialModel));
  // An account without a key can still read examples for published models.
  // Once a key is selected, its grants also govern the preview.
  const models = apiKey ? imageModelsForKey(catalog.models, apiKey) : catalog.models;
  const model = chosen ? models.find((entry) => entry.id === chosen) : models[0];
  const update = (fields) => setDraft((current) => ({ ...current, ...fields }));
  return { draft, update, models, model, setChosen };
}
