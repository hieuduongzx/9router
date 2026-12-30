import { readImageStream } from "@/shared/utils/readImageStream.js";
import { referenceLimitError, referenceMime, referenceName } from "@/shared/utils/imageReferences.js";

export const MAX_PROMPT = 4000;
export const IMAGE_SIZES = [
  { value: "auto", label: "Auto" },
  { value: "1024x1024", label: "1:1" },
  { value: "1536x1024", label: "3:2" },
  { value: "1024x1536", label: "2:3" },
];
export const IMAGE_QUALITY = [
  { value: "auto", label: "Auto" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
export const IMAGE_FORMATS = ["png", "jpeg", "webp"].map((value) => ({ value, label: value.toUpperCase() }));

export function imageError(status) {
  switch (status) {
    case 400:
    case 422: return "Check the prompt or try automatic size and quality.";
    case 401: return "This key is invalid or expired. Choose another key.";
    case 402: return "Top up your balance to create images.";
    case 403: return "This key cannot use that image model.";
    case 404: return "This image model is no longer available.";
    case 413: return "The uploaded images are too large.";
    case 415: return "Use a valid PNG, JPEG or WebP image.";
    case 429: return "The key or model reached a limit. Check Usage or try again later.";
    case 503: return "Image generation is busy. Try again later.";
    default: return "No image came back. Check the request in Logs before trying again.";
  }
}

// Keep image bytes out of localStorage, chat history, and long data: URLs in
// the DOM. Only raster formats can become downloadable local object URLs.
function decodePhoto(encoded) {
  let bytes;
  if (typeof Uint8Array.fromBase64 === "function") {
    bytes = Uint8Array.fromBase64(encoded);
  } else {
    const binary = atob(encoded);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  }
  const type = referenceMime(bytes);
  if (!type) throw new Error("No image");
  return new Blob([bytes], { type });
}

export function imagePayload({ model, prompt, size, quality, format }) {
  return { model, prompt: prompt.trim(), size, quality, output_format: format, n: 1 };
}

export async function requestImage({ apiKey, signal, files = [], ...input }) {
  const start = performance.now();
  const elapsed = () => performance.now() - start;
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: "text/event-stream" };
  const payload = imagePayload(input);
  let body;
  if (files.length) {
    const error = referenceLimitError(files);
    if (error) throw Object.assign(new Error(error), { status: 413 });
    body = new FormData();
    for (const [key, value] of Object.entries(payload)) body.append(key, String(value));
    files.forEach((file, index) => body.append("image[]", file, referenceName(index, file.type)));
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(payload);
  }
  const path = files.length ? "/v1/images/edits" : "/v1/images/generations";
  const response = await fetch(path, { method: "POST", headers, body, signal });
  if (!response.ok) throw Object.assign(new Error("Image request failed"), { status: response.status });
  const type = response.headers.get("Content-Type") || "";
  if (/^image\/(png|jpeg|webp)\b/i.test(type)) return { blob: await response.blob(), elapsed: elapsed() };
  const result = type.includes("text/event-stream") ? await readImageStream(response) : await response.json();
  const item = result?.data?.[0];
  if (item?.b64_json) return { blob: decodePhoto(item.b64_json), usage: result.usage, elapsed: elapsed() };
  // Signed provider links may expire. Never forward the user's key to them.
  if (item?.url && new URL(item.url).protocol === "https:") return { url: item.url, usage: result.usage, elapsed: elapsed() };
  throw new Error("No image");
}
