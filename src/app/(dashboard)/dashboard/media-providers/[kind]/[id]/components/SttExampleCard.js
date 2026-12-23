"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";

import { getModelKind, getModelsByProviderId } from "@/shared/constants/models";
import { getProviderAlias } from "@/shared/constants/providers";
import { CheckField, Field, ModelField, RequestSection, ResponseSection, SelectField, TextField, TryItCard, assertOk, useTryIt } from "./exampleShared";

const SAMPLE = `{\n  "text": "Hello world..."\n}`;
const GRANULARITIES = [
  { value: "", label: "Provider default" },
  { value: "word", label: "Word" },
  { value: "character", label: "Character" },
  { value: "none", label: "None" },
];

export function SttExampleCard({ providerId }) {
  const alias = getProviderAlias(providerId);
  const builtin = getModelsByProviderId(providerId).filter((item) => getModelKind(item) === "stt");
  const [custom, setCustom] = useState([]);
  const models = [...builtin, ...custom];
  const tryIt = useTryIt();
  const [model, setModel] = useState(builtin[0]?.id ?? "");
  const [file, setFile] = useState(null);
  const [options, setOptions] = useState({
    language: "",
    prompt: "",
    response_format: "json",
    temperature: "",
    timestamps_granularity: "",
    tag_audio_events: false,
    diarize: false,
    num_speakers: "",
  });
  const [result, setResult] = useState(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/models/custom", { cache: "no-store" })
        .then((response) => response.json())
        .then((body) => setCustom((body.models || []).filter((item) => getModelKind(item) === "stt" && item.providerAlias === alias)))
        .catch(() => {});
    load();
    window.addEventListener("focus", load);
    window.addEventListener("customModelChanged", load);
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener("customModelChanged", load);
    };
  }, [alias]);

  // With custom models only, the first one is the choice until another is picked.
  const modelId = model || custom[0]?.id || "";
  const selectedModelObj = models.find((item) => item.id === modelId);
  const params = Array.isArray(selectedModelObj?.params) ? selectedModelObj.params : [];
  const responseFormats = selectedModelObj?.responseFormats || ["json", "text", "srt", "verbose_json", "vtt"];
  const responseFormat = responseFormats.includes(options.response_format) ? options.response_format : responseFormats[0];
  const set = (key) => (value) => setOptions((current) => ({ ...current, [key]: value }));
  const has = (key) => params.includes(key);

  // Only parameters the model declares are sent. Speaker labels and a speaker
  // count exclude each other upstream, so labels win.
  const fields = Object.entries({ ...options, response_format: responseFormat })
    .filter(([key, value]) => has(key) && value && !(key === "num_speakers" && has("diarize") && options.diarize))
    .map(([key, value]) => [key, String(value)]);
  const modelFull = modelId ? `${alias}/${modelId}` : "";

  const send = () => {
    setResult(null);
    return tryIt.run(async (headers) => {
      const form = new FormData();
      form.append("file", file);
      form.append("model", modelFull);
      for (const [key, value] of fields) form.append(key, value);
      const response = await fetch("/api/v1/audio/transcriptions", { method: "POST", headers, body: form });
      await assertOk(response);
      const isJson = (response.headers.get("content-type") || "").includes("application/json");
      setResult(isJson ? JSON.stringify(await response.json(), null, 2) : await response.text());
    });
  };

  return (
    <TryItCard>
      <ModelField models={models} value={modelId} onChange={setModel} />
      <Field label="Audio file" htmlFor="stt-file" hint={file ? `${(file.size / 1024).toFixed(1)} KB` : undefined}>
        <input
          id="stt-file"
          type="file"
          accept="audio/*,video/mp4,.m4a,.mp3,.wav,.ogg,.flac,.webm,.opus"
          onChange={(event) => setFile(event.target.files?.[0] || null)}
          className="w-full min-w-0 text-sm text-muted-foreground file:mr-3 file:h-9 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-input file:bg-card file:px-3 file:text-sm file:font-semibold file:text-foreground hover:file:bg-accent"
        />
      </Field>
      {has("language") ? <TextField label="Language" value={options.language} onChange={set("language")} placeholder="Detected from the audio" hint="A code such as en, vi or ja." /> : null}
      {has("prompt") ? <TextField label="Prompt" value={options.prompt} onChange={set("prompt")} placeholder="Names or terms to expect" /> : null}
      {has("temperature") ? <TextField label="Temperature" type="number" step="0.1" min="0" max="1" value={options.temperature} onChange={set("temperature")} placeholder="0" /> : null}
      {has("response_format") ? <SelectField label="Response format" value={responseFormat} onChange={set("response_format")} options={responseFormats} /> : null}
      {has("timestamps_granularity") ? <SelectField label="Timestamps" value={options.timestamps_granularity} onChange={set("timestamps_granularity")} options={GRANULARITIES} /> : null}
      {has("tag_audio_events") ? <CheckField label="Mark sounds such as [laughter] and [applause]" checked={options.tag_audio_events} onChange={set("tag_audio_events")} /> : null}
      {has("diarize") ? <CheckField label="Label speakers automatically" checked={options.diarize} onChange={set("diarize")} /> : null}
      {has("num_speakers") ? (
        <TextField label="Number of speakers" type="number" min="1" max="32" value={options.num_speakers} onChange={set("num_speakers")} disabled={has("diarize") && options.diarize} placeholder="Detected from the audio" />
      ) : null}
      <RequestSection
        tryIt={tryIt}
        onRun={send}
        disabled={!file || !modelFull}
        buildCommand={(key) =>
          [
            `curl -X POST ${tryIt.address}/v1/audio/transcriptions`,
            `-H "Authorization: Bearer ${key}"`,
            `-F "file=@${file?.name || "audio.mp3"}"`,
            `-F "model=${modelFull}"`,
            ...fields.map(([name, value]) => `-F "${name}=${value.replaceAll('"', '\\"')}"`),
          ].join(" \\\n  ")
        }
      />
      <ResponseSection latency={tryIt.latency} text={result || ""} sample={SAMPLE} />
    </TryItCard>
  );
}

SttExampleCard.propTypes = { providerId: PropTypes.string.isRequired };
