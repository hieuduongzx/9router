"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Image as ImageIcon, KeyRound, MessageSquare, PanelLeft, SquarePen } from "lucide-react";

import { ConfirmModal, EmptyState, Select } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/shared/components/ui/sheet";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useImageForm, useImageModels, usePlaygroundKeys } from "@/shared/hooks/usePlaygroundData";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import ChatComposer from "./ChatComposer";
import ChatHistory from "./ChatHistory";
import ChatMessage from "./ChatMessage";
import ModelPicker from "./ModelPicker";
import CodePreview from "../playground/CodePreview";
import { useChat } from "./useChat";
import { useChatModels } from "./useChatModels";

const NEAR_BOTTOM_PX = 80;
const ImageStudio = dynamic(() => import("../playground/ImageStudio"));
const MODES = [
  { value: "chat", label: "Chat", icon: MessageSquare, color: "text-icon-violet" },
  { value: "image", label: "Create images", icon: ImageIcon, color: "text-icon-teal" },
];

/** First messages that show what a model is like. A click fills the box; nothing is sent or billed. */
const STARTERS = [
  {
    title: "Explain an error",
    en: "Explain this error in plain words and list the most likely causes, starting with the first one to check:\n\nTypeError: Cannot read properties of undefined (reading 'map')",
    vi: "Giải thích lỗi này bằng lời dễ hiểu và liệt kê các nguyên nhân hay gặp, bắt đầu từ cái nên kiểm tra trước:\n\nTypeError: Cannot read properties of undefined (reading 'map')",
  },
  {
    title: "Write a function",
    en: "Write a JavaScript function that groups an array of orders by month and returns the total for each month. Include a short example.",
    vi: "Viết một hàm JavaScript gom danh sách đơn hàng theo tháng và trả về tổng tiền của từng tháng. Kèm một ví dụ ngắn.",
  },
  {
    title: "Rewrite a message",
    en: "Rewrite this message so it is friendly and clear, and keep it under 60 words:\n\nThe invoice is late again. Send it today or we stop the work.",
    vi: "Viết lại tin nhắn này cho thân thiện và rõ ràng, dưới 60 từ:\n\nHóa đơn lại trễ rồi. Gửi trong hôm nay không thì dừng việc.",
  },
];

/** Why a message can't be sent yet, and the page that fixes it. */
function blocker({ models, keys, shellPath, isAdmin }) {
  if (models.loading || keys.loading) return null;
  if (models.error || keys.error) return { title: "The chat did not load", description: models.error || keys.error, failed: true };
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
  return <Suspense><Playground /></Suspense>;
}

