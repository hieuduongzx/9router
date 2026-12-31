"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { estimateCost, streamReply } from "./chatRequest";
import { createId, createSession, loadChat, saveSessions, saveValue } from "./chatStorage";

/** Conversations, the reply in progress, and what is kept in this browser. */
export function useChat({ groups, index, apiKey }) {
  const [ready, setReady] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [preferredProvider, setPreferredProvider] = useState("");
  const [pickedModelId, setPickedModelId] = useState("");
  const [draft, setDraft] = useState("");
  const [stream, setStream] = useState(null);
  const abortRef = useRef(null);

  useEffect(() => {
    const saved = loadChat();
    setSessions(saved.sessions);
    setActiveId(saved.sessions.some((session) => session.id === saved.activeSessionId) ? saved.activeSessionId : "");
    setPreferredProvider(saved.activeProviderId);
    setDraft(saved.draft);
    setReady(true);
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => { if (ready) saveSessions(sessions); }, [ready, sessions]);
  useEffect(() => { if (ready) saveValue("activeSessionId", activeId); }, [ready, activeId]);
  useEffect(() => { if (ready) saveValue("activeProviderId", preferredProvider); }, [ready, preferredProvider]);
  useEffect(() => { if (ready) saveValue("draft", draft); }, [ready, draft]);

  const session = sessions.find((item) => item.id === activeId) || null;
  const history = useMemo(
    () => [...sessions].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)),
    [sessions],
  );

  // A conversation stays with the model it was held with, even when that model is gone.
  const model = session
    ? index.get(session.modelId) || null
    : index.get(pickedModelId) || groups.find((group) => group.id === preferredProvider)?.models[0] || groups[0]?.models[0] || null;

  const patchSession = useCallback((sessionId, update) => {
    setSessions((prev) => prev.map((item) => (item.id === sessionId ? { ...update(item), updatedAt: new Date().toISOString() } : item)));
  }, []);

  const startNew = useCallback(() => {
    if (session) setPickedModelId(session.modelId);
    setActiveId("");
  }, [session]);

  const chooseModel = (modelId) => {
    const next = index.get(modelId);
    if (!next || next.id === model?.id) return;
    setPickedModelId(next.id);
    setPreferredProvider(next.providerId);
    setActiveId("");
  };

  const removeSession = (sessionId) => {
    if (stream?.sessionId === sessionId) abortRef.current?.abort();
    setSessions((prev) => prev.filter((item) => item.id !== sessionId));
    if (sessionId === activeId) setActiveId("");
  };

  const removeAll = () => {
    abortRef.current?.abort();
    setSessions([]);
    setActiveId("");
  };

  /** Answers `messages`, whose last entry is the user's turn, into a new assistant message. */
  const answer = async (sessionId, messages, replyModel) => {
    const reply = { id: createId(), role: "assistant", content: "", modelName: replyModel.name, createdAt: new Date().toISOString(), status: "streaming" };
    patchSession(sessionId, (item) => ({ ...item, messages: [...messages, reply] }));
    setStream({ sessionId, messageId: reply.id, text: "" });

    const controller = new AbortController();
    abortRef.current = controller;
    let partial = "";
    let result;
    try {
      const done = await streamReply({
        apiKey,
        model: replyModel.id,
        messages,
        signal: controller.signal,
        onText: (text) => {
          partial = text;
          setStream({ sessionId, messageId: reply.id, text });
        },
      });
      result = {
        content: done.text,
        status: "done",
        usage: done.usage,
        costUsd: estimateCost(done.usage, replyModel.pricing),
        firstTokenMs: done.firstTokenMs,
        totalMs: done.totalMs,
      };
    } catch (error) {
      result = error.name === "AbortError"
        ? { content: partial, status: "stopped" }
        : { content: partial, status: "error", error: error.message || "The request failed" };
    }
    patchSession(sessionId, (item) => ({
      ...item,
      messages: item.messages.map((message) => (message.id === reply.id ? { ...message, ...result } : message)),
    }));
    setStream(null);
    abortRef.current = null;
  };

  const send = (attachments) => {
    const content = draft.trim();
    if (stream || !model || !apiKey || (!content && !attachments.length)) return false;
    const userMessage = {
      id: createId(),
      role: "user",
      content,
      attachments: attachments.map(({ id, name, type, dataUrl }) => ({ id, name, type, dataUrl })),
      createdAt: new Date().toISOString(),
    };
    let target = session;
    if (!target) {
      target = createSession(model, content || attachments[0]?.name);
      setSessions((prev) => [target, ...prev]);
      setActiveId(target.id);
      setPreferredProvider(model.providerId);
    }
    setDraft("");
    answer(target.id, [...target.messages, userMessage], model);
    return true;
  };

  const retry = (messageId) => {
    if (stream || !session || !model || !apiKey) return;
    const position = session.messages.findIndex((message) => message.id === messageId);
    const messages = session.messages.slice(0, position);
    if (messages.at(-1)?.role === "user") answer(session.id, messages, model);
  };

  return {
    ready,
    session,
    history,
    model,
    draft,
    setDraft,
    stream,
    startNew,
    openSession: setActiveId,
    removeSession,
    removeAll,
    chooseModel,
    send,
    retry,
    stop: () => abortRef.current?.abort(),
  };
}
