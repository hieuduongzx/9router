"use client";

import { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Plus } from "lucide-react";
import { EmptyState } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { getModelKind, getModelsByProviderId } from "@/shared/constants/models";
import { getProviderAlias } from "@/shared/constants/providers";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { applyQoderModelNames } from "@/shared/utils/providerCustomModels";
import { useNotificationStore } from "@/store/notificationStore";
import AddCustomModelModal from "../[id]/AddCustomModelModal";
import ModelRow from "../[id]/ModelRow";
import { requestJson } from "../request";

/** The models of a media provider, limited to one kind when `kindFilter` is set. */
export default function ModelsCard({ providerId, kindFilter, providerAliasOverride }) {
  const notify = useNotificationStore();
  const { copied, copy } = useCopyToClipboard();
  const [customModels, setCustomModels] = useState([]);
  const [results, setResults] = useState({});
  const [testingId, setTestingId] = useState(null);
  const [testError, setTestError] = useState("");
  const [adding, setAdding] = useState(false);

  const alias = providerAliasOverride || getProviderAlias(providerId);
  const kind = kindFilter || "llm";

  const reload = useCallback(async () => {
    try {
      setCustomModels((await requestJson("/api/models/custom", {}, "Could not load custom models")).models || []);
    } catch (error) {
      notify.error(error.message);
    }
  }, [notify]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  const builtIn = getModelsByProviderId(providerId).filter((model) =>
    !kindFilter || (model.kinds ? model.kinds.includes(kindFilter) : getModelKind(model, "llm") === kindFilter));
  const custom = customModels.filter((model) =>
    model.providerAlias === alias && getModelKind(model, "llm") === kind && !builtIn.some((entry) => entry.id === model.id));
  const rows = [
    ...applyQoderModelNames(builtIn, customModels, alias),
    ...custom.map((model) => ({ ...model, isCustom: true })),
  ];

  const announceChange = async () => {
    await reload();
    window.dispatchEvent(new CustomEvent("customModelChanged"));
  };

  const add = async (id) => {
    if (rows.some((row) => row.id === id)) {
      notify.warning(`${id} is already in the list`);
      return false;
    }
    try {
      await requestJson("/api/models/custom", { method: "POST", body: { providerAlias: alias, id, type: kind } }, "Could not add the model");
      await announceChange();
      setAdding(false);
      return true;
    } catch (error) {
      notify.error(error.message);
      return false;
    }
  };

  const remove = async (id) => {
    try {
      const query = new URLSearchParams({ providerAlias: alias, id, type: kind });
      await requestJson(`/api/models/custom?${query}`, { method: "DELETE" }, "Could not remove the model");
      await announceChange();
    } catch (error) {
      notify.error(error.message);
    }
  };

  const test = async (id) => {
    if (testingId) return;
    setTestingId(id);
    let error = "";
    try {
      const response = await fetch("/api/models/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: `${alias}/${id}`, kind: kindFilter }),
      });
      const data = await response.json();
      if (!data.ok) error = data.error || "The model didn't answer";
    } catch {
      error = "Network error";
    }
    setResults((previous) => ({ ...previous, [id]: error ? "error" : "ok" }));
    setTestError(error ? `${id}: ${error}` : "");
    setTestingId(null);
  };

  return (
    <section aria-labelledby={`media-models-${providerId}`} className="rounded-lg border bg-card">
      <div className="flex items-start justify-between gap-3 px-4 py-4 sm:px-5">
        <h2 id={`media-models-${providerId}`} className="text-base font-semibold">Models</h2>
        <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus />Add model</Button>
      </div>
      {testError ? (
        <Alert variant="destructive" className="mx-4 mb-4 w-auto sm:mx-5">
          <AlertDescription><p className="max-w-full break-words">{testError}</p></AlertDescription>
        </Alert>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState compact className="border-t" title="No models yet" description="Add one by the name the provider uses." />
      ) : (
        <ul className="divide-y border-t">
          {rows.map((row) => (
            <ModelRow
              key={`${row.isCustom ? "custom" : "builtIn"}-${row.id}`}
              callName={`${alias}/${row.id}`}
              name={row.name && row.name !== row.id ? row.name : ""}
              isFree={Boolean(row.isFree)}
              testStatus={results[row.id]}
              testing={testingId === row.id}
              copied={copied === `media-${row.id}`}
              onCopy={() => copy(`${alias}/${row.id}`, `media-${row.id}`)}
              onTest={() => test(row.id)}
              onRemove={row.isCustom ? () => remove(row.id) : undefined}
            />
          ))}
        </ul>
      )}
      {adding ? <AddCustomModelModal storageAlias={alias} displayAlias={alias} kind={kind} example="model-name" onSave={add} onClose={() => setAdding(false)} /> : null}
    </section>
  );
}

ModelsCard.propTypes = {
  providerId: PropTypes.string.isRequired,
  kindFilter: PropTypes.string, // e.g. "tts", "embedding" — filters models shown
  providerAliasOverride: PropTypes.string, // override alias (e.g. for custom-embedding nodes using prefix)
};
