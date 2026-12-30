import { IMAGE_FORMATS, imagePayload } from "./imageRequest.js";

export const CODE_LANGUAGES = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "curl", label: "cURL" },
];

const json = (value, space) => JSON.stringify(value, null, space)
  .replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");

function python({ base, body, image, chat, stream }) {
  const lines = [
    "import os",
    ...(image ? ["import base64", "from pathlib import Path", "from time import time_ns"] : []),
    "from openai import OpenAI",
    "",
    "client = OpenAI(",
    `    base_url=${json(base)},`,
    '    api_key=os.environ["ROUTER2K_API_KEY"],',
    "    max_retries=0,",
    ")",
    "",
    chat ? "result = client.chat.completions.create(" : "result = client.images.generate(",
    `    model=${json(body.model)},`,
  ];
  if (chat) {
    lines.push(`    messages=${json(body.messages)},`);
    if (image) {
      const { size, quality, output_format } = body;
      lines.push(`    extra_body=${json({ size, quality, output_format })},`);
    }
    if (stream) lines.push("    stream=True,");
  } else {
    for (const name of ["prompt", "size", "quality", "output_format", "n"]) {
      lines.push(`    ${name}=${json(body[name])},`);
    }
  }
  lines.push(")", "");
  if (chat) {
    if (stream) {
      if (image) lines.push('text = ""');
      lines.push("for chunk in result:", "    if chunk.choices:",
        image ? '        text += chunk.choices[0].delta.content or ""'
          : '        print(chunk.choices[0].delta.content or "", end="", flush=True)');
    } else {
      lines.push(image ? "text = result.choices[0].message.content" : "print(result.choices[0].message.content)");
    }
  }
  if (image) {
    if (chat) {
      lines.push('source = text.split("](", 1)[1].removesuffix(")")',
        'data = source.split(",", 1)[1] if source.startswith("data:image/") else None');
    } else {
      lines.push("data = result.data[0].b64_json");
    }
    lines.push("if data:", `    path = Path(f"image-{time_ns()}.${body.output_format}")`,
      "    path.write_bytes(base64.b64decode(data))", "    print(path)", "else:",
      chat ? "    print(source)" : "    print(result.data[0].url)");
  }
  return lines.join("\n");
}

function javascript({ base, body, image, chat, stream }) {
  const lines = [
    'import OpenAI from "openai";',
    ...(image ? ['import { writeFile } from "node:fs/promises";'] : []),
    "",
    "const apiKey = process.env.ROUTER2K_API_KEY;",
    'if (!apiKey) throw new Error("Set ROUTER2K_API_KEY");',
    "const client = new OpenAI({",
    `  baseURL: ${json(base)},`,
    "  apiKey,",
    "  maxRetries: 0,",
    "});",
    "",
    `const result = await client.${chat ? "chat.completions.create" : "images.generate"}(${json(body, 2)});`,
    "",
  ];
  if (chat) {
    if (stream) {
      if (image) lines.push('let text = "";');
      lines.push("for await (const chunk of result) {",
        '  const delta = chunk.choices[0]?.delta.content ?? "";',
        image ? "  text += delta;" : "  process.stdout.write(delta);", "}");
    } else {
      lines.push(image ? "const text = result.choices[0].message.content;" : "console.log(result.choices[0].message.content);");
    }
  }
  if (image) {
    if (chat) {
      lines.push('const source = text.slice(text.indexOf("](") + 2, -1);',
        'const data = source.startsWith("data:image/") ? source.split(",")[1] : null;');
    } else {
      lines.push("const data = result.data[0].b64_json;");
    }
    lines.push("if (data) {", `  const file = "image-" + Date.now() + ".${body.output_format}";`,
      '  await writeFile(file, Buffer.from(data, "base64"), { flag: "wx" });',
      "  console.log(file);", "} else {", chat ? "  console.log(source);" : "  console.log(result.data[0].url);", "}");
  }
  return lines.join("\n");
}

function curl({ url, body, image, chat, stream }) {
  // Quoted heredoc keeps apostrophes, backticks and shell substitutions literal.
  // JSON escaping ensures no prompt can insert a line containing the terminator.
  const lines = [
    `curl -fsS${stream ? "N" : ""} '${url.replaceAll("'", "'\\''")}' \\`,
    '  -H "Authorization: Bearer ${ROUTER2K_API_KEY:?Set ROUTER2K_API_KEY}" \\',
    '  -H "Content-Type: application/json" \\',
  ];
  if (image) {
    const ext = chat ? (stream ? "sse" : "json") : body.output_format;
    lines.push(`  --output "${chat ? "response" : "image"}-$(date +%s).${ext}" \\`);
  }
  lines.push("  --data-binary @- <<'JSON'", json(body, 2), "JSON");
  return lines.join("\n");
}

// Only these fields cross into the snippet. Never serialize an account key,
// a session, request headers or an attachment into a code sample.
export function buildCodeExample({ origin, model, prompt = "", image, language = "python", viaChat = false, streaming = false }) {
  const base = new URL(origin).origin + "/v1";
  const chat = !image || viaChat;
  const stream = chat && streaming;
  const text = prompt.trim() || (image ? "A paper boat on a lake at sunrise" : "Explain why the sky is blue.");
  const format = IMAGE_FORMATS.find(({ value }) => value === image?.format)?.value || "png";
  const options = image ? imagePayload({ ...image, format, model, prompt: text }) : null;
  const body = chat ? {
    model, messages: [{ role: "user", content: text }],
    ...(image && { size: options.size, quality: options.quality, output_format: options.output_format }),
    ...(stream && { stream: true }),
  } : options;
  const endpoint = chat ? "/chat/completions" : "/images/generations" + (language === "curl" ? "?response_format=binary" : "");
  const request = { base, url: base + endpoint, chat, stream, image, body };
  const [render, ext, setup] = {
    python: [python, "py", "python -m pip install openai"],
    javascript: [javascript, "mjs", "npm install openai"],
    curl: [curl, "sh", "Bash · curl"],
  }[language];
  return {
    code: render(request), filename: (image ? "generate-image" : "chat") + "." + ext,
    endpoint: "/v1" + endpoint, setup,
  };
}
