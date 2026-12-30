import { afterEach, describe, expect, it, vi } from "vitest";
import { referenceLimitError, referenceMime, referenceName } from "@/shared/utils/imageReferences.js";
import { imageError, requestImage } from "@/app/(dashboard)/dashboard/playground/imageRequest.js";
import { readImageStream } from "@/shared/utils/readImageStream.js";
import { streamImageResult } from "@/sse/services/streamImageResult.js";

const input = {
  apiKey: "session-key", model: "gpt-image-2.6-sunburst", prompt: "  Hội An  ",
  size: "1536x1024", quality: "medium", format: "webp",
};
const payload = (binary) => ({ data: [{ b64_json: btoa(binary) }], usage: { total_tokens: 123 } });
const reply = (response) => vi.stubGlobal("fetch", vi.fn(async () => response));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Playground image requests", () => {
  it("switches to multipart edits without encoding user filenames, copies of the input or extra fields", async () => {
    const files = [
      new File(["abc"], "private.png", { type: "image/png" }),
      new File(["abcd"], "secret.jpg", { type: "image/jpeg" }),
    ];
    reply(Response.json(payload("\xff\xd8\xff")));
    await requestImage({ ...input, files, extra: "ignored" });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [path, { headers, body }] = fetch.mock.calls[0];
    expect(path).toBe("/v1/images/edits");
    expect(headers.Authorization).toBe("Bearer " + input.apiKey);
    expect(headers["Content-Type"]).toBeUndefined();
    expect(body.getAll("image[]").map((file) => file.name)).toEqual(["image-1.png", "image-2.jpg"]);
    expect(body.get("prompt")).toBe("Hội An");
    expect(body.get("n")).toBe("1");
    expect(body.get("extra")).toBeNull();
    expect(body.get("files")).toBeNull();
  });

  it("checks file count, individual and total size, and raster headers", () => {
    const max = 10 * 1024 * 1024;
    expect(referenceLimitError([{ size: max }, { size: max }])).toBeNull();
    expect(referenceLimitError([{ size: max + 1 }])).toContain("10 MB");
    expect(referenceLimitError([{ size: max }, { size: max }, { size: 1 }])).toContain("20 MB");
    expect(referenceLimitError(Array(5).fill({ size: 1 }))).toContain("4 images");
    expect(referenceMime(Buffer.from("<svg/>"))).toBeNull();
    expect(referenceMime(Buffer.from("RIFF1234WEBP"))).toBe("image/webp");
    expect(referenceName(0, "javascript:invalid")).toBe("image-1.png");
  });
  it.each([["png", "\x89PNG\r\n\x1a\n"], ["webp", "RIFF1234WEBP"], ["jpeg", "\xff\xd8\xff"]])(
    "uses the returned %s bytes for the download, even if the format requested differs", async (type, bytes) => {
      reply(Response.json(payload(bytes)));
      const signal = new AbortController().signal;
      const { blob, usage } = await requestImage({ ...input, signal });
      expect(blob.type).toBe("image/" + type);
      expect(blob.size).toBe(bytes.length);
      expect(usage).toEqual({ total_tokens: 123 });
      const [path, request] = fetch.mock.calls[0];
      expect(path).toBe("/v1/images/generations");
      expect(request.signal).toBe(signal);
      expect(request.headers).toMatchObject({ Authorization: "Bearer session-key", Accept: "text/event-stream" });
      expect(JSON.parse(request.body)).toEqual({
        model: input.model, n: 1, prompt: "Hội An", size: input.size, quality: input.quality, output_format: input.format,
      });
    },
  );

  it("allows a signed HTTPS result without forwarding credentials", async () => {
    const url = "https://example.test/image.png?signature=sample";
    reply(Response.json({ data: [{ url }] }));
    expect(await requestImage(input)).toMatchObject({ url });
    expect(fetch).toHaveBeenCalledTimes(1);
    reply(new Response("binary", { headers: { "content-type": "image/png" } }));
    expect((await requestImage(input)).blob.type).toBe("image/png");
  });

  it.each([{}, payload("<svg>"), { data: [{ url: "javascript:void(0)" }] }, { data: [{ url: "http://example.test/p.png" }] }])(
    "rejects non-raster or missing results", async (data) => {
      reply(Response.json(data));
      await expect(requestImage(input)).rejects.toThrow("No image");
    },
  );

  it("uses the status instead of embedding server details in an error", async () => {
    reply(new Response("private-detail", { status: 402 }));
    await expect(requestImage(input)).rejects.toMatchObject({ status: 402, message: "Image request failed" });
    expect(imageError(402)).toMatch(/balance/);
    expect(imageError(429)).toMatch(/limit/);
  });
});

describe("image stream", () => {
  it("handles comments, CRLF and split UTF-8 while preserving partial-image callbacks", async () => {
    const text = [
      ": generating", "event: progress\r\ndata: {\"msg\":\"Đang tạo\"}",
      "event: partial_image\r\ndata: {\"n\":0}", "event: done\r\ndata: {\"data\":[1]}",
    ].join("\r\n\r\n");
    const response = new Response(new ReadableStream({
      start(ctrl) {
        for (const byte of new TextEncoder().encode(text)) ctrl.enqueue(Uint8Array.of(byte));
        ctrl.close();
      },
    }));
    const onProgress = vi.fn();
    const onPartial = vi.fn();
    expect(await readImageStream(response, { onProgress, onPartial })).toEqual({ data: [1] });
    expect(onProgress).toHaveBeenCalledWith({ msg: "Đang tạo" });
    expect(onPartial).toHaveBeenCalledWith({ n: 0 });
    expect(response.body.locked).toBe(false);
  });

  it("keeps long native calls open and releases the timer on completion", async () => {
    vi.useFakeTimers();
    let end;
    const response = streamImageResult(() => new Promise((resolve) => { end = resolve; }));
    const reader = response.body.getReader();
    const read = async () => new TextDecoder().decode((await reader.read()).value);
    expect(await read()).toMatch(/^: generating/);
    await vi.advanceTimersByTimeAsync(15000);
    expect(await read()).toMatch(/^: generating/);
    end(Response.json({ data: [1] }));
    expect(await read()).toContain('event: done\ndata: {"data":[1]}');
    expect((await reader.read()).done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aborts the provider on client disconnect and never emits a fake result", async () => {
    let received;
    const response = streamImageResult((signal) => new Promise((resolve, reject) => {
      received = signal;
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const reader = response.body.getReader();
    await reader.read();
    await reader.cancel();
    expect(received.aborted).toBe(true);
    expect((await reader.read()).done).toBe(true);
  });

  it("exposes only the status even if the provider rejects the request after streaming starts", async () => {
    reply(streamImageResult(async () => new Response("private", { status: 429 })));
    await expect(requestImage(input)).rejects.toMatchObject({ status: 429, message: "The stream failed" });
    reply(streamImageResult(async () => { throw new Error("private"); }));
    await expect(requestImage(input)).rejects.toMatchObject({ status: 502, message: "The stream failed" });
  });
});
