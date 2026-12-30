import { nowSec, readImageUsage } from "open-sse/handlers/imageProviders/_base.js";
import { buildErrorBody } from "open-sse/utils/error.js";
import { imageOptions, validateInlineImages } from "./imageEdits.js";

// A new turn is a new generation. Never replay earlier images, system
// instructions, tool calls or unrelated chat parameters to the image provider.
export function parseImageChat(body, model) {
  const message = Array.isArray(body.messages) && body.messages.findLast((item) => item?.role === "user");
  let prompt = message?.content;
  const images = [];
  if (Array.isArray(prompt)) {
    const text = [];
    for (const part of prompt) {
      if (["text", "input_text"].includes(part?.type) && typeof part.text === "string") {
        text.push(part.text.trim());
      } else if (["image_url", "input_image"].includes(part?.type)) {
        images.push(part.image_url?.url ?? part.image_url);
      } else {
        return { error: "Use text or image_url in the last user message." };
      }
    }
    prompt = text.filter(Boolean).join("\n");
  }
  if (typeof prompt !== "string" || !prompt.trim()) {
    return { error: "Provide a non-empty user message in messages." };
  }
  if (body.stream != null && typeof body.stream !== "boolean") return { error: "stream must be a boolean." };
  const options = imageOptions(body, model, prompt.trim());
  if (options.error || !images.length) return options;
  const refs = validateInlineImages(images);
  if (refs.error) return refs;
  return { image: { ...options.image, images: refs.images } };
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
