"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";

import { getModelKind, getModelsByProviderId } from "@/shared/constants/models";
import { AI_PROVIDERS, MEDIA_PROVIDER_KINDS, getProviderAlias, resolveProviderId } from "@/shared/constants/providers";
import {
  DownloadLink,
  KIND_EXAMPLE_CONFIG,
  ModelField,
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
import ExtraField, { ImageField } from "./ExtraFields";
import { readImageStream } from "@/shared/utils/readImageStream";

const SAMPLE_IMAGE = "https://pub-1fb693cb11cc46b2b2f656f51e015a2c.r2.dev/dog.png";
const SAMPLE_MASK = "https://pub-1fb693cb11cc46b2b2f656f51e015a2c.r2.dev/dog-mask.png";
// Web search and fetch are addressed by provider alone; the rest need a model.
const NEEDS_MODEL = new Set(["image", "video", "music", "imageToText", "systemone"]);

/** Edit models need a source image, so the ones that can't start without it get a public sample. */
function sampleImages(providerId, modelId) {
  if (providerId === "huggingface") return { image: SAMPLE_IMAGE };
  if (providerId !== "cloudflare-ai") return {};
  if (modelId === "@cf/runwayml/stable-diffusion-v1-5-img2img") return { image: SAMPLE_IMAGE };
  if (modelId === "@cf/runwayml/stable-diffusion-v1-5-inpainting") return { image: SAMPLE_IMAGE, mask: SAMPLE_MASK };
  return {};
}

function fieldsFor(kind, providerId) {
  const fields = KIND_EXAMPLE_CONFIG[kind]?.extraFields || [];
  const formats = kind === "webFetch" ? AI_PROVIDERS[providerId]?.fetchConfig?.formats : null;
  if (!formats?.length) return fields;
  return fields.map((field) =>
    field.key === "format" ? { ...field, options: formats, default: formats.includes(field.default) ? field.default : formats[0] } : field,
  );
}

const imageSrc = (item) => (item?.b64_json ? `data:image/png;base64,${item.b64_json}` : item?.url || "");

/** The generated image or video, or null when the response has none. */
function mediaPreview(kind, result) {
  if (!result) return null;
  // Video comes as { video: { url } } (xAI) or { data: [{ url }] }.
  const item = result.data?.data?.[0];
  const src = kind === "image" ? result.blobUrl || imageSrc(item) : kind === "video" ? result.data?.video?.url || item?.url : "";
  if (!src) return null;
  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      {kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- ephemeral data/blob URL
        <img src={src} alt="Generated result" decoding="async" className="max-w-full rounded-lg border border-border" />
      ) : (
        <video controls src={src} className="max-w-full rounded-lg border border-border" />
      )}
      <DownloadLink href={src} filename={kind === "image" ? "image.png" : "video.mp4"} />
    </div>
  );
}

/** System One answers named questions about a state; some models fill in fields instead. */
function systemoneBody(question, usesFields) {
  const instructions = question.trim();
  if (usesFields) return { fields: { summary: { type: "text", instructions: instructions || "Extract the key request summary." } } };
  return { questions: { is_urgent: { type: "noul", instructions: instructions || "Does this request require urgent attention?" } } };
}

