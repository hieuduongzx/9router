/**
 * Reads the image event stream (Codex): `progress` and `partial_image` events
 * while it works, then `done` with the final body, or `error`.
 */
export async function readImageStream(response, { onProgress, onPartial } = {}) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      if (done) buffer += "\n\n";
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop();
      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        const event = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
        if (!event) continue;
        const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
        let payload;
        try {
          payload = data ? JSON.parse(data) : {};
        } catch {
          continue;
        }
        if (event === "progress") onProgress?.(payload);
        else if (event === "partial_image") onPartial?.(payload);
        else if (event === "done") return payload;
        else if (event === "error") throw Object.assign(new Error(payload.message || "The stream failed"), { status: payload.status });
      }
      if (done) return null;
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
