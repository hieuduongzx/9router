/** Everything the chat keeps in this browser. Key names and session shape are read by older sessions. */
const STORAGE_KEYS = {
  sessions: "basic-chat.sessions",
  activeSessionId: "basic-chat.activeSessionId",
  activeProviderId: "basic-chat.activeProviderId",
  draft: "basic-chat.draft",
};

const NEW_TITLE = "New chat";

export function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `chat_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function textValue(value) {
  if (typeof value === "string") return value;
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(textValue).filter(Boolean).join(" ");
  if (typeof value === "object") {
    if (typeof value.message === "string") return value.message;
    if (typeof value.error === "string") return value.error;
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function makeSessionTitle(text = "") {
  const normalized = textValue(text).replace(/\s+/g, " ").trim();
  if (!normalized) return NEW_TITLE;
  return normalized.length > 52 ? `${normalized.slice(0, 52).trimEnd()}…` : normalized;
}

export function createSession(model, titleSeed) {
  const now = new Date().toISOString();
  return {
    id: createId(),
    title: makeSessionTitle(titleSeed),
    providerId: model.providerId,
    providerName: model.providerName,
    modelId: model.id,
    modelName: model.name,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function restoreMessage(message) {
  // The tab was closed while this reply was arriving; nothing is streaming any more.
  return message?.status === "streaming" ? { ...message, status: "stopped" } : message;
}

export function loadChat() {
  const empty = { sessions: [], activeSessionId: "", activeProviderId: "", draft: "" };
  try {
    const read = (key) => globalThis.localStorage.getItem(STORAGE_KEYS[key]) || "";
    let saved = [];
    try { saved = JSON.parse(read("sessions") || "[]"); } catch {}
    return {
      sessions: (Array.isArray(saved) ? saved : [])
        .filter((session) => session?.id && Array.isArray(session.messages) && session.messages.length > 0)
        .map((session) => ({ ...session, messages: session.messages.map(restoreMessage) })),
      activeSessionId: read("activeSessionId"),
      activeProviderId: read("activeProviderId"),
      draft: read("draft"),
    };
  } catch {
    return empty;
  }
}

const withoutImages = (sessions) => sessions.map((session) => ({
  ...session,
  messages: session.messages.map((message) => (message.attachments?.length
    ? { ...message, attachments: message.attachments.map((attachment) => ({ ...attachment, dataUrl: "" })) }
    : message)),
}));

export function saveSessions(sessions) {
  try {
    globalThis.localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions));
  } catch {
    // Images fill the browser's quota first. Keep the text rather than lose the conversation.
    try {
      globalThis.localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(withoutImages(sessions)));
    } catch {}
  }
}

export function saveValue(name, value) {
  try {
    globalThis.localStorage.setItem(STORAGE_KEYS[name], value);
  } catch {}
}