export function GenericExampleCard({ providerId, kind }) {
  const kindConfig = MEDIA_PROVIDER_KINDS.find((item) => item.id === kind);
  const config = KIND_EXAMPLE_CONFIG[kind];
  // An alias another provider owns would route the request there, so use the ID then.
  const alias = getProviderAlias(providerId);
  const prefix = resolveProviderId(alias) === providerId ? alias : providerId;
  const models = getModelsByProviderId(providerId).filter((item) => getModelKind(item) === kind);
  const extraFields = fieldsFor(kind, providerId);

  const tryIt = useTryIt();
  const [modelId, setModelId] = useState(models[0]?.id ?? "");
  const [input, setInput] = useState(config?.defaultInput || "");
  const [question, setQuestion] = useState("Does this request require urgent attention?");
  const [image, setImage] = useState("");
  const [mask, setMask] = useState("");
  const [extras, setExtras] = useState(() => Object.fromEntries(extraFields.map((field) => [field.key, field.default ?? ""])));
  const [output, setOutput] = useState("json");
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState("");
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState(null);
  const [partial, setPartial] = useState(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/providers/client")
      .then((response) => response.json())
      .then((body) => alive && setAccounts((body.connections || []).filter((item) => item.provider === providerId && item.isActive !== false)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [providerId]);

  const blobUrl = result?.blobUrl;
  useEffect(() => () => blobUrl && URL.revokeObjectURL(blobUrl), [blobUrl]);

  if (!kindConfig || !config) return null;

  const model = models.find((item) => item.id === modelId);
  const canEdit = model?.capabilities?.includes("edit");
  const canMask = model?.capabilities?.includes("mask");
  const samples = sampleImages(providerId, modelId);
  const shownFields = extraFields.filter((field) => models.length === 0 || model?.params?.includes(field.key));
  const needsModel = NEEDS_MODEL.has(kind);
  const modelFull = needsModel ? (modelId.trim() ? `${prefix}/${modelId.trim()}` : "") : prefix;

  const body = {
    model: modelFull,
    [config.bodyKey]: input,
    ...config.extraBody,
    ...Object.fromEntries(shownFields.map((field) => [field.key, extras[field.key]]).filter(([, value]) => value !== "" && value != null && !Number.isNaN(value))),
    ...(kind === "systemone" ? systemoneBody(question, model?.payloadShape === "fields") : {}),
    ...(canEdit && (image.trim() || samples.image) ? { image: image.trim() || samples.image } : {}),
    ...(canMask && (mask.trim() || samples.mask) ? { mask_image: mask.trim() || samples.mask } : {}),
  };
  if (kind === "systemone" && body.fields) delete body.questions;

  const wantsFile = kind === "image" && output === "binary";
  const streams = kind === "image" && providerId === "codex" && !wantsFile;
  const path = `${kindConfig.endpoint.path}${wantsFile ? "?response_format=binary" : ""}`;
  const extraHeaders = { ...(accountId ? { "x-connection-id": accountId } : {}), ...(streams ? { Accept: "text/event-stream" } : {}) };

  const send = () => {
    setResult(null);
    setProgress(null);
    setPartial(null);
    return tryIt.run(async (headers) => {
      const response = await fetch(`/api${path}`, {
        method: kindConfig.endpoint.method,
        headers: { "Content-Type": "application/json", ...headers, ...extraHeaders },
        body: JSON.stringify(body),
      });
      await assertOk(response);
      const type = response.headers.get("content-type") || "";
      if (type.startsWith("image/")) {
        const blob = await response.blob();
        setResult({ data: { binary: true, mime: type, size: blob.size }, blobUrl: URL.createObjectURL(blob) });
      } else if (type.includes("text/event-stream") && response.body) {
        const data = await readImageStream(response, { onProgress: setProgress, onPartial: setPartial });
        if (!data) throw new Error("The stream ended without a result");
        setResult({ data });
      } else {
        setResult({ data: await response.json() });
      }
    });
  };

  return (
    <TryItCard>
      {needsModel ? <ModelField models={models} value={modelId} onChange={setModelId} /> : null}
      <TextField label={config.inputLabel} value={input} onChange={setInput} placeholder={config.inputPlaceholder} />
      {kind === "systemone" ? <TextField label="Question" value={question} onChange={setQuestion} placeholder="What the model should decide" /> : null}
      {canEdit ? <ImageField label="Reference image" value={image} onChange={setImage} fallback={samples.image} /> : null}
      {canMask ? <ImageField label="Mask image" value={mask} onChange={setMask} fallback={samples.mask} /> : null}
      {shownFields.map((field) => (
        <ExtraField key={field.key} field={field} value={extras[field.key]} onChange={(value) => setExtras((current) => ({ ...current, [field.key]: value }))} />
      ))}
      {kind === "image" ? (
        <SelectField
          label="Return the image as"
          value={output}
          onChange={setOutput}
          options={[
            { value: "json", label: "JSON" },
            { value: "binary", label: "Image file" },
          ]}
        />
      ) : null}
      {accounts.length > 0 ? (
        <SelectField
          label="Account"
          value={accountId}
          onChange={setAccountId}
          options={[
            { value: "", label: "Chosen by priority" },
            ...accounts.map((item) => {
              const plan = item.providerSpecificData?.chatgptPlanType;
              const name = item.email || item.name || item.id.slice(0, 8);
              return { value: item.id, label: plan ? `${name} (${plan})` : name };
            }),
          ]}
        />
      ) : null}

      <RequestSection
        tryIt={tryIt}
        onRun={send}
        disabled={!input.trim() || !modelFull}
        buildCommand={(key, forScreen) =>
          [
            `curl -X ${kindConfig.endpoint.method} ${shellQuote(`${tryIt.address}${path}`)}`,
            `-H "Content-Type: application/json"`,
            `-H "Authorization: Bearer ${key}"`,
            ...Object.entries(extraHeaders).map(([name, value]) => `-H "${name}: ${value}"`),
            `-d ${shellQuote(JSON.stringify(forScreen ? shortenBase64(body) : body))}`,
            ...(wantsFile ? ["--output image.png"] : []),
          ].join(" \\\n  ")
        }
      />

      {streams && tryIt.running ? (
        <p className="text-sm text-muted-foreground" role="status">
          <span>{progress?.stage || "Starting"}</span>
          {progress?.bytesReceived ? <span>{` ${(progress.bytesReceived / 1024).toFixed(1)} KB`}</span> : null}
        </p>
      ) : null}
      {partial?.b64_json && !result ? (
        // eslint-disable-next-line @next/next/no-img-element -- transient base64 frame
        <img src={imageSrc(partial)} alt="Preview of the image so far" className="max-w-full rounded-lg border border-border opacity-80" />
      ) : null}

      <ResponseSection latency={tryIt.latency} text={result ? JSON.stringify(shortenBase64(result.data), null, 2) : ""} sample={config.defaultResponse}>
        {mediaPreview(kind, result)}
      </ResponseSection>
    </TryItCard>
  );
}

GenericExampleCard.propTypes = { providerId: PropTypes.string.isRequired, kind: PropTypes.string.isRequired };
