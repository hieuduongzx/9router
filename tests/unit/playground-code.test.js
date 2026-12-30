import { describe, expect, it } from "vitest";
import { buildCodeExample, CODE_LANGUAGES } from "@/app/(dashboard)/dashboard/playground/codeExamples.js";
import { IMAGE_MODELS } from "@/shared/constants/imageModels.js";

const prompt = '  Mây "xanh" trên phố Hội An\nJSON\n${HOME} $(echo x) `code` C:\\demo\'s  ';
const input = {
  origin: "http://127.0.0.1:20156/dashboard/playground?key=private-key",
  model: "my-chat-route", prompt,
  apiKey: "private-key", headers: { Authorization: "Bearer private-key" },
  messages: [{ role: "user", content: "private-history" }],
  attachments: [{ dataUrl: "private-data" }],
};
const image = { size: "1024x1536", quality: "high", format: "jpeg", key: "private-key" };
const languages = CODE_LANGUAGES.map(({ value }) => value);

describe.each(languages)("Playground code samples for %s", (language) => {
  const render = (options) => buildCodeExample({ ...input, language, ...options });

  it.each([false, true])("uses the text model and preserves prompt literals with stream=%s", (streaming) => {
    const { code, endpoint, filename } = render({ streaming });
    expect(code).toContain(input.model);
    expect(code).toContain(JSON.stringify(prompt.trim()));
    expect(code).toContain("ROUTER2K_API_KEY");
    expect(code).toContain("http://127.0.0.1:20156/v1");
    expect(code).not.toMatch(/private-|dashboard|output_format|b64_json/);
    expect(endpoint).toBe("/v1/chat/completions");
    expect(filename).toBe("chat." + { python: "py", javascript: "mjs", curl: "sh" }[language]);
    expect(/stream=True|"stream": true/.test(code)).toBe(streaming);
  });

  for (const { id } of IMAGE_MODELS) {
    it.each([false, true])(`uses ${id} and the selected output settings with viaChat=%s`, (viaChat) => {
      const { code, endpoint, filename } = render({ image, model: id, viaChat, streaming: true });
      expect(code).toContain(id);
      expect(code).toContain(JSON.stringify(prompt.trim()));
      for (const value of ["1024x1536", "high", "jpeg", "output_format", "ROUTER2K_API_KEY"]) expect(code).toContain(value);
      expect(code).not.toMatch(/private-|my-chat-route/);
      expect(filename).toMatch(/^generate-image\.(py|mjs|sh)$/);
      expect(/stream=True|"stream": true/.test(code)).toBe(viaChat);
      if (viaChat) {
        expect(endpoint).toBe("/v1/chat/completions");
        expect(code).toContain("messages");
        if (language !== "curl") expect(code).toContain("delta.content");
      } else {
        expect(endpoint).toBe("/v1/images/generations" + (language === "curl" ? "?response_format=binary" : ""));
        expect(code).toContain("prompt");
        if (language !== "curl") expect(code).toContain("b64_json");
      }
    });
  }

  it("has a runnable fallback for an empty draft", () => {
    expect(render({ prompt: " " }).code).toContain("Explain why");
    expect(render({ model: IMAGE_MODELS[0].id, image, prompt: "" }).code).toContain("paper boat");
  });

  it.each([false, true])("reads edit inputs locally and excludes filenames and image data (viaChat=%s)", (viaChat) => {
    const references = ["image/png", "image/jpeg", "image/webp"].map((type) => ({
      file: { name: "private-photo.png", type }, src: "blob:private-url",
    }));
    const sample = render({ model: IMAGE_MODELS[1].id, image: { ...image, references }, viaChat, streaming: true });
    expect(sample.inputs).toEqual(["image-1.png", "image-2.jpg", "image-3.webp"]);
    for (const name of sample.inputs) expect(sample.code).toContain(name);
    expect(sample.code).not.toMatch(/private-|blob:|base64,AAAA/);
    expect(sample.filename).toMatch(/^edit-image\.(py|mjs|sh)$/);
    if (viaChat) {
      expect(sample.endpoint).toBe("/v1/chat/completions");
      expect(sample.code).toContain("image_url");
      expect(sample.code).toContain("base64,");
      expect(sample.code).toMatch(/stream=True|"stream":true|"stream": true/);
    } else {
      expect(sample.endpoint).toBe("/v1/images/edits" + (language === "curl" ? "?response_format=binary" : ""));
      expect(sample.code).toContain(language === "curl" ? "--form-string" : "images.edit(");
      expect(sample.code).not.toContain("images.generate(");
    }
  });
});

it("puts all cURL data in a quoted here document so shell substitutions and newlines stay literal", () => {
  const { code } = buildCodeExample({ ...input, language: "curl", model: "route's $(echo x)" });
  const [command, payload] = code.split("<<'JSON'\n");
  expect(command).not.toContain("$(echo");
  expect(payload.split("\nJSON")).toHaveLength(2);
  expect(JSON.parse(payload.slice(0, -5))).toEqual({
    model: "route's $(echo x)", messages: [{ role: "user", content: prompt.trim() }],
  });
});

it("keeps caller-controlled file extensions out of executable code", () => {
  for (const language of languages) {
    const { code } = buildCodeExample({ ...input, prompt: "test", language, image: { ...image, format: '$(echo x)' } });
    expect(code).not.toContain("$(echo x)");
    expect(code).toContain(".png");
  }
});
