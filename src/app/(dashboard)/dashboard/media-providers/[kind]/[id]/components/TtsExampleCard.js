"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { ChevronDown } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { Textarea } from "@/shared/components/ui/textarea";
import { getModelKind, getModelsByProviderId } from "@/shared/constants/models";
import { AI_PROVIDERS, getProviderAlias } from "@/shared/constants/providers";
import { TTS_PROVIDER_CONFIG } from "@/shared/constants/ttsProviders";
import { GOOGLE_TTS_LANGUAGES } from "open-sse/config/googleTtsLanguages.js";
import { getTtsVoicesForModel } from "open-sse/config/ttsModels.js";
import {
  DownloadLink,
  Field,
  RequestSection,
  ResponseSection,
  SelectField,
  TextField,
  TryItCard,
  assertOk,
  shellQuote,
  shortenBase64,
  useTryIt,
} from "./exampleShared";
import { pcmToWavBlob } from "./ttsAudio";
import TtsLanguagePicker from "./TtsLanguagePicker";

const DEFAULT_FORMATS = [
  { value: "mp3", label: "MP3" },
  { value: "json", label: "JSON with base64 audio" },
];
const SAMPLE = `{
  "format": "mp3",
  "audio": "//NExAANaAIIAUAAANNNNNNNN..."
}`;

const ttsVoicesOf = (key) => getModelsByProviderId(key).filter((item) => getModelKind(item) === "tts");

function modelsFor(providerId, config) {
  const registered = ttsVoicesOf(providerId);
  if (registered.length > 0) return registered;
  const listed = config.modelKey ? getModelsByProviderId(config.modelKey) : [];
  return listed?.length ? listed : AI_PROVIDERS[providerId]?.ttsConfig?.models || [];
}

function firstModel(providerId, config) {
  const configured = AI_PROVIDERS[providerId]?.ttsConfig?.models;
  if (configured?.length) return configured[0].id;
  return config.hasModelSelector && config.modelKey ? getModelsByProviderId(config.modelKey)?.[0]?.id || "" : "";
}

/** Voices known before asking a provider. The ones grouped by language are loaded by the picker. */
function builtinVoices(providerId, config, model) {
  if (config.voiceSource !== "hardcoded") return [];
  if (config.voicesPerModel && model) return getTtsVoicesForModel(providerId, model) || [];
  return ttsVoicesOf(config.voiceKey || providerId);
}

function initialState(providerId, config) {
  const model = firstModel(providerId, config);
  const voices = builtinVoices(providerId, config, model);
  if (config.hasBrowseButton && voices.length > 0) {
    // Google: every "voice" is a language, so start on English and offer the rest in the picker.
    const start = voices.find((voice) => voice.id === "en") || voices[0];
    return { model, language: { code: start.id, name: start.name }, voices: [start], voice: start.id };
  }
  return { model, language: null, voices, voice: voices[0]?.id || config.defaultVoiceId || "" };
}

function voiceLabel(voice) {
  const details = [voice.language, voice.gender, voice.free_users_allowed === true ? "free plan" : voice.free_users_allowed === false ? "paid plan" : ""];
  const text = details.filter(Boolean).join(", ");
  return text ? `${voice.name || voice.id} (${text})` : voice.name || voice.id;
}

