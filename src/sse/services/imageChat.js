import { nowSec, readImageUsage } from "open-sse/handlers/imageProviders/_base.js";
import { buildErrorBody } from "open-sse/utils/error.js";

// A new turn is a new generation. Never replay earlier images, system
// instructions, tool calls or unrelated chat parameters to the image provider.
export function parseImageChat(body, model) {
  const message = Array.isArray(body.messages) && body.messages.findLast((item) => item?.role === "user");
  let prompt = message?.content;
  if (Array.isArray(prompt)) {
    if (prompt.some((part) => !["text", "input_text"].includes(part?.type) || typeof part.text !== "string")) {
      return { error: "Use only text in the last user message for text-to-image generation." };
    }
    prompt = prompt.map((part) => part.text.trim()).filter(Boolean).join("\n");
  }
  if (typeof prompt !== "string" || !prompt.trim()) {
    return { error: "Provide a non-empty user message in messages." };
  }
  if (body.n != null && body.n !== 1) return { error: "Image chat supports one image per request (n = 1)." };
  if (body.stream != null && typeof body.stream !== "boolean") return { error: "stream must be a boolean." };
  const image = { model, prompt: prompt.trim(), n: 1 };
  if (body.size != null) {
    if (typeof body.size !== "string" || !/^(auto|[1-9]\d{1,4}x[1-9]\d{1,4})$/.test(body.size)) {
      return { error: "Use auto or a size such as 1024x1024." };
    }
    image.size = body.size;
  }
  if (body.quality != null) {
    if (!["auto", "low", "medium", "high"].includes(body.quality)) return { error: "Invalid image quality." };
    image.quality = body.quality;
  }
  if (body.output_format != null) {
    if (!["png", "jpeg", "webp"].includes(body.output_format)) return { error: "Use png, jpeg or webp for output_format." };
    image.output_format = body.output_format;
  }
  return { image };
}

function imageSource(item, format) {
  const encoded = item?.b64_json;
  if (typeof encoded === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    // The provider can return a PNG even when a different format was requested.
    const mime = encoded.startsWith("iVBORw0KGgo") ? "png" : encoded.startsWith("/9j/") ? "jpeg"
      : encoded.startsWith("UklGR") ? "webp" : format || "png";
    return `data:image/${mime};base64,${encoded}`;
  }
  // Keep signed URLs on the client and escape Markdown delimiters.
  if (typeof item?.url !== "string" || !URL.canParse(item.url)) return null;
  const url = new URL(item.url);
  if (url.protocol !== "https:" || url.username || url.password) return null;
  return url.href.replaceAll("(", "%28").replaceAll(")", "%29");
}

export function imageChatCompletion(result, image) {
  const source = imageSource(result?.data?.[0], image.output_format);
  if (!source) return null;
  const tokens = readImageUsage(result.usage)?.tokens;
  const message = { role: "assistant", content: `![Generated image](${source})` };
  return {
    id: `chatcmpl-${crypto.randomUUID()}`, object: "chat.completion", created: nowSec(), model: image.model,
    choices: [{ index: 0, message, finish_reason: "stop" }],
    ...(tokens && { usage: tokens }),
  };
}

// Base64 images can exceed an SSE client's per-line buffer. Split the final
// Markdown string into normal deltas, without streaming partial image previews.
const CHUNK_SIZE = 16 * 1024;
export function imageChatEvents(includeUsage) {
  return {
    done(write, { id, created, model, choices, usage }) {
      const meta = { id, object: "chat.completion.chunk", created, model };
      const send = (data) => write(`data: ${JSON.stringify({ ...meta, ...data })}\n\n`);
      const chunk = (delta, finish = null) => send({
        choices: [{ index: 0, delta, finish_reason: finish }],
        ...(includeUsage && { usage: null }),
      });
      chunk({ role: "assistant", content: "" });
      const { content } = choices[0].message;
      for (let i = 0; i < content.length; i += CHUNK_SIZE) {
        chunk({ content: content.slice(i, i + CHUNK_SIZE) });
      }
      chunk({}, "stop");
      if (includeUsage && usage) send({ choices: [], usage });
      write("data: [DONE]\n\n");
    },
    error(write, status) {
      const error = buildErrorBody(status, status === 400 ? "Check the image prompt and options." : "Image generation failed. Try again later.");
      write(`data: ${JSON.stringify(error)}\n\ndata: [DONE]\n\n`);
    },
  };
}
