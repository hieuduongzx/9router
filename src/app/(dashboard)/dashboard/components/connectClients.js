/**
 * How each client is pointed at the gateway. `build` runs twice: with the masked
 * key for the screen and with the real key for the clipboard, so a live key is
 * never painted but a copied snippet works as is.
 */
export const CLIENTS = [
  {
    id: "claude",
    label: "Claude Code",
    title: "Start Claude Code with these variables",
    hint: "Paste them in a terminal. On Windows, use Git Bash or WSL.",
    build: ({ baseUrl, key, model }) =>
      [
        `export ANTHROPIC_BASE_URL=${baseUrl}`,
        `export ANTHROPIC_AUTH_TOKEN=${key}`,
        `export ANTHROPIC_MODEL=${model}`,
        "claude",
      ].join("\n"),
  },
  {
    id: "codex",
    label: "Codex",
    title: "Add the gateway to ~/.codex/config.toml",
    hint: "Then restart Codex.",
    build: ({ baseUrl, key, model }) =>
      [
        `model = "${model}"`,
        'model_provider = "router2k"',
        "",
        "[model_providers.router2k]",
        'name = "Router2k"',
        `base_url = "${baseUrl}"`,
        'wire_api = "responses"',
        "",
        "[model_providers.router2k.http_headers]",
        `Authorization = "Bearer ${key}"`,
      ].join("\n"),
  },
  {
    id: "app",
    label: "Cursor, Cline and others",
    title: "Fill in the app's model settings",
    hint: "Choose the OpenAI-compatible provider, then enter these three values.",
    fields: true,
  },
  {
    id: "python",
    label: "Python",
    title: "Use the OpenAI SDK",
    hint: "pip install openai",
    build: ({ baseUrl, key, model }) =>
      [
        "from openai import OpenAI",
        "",
        `client = OpenAI(base_url="${baseUrl}", api_key="${key}")`,
        "reply = client.chat.completions.create(",
        `    model="${model}",`,
        '    messages=[{"role": "user", "content": "Hello"}],',
        ")",
        "print(reply.choices[0].message.content)",
      ].join("\n"),
  },
  {
    id: "node",
    label: "Node.js",
    title: "Use the OpenAI SDK",
    hint: "npm install openai",
    build: ({ baseUrl, key, model }) =>
      [
        'import OpenAI from "openai";',
        "",
        `const client = new OpenAI({ baseURL: "${baseUrl}", apiKey: "${key}" });`,
        "const reply = await client.chat.completions.create({",
        `  model: "${model}",`,
        '  messages: [{ role: "user", content: "Hello" }],',
        "});",
        "console.log(reply.choices[0].message.content);",
      ].join("\n"),
  },
  {
    id: "curl",
    label: "cURL",
    title: "Send a request from a terminal",
    hint: "",
    build: ({ baseUrl, key, model }) =>
      [
        `curl ${baseUrl}/chat/completions \\`,
        `  -H "Authorization: Bearer ${key}" \\`,
        '  -H "Content-Type: application/json" \\',
        `  -d '{"model": "${model}", "messages": [{"role": "user", "content": "Hello"}]}'`,
      ].join("\n"),
  },
];
