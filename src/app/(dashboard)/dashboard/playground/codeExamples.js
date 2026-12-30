import { IMAGE_FORMATS, imagePayload } from "./imageRequest.js";
import { REFERENCE_TYPES, referenceName } from "@/shared/utils/imageReferences.js";

export const CODE_LANGUAGES = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "curl", label: "cURL" },
];

const json = (value, space) => JSON.stringify(value, null, space)
  .replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");

function python({ base, body, image, chat, stream, files }) {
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
  ];
  if (files.length && chat) {
    lines.push(
      `parts = [{"type": "text", "text": ${json(body.messages[0].content)}}]`,
      `for file, mime in ${json(files)}:`,
      '    encoded = base64.b64encode(Path(file).read_bytes()).decode("ascii")',
      '    url = f"data:{mime};base64,{encoded}"',
      '    parts.append({"type": "image_url", "image_url": {"url": url}})', "",
    );
  }
  lines.push(
    `result = client.${chat ? "chat.completions.create" : files.length ? "images.edit" : "images.generate"}(`,
    `    model=${json(body.model)},`,
  );
  if (chat) {
    lines.push(files.length ? '    messages=[{"role": "user", "content": parts}],' : `    messages=${json(body.messages)},`);
    if (image) {
      const { size, quality, output_format } = body;
      lines.push(`    extra_body=${json({ size, quality, output_format })},`);
    }
    if (stream) lines.push("    stream=True,");
  } else {
    if (files.length) lines.push(`    image=[${files.map(([file]) => `Path(${json(file)})`).join(", ")}],`);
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

function javascript({ base, body, image, chat, stream, files }) {
  const lines = [
    'import OpenAI from "openai";',
    ...(image ? [`import { ${files.length && chat ? "readFile, " : ""}writeFile } from "node:fs/promises";`] : []),
    ...(files.length && !chat ? ['import { createReadStream } from "node:fs";'] : []),
    "",
    "const apiKey = process.env.ROUTER2K_API_KEY;",
    'if (!apiKey) throw new Error("Set ROUTER2K_API_KEY");',
    "const client = new OpenAI({",
    `  baseURL: ${json(base)},`,
    "  apiKey,",
    "  maxRetries: 0,",
    "});",
    "",
  ];
  if (files.length) {
    lines.push(`const params = ${json(body, 2)};`);
    if (chat) {
      lines.push(
        'const parts = [{ type: "text", text: params.messages[0].content }];',
        `for (const [file, mime] of ${json(files)}) {`,
        '  const encoded = (await readFile(file)).toString("base64");',
        '  const url = "data:" + mime + ";base64," + encoded;',
        '  parts.push({ type: "image_url", image_url: { url } });',
        '}', 'params.messages[0].content = parts;',
        'const result = await client.chat.completions.create(params);', "",
      );
    } else {
      lines.push(`params.image = ${json(files.map(([file]) => file))}.map(file => createReadStream(file));`,
        "const result = await client.images.edit(params);", "");
    }
  } else {
    lines.push(`const result = await client.${chat ? "chat.completions.create" : "images.generate"}(${json(body, 2)});`, "");
  }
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

const shellString = (value) => "'" + String(value).replaceAll("'", "'\\''") + "'";

function curl({ url, body, image, chat, stream, files }) {
  // Quoted heredoc keeps apostrophes, backticks and shell substitutions literal.
  // JSON escaping ensures no prompt can insert a line containing the terminator.
  const lines = [
    `curl -fsS${stream ? "N" : ""} ${shellString(url)} \\`,
    '  -H "Authorization: Bearer ${ROUTER2K_API_KEY:?Set ROUTER2K_API_KEY}" \\',
  ];
  if (!files.length || chat) lines.push('  -H "Content-Type: application/json" \\');
  if (image) {
    const ext = chat ? (stream ? "sse" : "json") : body.output_format;
    lines.push(`  --output "${chat ? "response" : "image"}-$(date +%s).${ext}" \\`);
  }
  if (files.length && !chat) {
    for (const [key, value] of Object.entries(body)) {
      lines.push(`  --form-string ${shellString(key + "=" + value)} \\`);
    }
    files.forEach(([file], index) => {
      lines.push(`  -F 'image[]=@${file}'${index === files.length - 1 ? "" : " \\"}`);
    });
  } else if (files.length) {
    // Stream base64 into curl rather than passing megabytes as a shell argument.
    const { messages, ...other } = body;
    const prefix = json(other).slice(0, -1) + ',"messages":[{"role":"user","content":[';
    const parts = [
      "(", "set -eo pipefail",
      ...files.map(([file]) => `test -s '${file}' || { echo 'Missing ${file}' >&2; exit 1; }`),
      "{", `  printf '%s' ${shellString(prefix)}`,
      `  printf '%s' ${shellString(json({ type: "text", text: messages[0].content }))}`,
    ];
    for (const [file, mime] of files) {
      parts.push(`  printf '%s' ',{"type":"image_url","image_url":{"url":"data:${mime};base64,'`,
        `  base64 < '${file}' | tr -d '\\r\\n'`, `  printf '%s' '"}}'`);
    }
    parts.push(`  printf '%s' ']}]}'`, "} | " + lines.join("\n"), "  --data-binary @-", ")");
    return parts.join("\n");
  } else {
    lines.push("  --data-binary @- <<'JSON'", json(body, 2), "JSON");
  }
  return lines.join("\n");
}

// Only these fields cross into the snippet. Never serialize an account key,
// a session, request headers or an attachment into a code sample.
export function buildCodeExample({ origin, model, prompt = "", image, language = "python", viaChat = false, streaming = false }) {
  const base = new URL(origin).origin + "/v1";
  const chat = !image || viaChat;
  const stream = chat && streaming;
  const files = (image?.references || []).map(({ file }, index) => {
    const mime = REFERENCE_TYPES.includes(file.type) ? file.type : "image/png";
    return [referenceName(index, mime), mime];
  });
  const text = prompt.trim() || (files.length ? "Change the background to soft gray and keep the subject unchanged."
    : image ? "A paper boat on a lake at sunrise" : "Explain why the sky is blue.");
  const format = IMAGE_FORMATS.find(({ value }) => value === image?.format)?.value || "png";
  const options = image ? imagePayload({ ...image, format, model, prompt: text }) : null;
  const body = chat ? {
    model, messages: [{ role: "user", content: text }],
    ...(image && { size: options.size, quality: options.quality, output_format: options.output_format }),
    ...(stream && { stream: true }),
  } : options;
  const path = files.length ? "/images/edits" : "/images/generations";
  const endpoint = chat ? "/chat/completions" : path + (language === "curl" ? "?response_format=binary" : "");
  const request = { base, url: base + endpoint, chat, stream, image, body, files };
  const [render, ext, setup] = {
    python: [python, "py", "python -m pip install openai"],
    javascript: [javascript, "mjs", "npm install openai"],
    curl: [curl, "sh", "Bash · curl"],
  }[language];
  return {
    code: render(request), filename: (files.length ? "edit-image" : image ? "generate-image" : "chat") + "." + ext,
    inputs: files.map(([file]) => file),
    endpoint: "/v1" + endpoint, setup,
  };
}
