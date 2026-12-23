import { textValue } from "./chatStorage";

const CHAT_ENDPOINT = "/v1/chat/completions";

function buildUserContent(message) {
  const text = textValue(message.content).trim();
  const images = (message.attachments || []).filter((attachment) => attachment?.dataUrl);
  if (images.length === 0) return text;
  return [
    ...(text ? [{ type: "text", text }] : []),
    ...images.map((attachment) => ({ type: "image_url", image_url: { url: attachment.dataUrl } })),
  ];
}

function toRequestMessages(messages) {
  return messages
    .filter((message) => message.role === "user" || (textValue(message.content) && message.status !== "error"))
    .map((message) => ({
      role: message.role,
      content: message.role === "user" ? buildUserContent(message) : textValue(message.content),
    }));
}

function readAssistantText(chunk) {
  const choice = chunk?.choices?.[0];
  const pieces = [choice?.delta?.content, choice?.message?.content, chunk?.output_text, chunk?.text].map(textValue).filter(Boolean);
  return pieces[0] || "";
}

function readUsage(usage) {
  if (!usage) return null;
  const input = Number(usage.prompt_tokens ?? usage.input_tokens);
  const output = Number(usage.completion_tokens ?? usage.output_tokens);
  if (!Number.isFinite(input) || !Number.isFinite(output)) return null;
  return { input, output, cached: Number(usage.prompt_tokens_details?.cached_tokens) || 0 };
}

/** What the reply cost at the model's published rates, or null when it has none. */
export function estimateCost(usage, pricing) {
  const input = Number(pricing?.input);
  const output = Number(pricing?.output);
  if (!usage || pricing?.input == null || pricing?.output == null || !Number.isFinite(input) || !Number.isFinite(output)) return null;
  const cachedRate = pricing.cached == null ? input : Number(pricing.cached);
  const cached = Math.min(usage.cached, usage.input);
  return ((usage.input - cached) * input + cached * cachedRate + usage.output * output) / 1_000_000;
}

/**
 * Sends one turn through the public gateway, so it is routed, billed and logged
 * exactly like a request from a user's own client. `onText` gets the full reply so far.
 */
export async function streamReply({ apiKey, model, messages, signal, onText }) {
  const startedAt = performance.now();
  let firstTokenMs = null;
  let text = "";
  let usage = null;

  const read = (chunk) => {
    if (chunk?.error) throw new Error(textValue(chunk.error));
    usage = readUsage(chunk?.usage) || usage;
    const piece = readAssistantText(chunk);
    if (!piece) return;
    firstTokenMs ??= Math.round(performance.now() - startedAt);
    text += piece;
    onText(text);
  };

  const response = await fetch(CHAT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: toRequestMessages(messages),
      stream: true,
      stream_options: { include_usage: true },
    }),
    signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(textValue(data.error || data.message) || `The request failed with status ${response.status}`);
  }

  if (!response.body || response.headers.get("content-type")?.includes("application/json")) {
    read(await response.json());
  } else {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const readLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") return;
      let chunk;
      try { chunk = JSON.parse(payload); } catch { return; }
      read(chunk);
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      lines.forEach(readLine);
    }
    readLine(buffer);
  }

  return { text, usage, firstTokenMs, totalMs: Math.round(performance.now() - startedAt) };
}