export function TtsExampleCard({ providerId }) {
  const alias = getProviderAlias(providerId);
  const config = TTS_PROVIDER_CONFIG[providerId] || TTS_PROVIDER_CONFIG["edge-tts"];
  const isSelfHosted = providerId === "selfhosted-tts";
  const isOllama = providerId === "ollama-local";
  const formats = config.formatOptions || DEFAULT_FORMATS;

  const tryIt = useTryIt();
  const [setup, setSetup] = useState(() => initialState(providerId, config));
  const [liveModels, setLiveModels] = useState(null);
  const [picking, setPicking] = useState(false);
  const [input, setInput] = useState("Hello, this is a text to speech test.");
  const [style, setStyle] = useState("");
  const [languageHint, setLanguageHint] = useState("");
  const [format, setFormat] = useState(config.defaultFormat || formats[0].value);
  // { url to play, download when the played file is only a wrapped copy, json }
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!config.modelsEndpoint) return undefined;
    let alive = true;
    fetch(config.modelsEndpoint)
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (alive && body?.source === "live" && body.models?.length) setLiveModels(body.models);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [config.modelsEndpoint]);

  useEffect(
    () => () => {
      for (const url of new Set([result?.url, result?.download])) if (url) URL.revokeObjectURL(url);
    },
    [result],
  );

  const models = liveModels || modelsFor(providerId, config);
  const model = liveModels && !liveModels.some((item) => item.id === setup.model) ? liveModels[0].id : setup.model;
  const voice = setup.voice.trim();

  const chooseModel = (next) =>
    setSetup((current) => {
      if (!config.voicesPerModel) return { ...current, model: next };
      // A model without preset voices (voice design, voice cloning) must not keep the last one.
      const voices = getTtsVoicesForModel(providerId, next) || [];
      return { ...current, model: next, voices, voice: voices[0]?.id || "" };
    });
  const chooseVoice = (next) => setSetup((current) => ({ ...current, voice: next }));

  const loadLanguages = async () => {
    if (config.voiceSource === "hardcoded") {
      return ttsVoicesOf(config.voiceKey || providerId)
        .map((item) => ({ code: item.id, name: item.name, voices: [item] }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    const response = await fetch(
      config.apiEndpoint || `/api/media-providers/tts/voices?provider=${providerId === "local-device" ? "local-device" : "edge-tts"}`,
    );
    const body = await response.json();
    if (body.error) throw new Error(body.error);
    return (body.languages || []).map((item) => ({ ...item, voices: body.byLang?.[item.code]?.voices || item.voices || [] }));
  };

  const modelFull = (() => {
    if (isSelfHosted && !model.trim()) return "";
    if (isSelfHosted) return [alias, model.trim(), voice].filter(Boolean).join("/");
    if (isOllama) return [alias, model.trim() || "phonon:multilingual", voice === "default" ? "" : voice].filter(Boolean).join("/");
    const parts = [config.hasModelSelector ? model : "", voice].filter(Boolean);
    return parts.length > 0 ? [alias, ...parts].join("/") : "";
  })();

  const body = {
    model: modelFull,
    input: input.trim(),
    ...(config.hasLanguageHint && languageHint ? { language: languageHint } : {}),
    ...(config.hasStyleInput && style.trim() ? { style: style.trim() } : {}),
    ...(format === "json" || format === "mp3" ? {} : { response_format: format }),
  };
  const path = `/v1/audio/speech${format === "json" ? "?response_format=json" : ""}`;
  const extension = format === "pcm" ? "pcm" : format === "wav" || isOllama ? "wav" : "mp3";

  const send = () => {
    setResult(null);
    return tryIt.run(async (headers) => {
      const response = await fetch(`/api${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      await assertOk(response);
      if (format === "json") {
        const json = await response.json();
        const audio = await fetch(`data:audio/${json.format || "mp3"};base64,${json.audio}`).then((item) => item.blob());
        setResult({ url: URL.createObjectURL(audio), json });
      } else if (format === "pcm") {
        const pcm = await response.arrayBuffer();
        setResult({ url: URL.createObjectURL(pcmToWavBlob(pcm)), download: URL.createObjectURL(new Blob([pcm], { type: "audio/pcm" })) });
      } else {
        setResult({ url: URL.createObjectURL(await response.blob()) });
      }
    });
  };

  const voiceOptions = setup.voices.map((item) => ({ value: item.id, label: voiceLabel(item) }));
  if (setup.voice && !setup.voices.some((item) => item.id === setup.voice)) voiceOptions.unshift({ value: setup.voice, label: setup.voice });

  return (
    <TryItCard>
      {isSelfHosted ? (
        <TextField label="Model" value={model} onChange={chooseModel} placeholder="kokoro" hint="The model name your server uses." code />
      ) : config.hasModelSelector && models.length > 0 ? (
        <SelectField label="Model" value={model} onChange={chooseModel} options={models.map((item) => ({ value: item.id, label: item.name || item.id }))} />
      ) : null}

      {config.hasLanguageHint ? (
        <SelectField
          label="Language"
          value={languageHint}
          onChange={setLanguageHint}
          options={[
            { value: "", label: "Detected from the text" },
            ...(config.languageOptions || GOOGLE_TTS_LANGUAGES).map((item) => (typeof item === "string" ? item : { value: item.name, label: item.name })),
          ]}
        />
      ) : null}

      {config.hasBrowseButton ? (
        <Field label="Language" htmlFor="tts-language">
          <Button id="tts-language" type="button" variant="outline" className="justify-between px-3 font-normal" onClick={() => setPicking(true)}>
            {setup.language ? <span className="truncate">{setup.language.name}</span> : <span className="text-muted-foreground">Choose a language</span>}
            <ChevronDown aria-hidden className="opacity-60" />
          </Button>
        </Field>
      ) : null}

      {setup.voices.length > 1 || (setup.voices.length === 1 && config.voiceSource !== "hardcoded") ? (
        <SelectField label="Voice" value={setup.voice} onChange={chooseVoice} options={voiceOptions} />
      ) : null}
      {config.hasVoiceIdInput ? (
        <TextField label="Voice ID" value={setup.voice} onChange={chooseVoice} placeholder={isSelfHosted || isOllama ? "default" : "Provider default"} code />
      ) : null}

      <TextField label="Text" value={input} onChange={setInput} />
      {config.hasStyleInput ? (
        <Field label="Style" htmlFor="tts-style">
          <Textarea id="tts-style" value={style} onChange={(event) => setStyle(event.target.value)} placeholder="A warm, gentle voice, speaking slowly" />
        </Field>
      ) : null}
      <SelectField label="Format" value={format} onChange={setFormat} options={formats} />

      <RequestSection
        tryIt={tryIt}
        onRun={send}
        disabled={!body.input || !modelFull}
        buildCommand={(key) =>
          [
            `curl -X POST ${shellQuote(`${tryIt.address}${path}`)}`,
            `-H "Content-Type: application/json"`,
            `-H "Authorization: Bearer ${key}"`,
            `-d ${shellQuote(JSON.stringify(body))}`,
            ...(format === "json" ? [] : [`--output speech.${extension}`]),
          ].join(" \\\n  ")
        }
      />

      <ResponseSection
        latency={tryIt.latency}
        text={result?.json ? JSON.stringify(shortenBase64(result.json), null, 2) : ""}
        copyText={result?.json ? JSON.stringify(result.json, null, 2) : ""}
        sample={format === "json" ? SAMPLE : ""}
        note={format === "json" ? "" : "The audio plays here once the request is done."}
      >
        {result ? (
          <div className="flex flex-col items-start gap-3">
            <audio controls src={result.url} className="w-full" />
            <DownloadLink href={result.download || result.url} filename={`speech.${extension}`} />
          </div>
        ) : null}
      </ResponseSection>

      {picking ? (
        <TtsLanguagePicker
          load={loadLanguages}
          selected={setup.language?.code}
          onClose={() => setPicking(false)}
          onSelect={(language) => {
            setSetup((current) => ({ ...current, language, voices: language.voices, voice: language.voices[0]?.id || current.voice }));
            setPicking(false);
          }}
        />
      ) : null}
    </TryItCard>
  );
}

TtsExampleCard.propTypes = { providerId: PropTypes.string.isRequired };
