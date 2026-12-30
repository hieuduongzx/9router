"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";
import {
  INVALID_REFERENCE, MAX_REFERENCES, REFERENCE_TYPES, referenceLimitError, referenceMime,
} from "@/shared/utils/imageReferences";

// Validate locally before any request. Keep the File itself, not a base64
// copy. Object URLs live only as long as their corresponding preview.
async function prepareFile(file) {
  const mime = referenceMime(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!mime || (file.type && file.type !== "application/octet-stream" && file.type !== mime)) throw new Error();
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error();
    return file.type === mime ? file : new File([file], file.name, { type: mime });
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

export function useImageReferences({ references, update, panel, busy }) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);
  const [dragging, setDragging] = useState(false);
  const pending = useRef(false);
  const urls = useRef(new Set());
  useEffect(() => {
    const retained = urls.current;
    return () => {
      for (const url of retained) URL.revokeObjectURL(url);
      retained.clear();
    };
  }, []);
  useEffect(() => {
    for (const url of urls.current) {
      if (references.some((entry) => entry.src === url)) continue;
      URL.revokeObjectURL(url);
      urls.current.delete(url);
    }
  }, [references]);

  const preview = (file) => {
    const src = URL.createObjectURL(file);
    urls.current.add(src);
    return { file, src };
  };

  const add = async (list) => {
    const incoming = Array.from(list || []);
    if (busy || pending.current || !incoming.length) return;
    const limit = referenceLimitError([...references.map((ref) => ref.file), ...incoming]);
    if (limit) { setError(limit); return; }
    pending.current = true;
    setChecking(true);
    setError("");
    try {
      const next = [];
      for (const file of incoming) next.push(await prepareFile(file));
      if (!panel.current) return;
      update({ references: [...references, ...next.map(preview)] });
      setActive(references.length);
    } catch {
      setError(INVALID_REFERENCE);
    } finally {
      pending.current = false;
      setChecking(false);
    }
  };

  // Paste also works before the user has focused the prompt. Never consume
  // clipboard events from Chat, dialogs, or another text field.
  useEffect(() => {
    const paste = (event) => {
      if (!panel.current?.getClientRects().length || document.querySelector('[role="dialog"]')) return;
      if (!panel.current.contains(event.target) && event.target !== document.body) return;
      const pasted = event.clipboardData?.files;
      if (!pasted?.length || busy) return;
      event.preventDefault();
      void add(pasted);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  });

  const remove = (index) => {
    const remaining = references.filter((_, i) => i !== index);
    update({ references: remaining });
    setActive(remaining.length ? Math.min(index, remaining.length - 1) : null);
    setError("");
  };

  const dropHandlers = {
    onDragOver(event) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = busy ? "none" : "copy";
      setDragging(!busy);
    },
    onDragLeave(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
    },
    onDrop(event) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      setDragging(false);
      void add(event.dataTransfer.files);
    },
  };

  return { add, remove, preview, references, checking, disabled: busy || checking, error, setError, active, setActive, dragging, dropHandlers };
}

export default function ImageReferences({ input }) {
  const picker = useRef(null);
  const { references, active, add, remove, checking, disabled, error } = input;
  const choose = () => picker.current?.click();
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <input ref={picker} hidden type="file" multiple accept={REFERENCE_TYPES.join(",")} disabled={disabled}
        aria-label="Upload images" onChange={(event) => {
          void add(event.currentTarget.files);
          event.currentTarget.value = "";
        }} />
      {!references.length ? (
        <button type="button" onClick={choose} disabled={disabled}
          className="flex min-h-16 items-center gap-3 rounded-lg border border-dashed border-input bg-control px-3 py-2 text-left hover:border-foreground/50 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
          <ImagePlus className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{checking ? "Reading images…" : "Upload images to edit"}</span>
            <span className="block text-xs text-muted-foreground">Drop or paste up to 4 images</span>
          </span>
        </button>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium"><span>Reference images</span> <span className="text-muted-foreground">{references.length}/{MAX_REFERENCES}</span></span>
            <Button type="button" variant="outline" size="sm" disabled={disabled || references.length >= MAX_REFERENCES} onClick={choose}>
              <Plus />{checking ? "Reading images…" : "Add image"}
            </Button>
          </div>
          <ol className="grid grid-cols-4 gap-2">
            {references.map(({ file, src }, index) => (
              <li key={src} className="relative aspect-square min-w-0">
                <button type="button" className={cn("size-full overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active === index && "ring-2 ring-live ring-offset-1 ring-offset-background")}
                  onClick={() => input.setActive(index)} aria-label={`#${index + 1} · ${file.name}`} aria-pressed={active === index}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="size-full object-cover" src={src} alt="" />
                </button>
                <button type="button" className="absolute -top-1 -right-1 grid size-6 place-items-center rounded-full border bg-background shadow-lift hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-9"
                  disabled={disabled} onClick={() => remove(index)} aria-label="Remove reference image" title="Remove reference image">
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="text-xs text-muted-foreground">PNG, JPEG, WebP · 10 MB each · 20 MB total</p>
      {error && (
        <div className="flex items-start justify-between gap-2">
          <p role="alert" className="text-sm text-destructive">{error}</p>
          <Button type="button" variant="ghost" size="icon" aria-label="Dismiss" title="Dismiss" onClick={() => input.setError("")}><X /></Button>
        </div>
      )}
    </div>
  );
}
