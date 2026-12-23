export const WENYAN_LOCALES = ["zh-CN", "zh-TW"];

export const CAVEMAN_LEVELS = [
  { id: "lite", label: "Lite", hint: "Drops filler words and keeps full sentences." },
  { id: "full", label: "Full", hint: "Drops articles and allows sentence fragments." },
  { id: "ultra", label: "Ultra", hint: "Telegraph style. The shortest replies and the hardest to read." },
  { id: "wenyan-lite", label: "文 Lite", hint: "Light classical Chinese.", wenyan: true },
  { id: "wenyan", label: "文 Full", hint: "Classical Chinese throughout.", wenyan: true },
  { id: "wenyan-ultra", label: "文 Ultra", hint: "The tersest classical Chinese.", wenyan: true },
];

export const PONYTAIL_LEVELS = [
  { id: "lite", label: "Lite", hint: "Builds what you asked for and mentions a simpler option." },
  { id: "full", label: "Full", hint: "Uses what the language and platform already offer before adding code." },
  { id: "ultra", label: "Ultra", hint: "Pushes back on anything not strictly needed and prefers deleting code." },
];