function Playground() {
  const shellPath = useShellPath();
  const { account } = useAuthStatus();
  const models = useChatModels();
  const images = useImageModels();
  const query = useSearchParams();
  const isImage = query.get("mode") === "image";
  const [visitedImages, setVisitedImages] = useState(isImage);
  const keys = usePlaygroundKeys();
  const [keyId, setKeyId] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const scrollRef = useRef(null);
  const stickRef = useRef(true);

  const apiKey = keys.keys.find((key) => key.id === keyId) || keys.keys[0] || null;
  const imageForm = useImageForm(images, apiKey, query.get("model"));
  const chat = useChat({ groups: models.groups, index: models.index, apiKey: apiKey?.key });
  const { session, stream } = chat;
  const messages = session?.messages || [];
  const block = blocker({ models, keys, shellPath, isAdmin: account?.role === "admin" });
  const missingModel = Boolean(session) && !models.loading && !chat.model;
  const changeMode = (mode) => {
    const url = new URL(window.location.href);
    if (mode === "image") {
      setVisitedImages(true);
      url.searchParams.set("mode", "image");
      images.refresh();
    } else {
      url.searchParams.delete("mode");
      url.searchParams.delete("model");
    }
    window.history.replaceState(null, "", url);
  };

  // Follow the reply unless the reader scrolled up.
  useEffect(() => {
    if (stickRef.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, stream?.text, isImage]);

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
      onDeleteAll={() => { setHistoryOpen(false); setDeletingAll(true); }}
    />
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h1 className="sr-only">Playground</h1>
      <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-1.5 gap-y-2 border-b px-3 py-2 sm:gap-x-3 sm:px-4">
        <div role="group" aria-label="Playground mode" className="flex shrink-0 gap-0.5 rounded-md bg-secondary p-0.5">
          {MODES.map(({ value, label, icon: Icon, color }) => {
            const active = isImage === (value === "image");
            return (
              <button
                key={value} type="button" aria-pressed={active} onClick={() => changeMode(value)}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring max-[400px]:px-1.5 sm:h-8 sm:px-3",
                  active ? "bg-control text-foreground shadow-lift" : "text-muted-foreground hover:text-foreground")}
              >
                <Icon className={cn("size-4 max-[400px]:hidden", color)} aria-hidden />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        {!isImage ? (
          <div className="flex min-w-0 flex-1 items-center gap-1 max-md:order-last max-md:basis-full md:border-l md:pl-2">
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
            <Button type="button" variant="ghost" size="icon" className="xl:hidden" onClick={startNew} aria-label="New chat"><SquarePen aria-hidden /></Button>
          </div>
        ) : null}
        <div className="ml-auto flex min-w-0 items-center justify-end gap-1.5 max-md:flex-1 sm:gap-2">
          {keys.keys.length ? (
            <>
              <KeyRound className="hidden size-4 shrink-0 text-icon-gold sm:block" aria-hidden />
              <Select
                aria-label="API key"
                value={apiKey?.id || ""}
                onChange={(event) => setKeyId(event.target.value)}
                options={keys.keys.map((key) => ({ value: key.id, label: key.name || "Unnamed key" }))}
                className="min-w-0 max-md:flex-1 md:w-48 max-[400px]:[&_svg]:right-1"
                selectClassName="truncate max-[400px]:pr-6 max-[400px]:pl-2"
                placeholder=""
              />
            </>
          ) : null}
          <CodePreview
            model={isImage ? imageForm.model?.id : chat.model?.id}
            prompt={isImage ? imageForm.draft.prompt : chat.draft.trim() || messages.findLast((item) => item.role === "user")?.content}
            image={isImage ? imageForm.draft : null}
          />
        </div>
      </div>
      {visitedImages || isImage ? (
        <div className={isImage ? "flex min-h-0 flex-1" : "hidden"}>
          <ImageStudio catalog={images} keys={keys} apiKey={apiKey} admin={account?.role === "admin"} form={imageForm} />
        </div>
      ) : null}
      <div className={isImage ? "hidden" : "flex min-h-0 flex-1"}>
        <aside className="hidden w-64 shrink-0 flex-col border-r xl:flex" aria-label="Chats">{history}</aside>
        <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
          <SheetContent side="left" className="flex w-72 flex-col gap-0 p-0 pt-12">
            <SheetTitle className="sr-only">Chats</SheetTitle>
            <SheetDescription className="sr-only">Earlier conversations in this browser</SheetDescription>
            {history}
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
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
                action={block?.href ? <Button asChild><Link href={block.href}>{block.label}</Link></Button>
                  : block?.failed ? <Button type="button" variant="outline" onClick={() => window.location.reload()}>Try again</Button>
                    : chat.model && apiKey ? (
                      <div className="flex flex-wrap justify-center gap-2">
                        {STARTERS.map((starter) => (
                          <Button
                            key={starter.title}
                            type="button"
                            variant="outline"
                            onClick={() => {
                              chat.setDraft(document.documentElement.lang.startsWith("vi") ? starter.vi : starter.en);
                              setFocusKey((value) => value + 1);
                            }}
                          >
                            {starter.title}
                          </Button>
                        ))}
                      </div>
                    ) : null}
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
        <ConfirmModal
          isOpen={deletingAll}
          onClose={() => setDeletingAll(false)}
          onConfirm={() => { chat.removeAll(); setDeletingAll(false); }}
          title="Delete all chats?"
          message="They are only stored in this browser, so they can't be brought back."
          confirmText="Delete all chats"
        />
      </div>
    </div>
  );
}
