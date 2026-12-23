"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import { getModelKind, getModelsByProviderId } from "@/shared/constants/models";
import { getProviderAlias, isCustomEmbeddingProvider } from "@/shared/constants/providers";
import { DEFAULT_INPUT_TYPE, INPUT_TYPE_VALUES } from "open-sse/config/embeddingParams.js";
import { ModelField, RequestSection, ResponseSection, SelectField, TextField, TryItCard, assertOk, shellQuote, useTryIt } from "./exampleShared";

const SAMPLE = `{
  "object": "list",
  "data": [{
    "object": "embedding",
    "index": 0,
    "embedding": [0.002301, -0.019212, 0.004815, ...]
  }],
  "model": "...",
  "usage": { "prompt_tokens": 9, "total_tokens": 9 }
}`;

/** Shows the first four values of each vector and how long it is. */
function shortenVectors(data) {
  return {
    ...data,
    data: (data.data || []).map((item) =>
      Array.isArray(item.embedding) && item.embedding.length > 4
        ? { ...item, embedding: [...item.embedding.slice(0, 4).map((value) => Number(value.toFixed(6))), `... (${item.embedding.length} dims)`] }
        : item,
    ),
  };
}

export function EmbeddingExampleCard({ providerId, customAlias }) {
  const isCustom = isCustomEmbeddingProvider(providerId);
  const alias = isCustom ? customAlias || providerId : getProviderAlias(providerId);
  const models = isCustom ? [] : getModelsByProviderId(providerId).filter((model) => getModelKind(model) === "embedding");
  const tryIt = useTryIt();
  const [model, setModel] = useState(models[0]?.id ?? "");
  const [input, setInput] = useState("The quick brown fox jumps over the lazy dog");
  const [dimensions, setDimensions] = useState("");
  const [inputType, setInputType] = useState(DEFAULT_INPUT_TYPE);
  const [result, setResult] = useState(null);

  // Asymmetric models (NVIDIA's, for example) need to know if the text is a query or a document.
  const needsInputType = models.find((item) => item.id === model)?.params?.includes("input_type");
  const body = {
    model: model.trim() ? `${alias}/${model.trim()}` : "",
    input: input.trim(),
    ...(Number(dimensions) > 0 ? { dimensions: Number(dimensions) } : {}),
    ...(needsInputType ? { input_type: inputType } : {}),
  };

  const send = () => {
    setResult(null);
    return tryIt.run(async (headers) => {
      const response = await fetch("/api/v1/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      await assertOk(response);
      setResult(await response.json());
    });
  };

  return (
    <TryItCard>
      <ModelField models={models} value={model} onChange={setModel} placeholder="text-embedding-3-small" />
      <TextField label="Text" value={input} onChange={setInput} />
      {needsInputType ? <SelectField label="Input type" value={inputType} onChange={setInputType} options={INPUT_TYPE_VALUES} /> : null}
      <TextField label="Dimensions" type="number" min="1" value={dimensions} onChange={setDimensions} placeholder="Model default" />
      <RequestSection
        tryIt={tryIt}
        onRun={send}
        disabled={!body.input || !body.model}
        buildCommand={(key) => `curl -X POST ${tryIt.address}/v1/embeddings \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${key}" \\
  -d ${shellQuote(JSON.stringify(body))}`}
      />
      <ResponseSection
        latency={tryIt.latency}
        text={result ? JSON.stringify(shortenVectors(result), null, 2) : ""}
        copyText={result ? JSON.stringify(result, null, 2) : ""}
        sample={SAMPLE}
      />
    </TryItCard>
  );
}

EmbeddingExampleCard.propTypes = { providerId: PropTypes.string.isRequired, customAlias: PropTypes.string };
