"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PanelLeft, SquarePen } from "lucide-react";

import { ConfirmModal, EmptyState, Select } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/shared/components/ui/sheet";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useShellPath } from "@/shared/hooks/useShellPath";
import ChatComposer from "./ChatComposer";
import ChatHistory from "./ChatHistory";
import ChatMessage from "./ChatMessage";
import ModelPicker from "./ModelPicker";
import { useChat } from "./useChat";
import { useChatModels } from "./useChatModels";

const NEAR_BOTTOM_PX = 80;

function useApiKeys() {
  const [state, setState] = useState({ keys: [], loading: true, error: "" });
  useEffect(() => {
    let active = true;
    fetch("/api/keys", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Your API keys did not load");
        if (active) setState({ keys: (data.keys || []).filter((key) => key.isActive !== false), loading: false, error: "" });
      })
      .catch((error) => active && setState({ keys: [], loading: false, error: error.message }));
    return () => { active = false; };
  }, []);
  return state;
}

/** Why a message can't be sent yet, and the page that fixes it. */
function blocker({ models, keys, shellPath, isAdmin }) {
  if (models.loading || keys.loading) return null;
  if (models.error || keys.error) return { title: "The chat did not load", description: models.error || keys.error };
  if (models.index.size === 0) {
    if (!isAdmin) return { title: "No model to talk to yet", description: "Models appear here as soon as the administrator publishes one." };
    return { title: "No model to talk to yet", description: "Publish a model route and it can be used here.", label: "Open model routes", href: shellPath("/dashboard/combos") };
  }
  if (keys.keys.length === 0) {
    return { title: "You need an API key", description: "Messages are sent and billed on one of your own keys.", label: "Create a key", href: shellPath("/dashboard/api-keys") };
  }
  return null;
}

export default function BasicChatPageClient() {
  const shellPath = useShellPath();
  const { account } = useAuthStatus();
  const models = useChatModels();
  const keys = useApiKeys();
  const [keyId, setKeyId] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [focusKey, setFocusKey] = useState(0);
  const scrollRef = useRef(null);
  const stickRef = useRef(true);

  const apiKey = keys.keys.find((key) => key.id === keyId) || keys.keys[0] || null;
  const chat = useChat({ groups: models.groups, index: models.index, apiKey: apiKey?.key });
  const { session, stream } = chat;
  const messages = session?.messages || [];
  const block = blocker({ models, keys, shellPath, isAdmin: account?.role === "admin" });
  const missingModel = Boolean(session) && !models.loading && !chat.model;

  // Follow the reply unless the reader scrolled up.
  useEffect(() => {
    if (stickRef.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, stream?.text]);

  useEffect(() => {
    stickRef.current = true;
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [session?.id]);

  const retryRef = useRef(chat.retry);
  useEffect(() => { retryRef.current = chat.retry; });
  const handleRetry = useCallback((messageId) => {
    stickRef.current = true;
    retryRef.current(messageId);
  }, []);

  const startNew = () => {
    chat.startNew();
    setHistoryOpen(false);
    setFocusKey((value) => value + 1);
  };

  const history = (
    <ChatHistory
      sessions={chat.history}
      activeId={session?.id}
      onOpen={(id) => { chat.openSession(id); setHistoryOpen(false); }}
      onNew={startNew}
      onDelete={setDeleting}
    />
  );

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="hidden w-64 shrink-0 flex-col border-r xl:flex" aria-label="Chats">{history}</aside>
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="flex w-72 flex-col gap-0 p-0 pt-12">
          <SheetTitle className="sr-only">Chats</SheetTitle>
          <SheetDescription className="sr-only">Earlier conversations in this browser</SheetDescription>
          {history}
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">Chat</h1>
        <div className="flex h-14 shrink-0 items-center gap-1 border-b px-2 sm:px-4">
          <Button type="button" variant="ghost" size="icon" className="xl:hidden" onClick={() => setHistoryOpen(true)} aria-label="Open chats"><PanelLeft aria-hidden /></Button>
          <div className="min-w-0 flex-1">
            <ModelPicker
              groups={models.groups}
              model={chat.model}
              missingName={session?.modelName}
              onChoose={chat.chooseModel}
              inConversation={Boolean(session)}
              loading={models.loading}
            />
          </div>
          {keys.keys.length ? (
            <Select
              aria-label="API key"
              value={apiKey?.id || ""}
              onChange={(event) => setKeyId(event.target.value)}
              options={keys.keys.map((key) => ({ value: key.id, label: key.name || "Unnamed key" }))}
              className="w-28 shrink-0 sm:w-48"
            />
          ) : null}
          <Button type="button" variant="ghost" size="icon" className="xl:hidden" onClick={startNew} aria-label="New chat"><SquarePen aria-hidden /></Button>
        </div>

        <div
          ref={scrollRef}
          onScroll={(event) => {
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
            stickRef.current = scrollHeight - scrollTop - clientHeight < NEAR_BOTTOM_PX;
          }}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {messages.length ? (
            <ol className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6">
              {messages.map((message, position) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  streamingText={stream?.messageId === message.id ? stream.text : undefined}
                  onRetry={position === messages.length - 1 && !stream && chat.model && apiKey ? handleRetry : undefined}
                />
              ))}
            </ol>
          ) : (
            <EmptyState
              className="flex-1"
              title={block?.title || "Try a model"}
              description={block?.description || "Messages go through the gateway like any other request. They use your key, cost credit and show up in Usage."}
              action={block?.href ? <Button asChild><Link href={block.href}>{block.label}</Link></Button> : null}
            />
          )}
        </div>

        {messages.length && (block || missingModel) ? (
          <p role="status" className="mx-auto w-full max-w-3xl px-4 pb-3 text-sm text-muted-foreground sm:px-6">
            {block ? `${block.title}. ${block.description}` : "The model of this chat is no longer available. Choose another one to start a new chat."}
          </p>
        ) : null}
        <ChatComposer
          draft={chat.draft}
          onDraftChange={chat.setDraft}
          onSend={(attachments) => { stickRef.current = true; return chat.send(attachments); }}
          onStop={chat.stop}
          sending={Boolean(stream)}
          disabled={!chat.ready || !chat.model || !apiKey}
          focusKey={focusKey}
        />
      </div>

      <ConfirmModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => { chat.removeSession(deleting.id); setDeleting(null); }}
        title="Delete this chat?"
        message="It is only stored in this browser, so it can't be brought back."
        confirmText="Delete chat"
      />
    </div>
  );
}
