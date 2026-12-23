/**
 * Reads the image event stream (Codex): `progress` and `partial_image` events
 * while it works, then `done` with the final body, or `error`.
 */
export async function readImageStream(response, { onProgress, onPartial }) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return result;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop();
    for (const block of blocks) {
      const lines = block.split("\n");
      const event = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
      const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("");
      let payload = {};
      try {
        payload = data ? JSON.parse(data) : {};
      } catch {
        continue;
      }
      if (event === "progress") onProgress(payload);
      else if (event === "partial_image") onPartial(payload);
      else if (event === "done") result = payload;
      else if (event === "error") throw new Error(payload.message || "The stream failed");
    }
  }
}
