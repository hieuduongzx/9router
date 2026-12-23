"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Paperclip, Square, X } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { createId } from "./chatStorage";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const readImage = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve({ id: createId(), name: file.name, type: file.type, dataUrl: String(reader.result || "") });
  reader.onerror = () => reject(reader.error || new Error("The image could not be read"));
  reader.readAsDataURL(file);
});

export default function ChatComposer({ draft, onDraftChange, onSend, onStop, sending, disabled, focusKey }) {
  const [attachments, setAttachments] = useState([]);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const textRef = useRef(null);
  const canSend = !sending && !disabled && (draft.trim().length > 0 || attachments.length > 0);

  // Grow with the text up to the CSS max height.
  useEffect(() => {
    const node = textRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [draft]);

  useEffect(() => {
    // On touch screens this would open the keyboard over the conversation.
    if (window.matchMedia("(pointer: fine)").matches) textRef.current?.focus();
  }, [focusKey]);

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const images = files.filter((file) => file.type.startsWith("image/") && file.size <= MAX_IMAGE_BYTES);
    setError(images.length < files.length ? "Only images up to 10 MB can be attached." : "");
    try {
      const added = await Promise.all(images.map(readImage));
      setAttachments((prev) => [...prev, ...added]);
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = () => {
    if (!canSend) return;
    if (onSend(attachments)) {
      setAttachments([]);
      setError("");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6">
      {error ? <p role="alert" className="mb-2 text-[13px] text-destructive">{error}</p> : null}
      <div
        className="rounded-xl border border-input bg-card transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/35"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); addFiles(event.dataTransfer.files); }}
      >
        {attachments.length ? (
          <ul className="flex flex-wrap gap-2 px-3 pt-3">
            {attachments.map((attachment) => (
              <li key={attachment.id} className="flex items-center gap-2 rounded-md bg-secondary py-1 pl-1 pr-1 text-[13px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={attachment.dataUrl} alt="" className="size-9 rounded-sm object-cover" />
                <span className="max-w-40 truncate" data-i18n-skip="true">{attachment.name}</span>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== attachment.id))} aria-label={`Remove ${attachment.name}`}>
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <textarea
          ref={textRef}
          rows={1}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            // isComposing: Enter confirms a word in Vietnamese and other IMEs.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
          onPaste={(event) => {
            if (event.clipboardData.files.length) {
              event.preventDefault();
              addFiles(event.clipboardData.files);
            }
          }}
          placeholder="Write a message"
          aria-label="Message"
          className="block max-h-52 min-h-12 w-full resize-none overflow-y-auto bg-transparent px-4 pb-1 pt-3 text-base leading-6 outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" onClick={() => fileRef.current?.click()} disabled={disabled} aria-label="Attach images" title="Attach images">
            <Paperclip aria-hidden />
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }}
          />
          {sending ? (
            <Button type="button" onClick={onStop}><Square aria-hidden className="size-3 fill-current" /><span>Stop</span></Button>
          ) : (
            <Button type="button" size="icon" onClick={submit} disabled={!canSend} aria-label="Send message" title="Send message"><ArrowUp aria-hidden /></Button>
          )}
        </div>
      </div>
    </div>
  );
}
