"use client";

import { useEffect, useState } from "react";
import { Copy, Download, ExternalLink, LoaderCircle, Maximize2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/components/ui/dialog";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import PixelFill from "./PixelFill";

const dots = { backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)", backgroundSize: "16px 16px" };

/** A framing guide that changes with the selected aspect, never a sample result. */
function FramingGuide({ size, job }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!job) return;
    const id = setInterval(() => setSeconds(Math.floor((performance.now() - job.started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [job]);
  const [width, height] = size === "auto" ? [1, 1] : size.split("x").map(Number);
  const ratio = width / height;
  return (
    <div className="flex w-full flex-col items-center gap-6 p-4">
      <div
        className="relative grid place-items-center border border-dashed border-muted-foreground/60 bg-background/70 transition-[width,aspect-ratio] duration-200 motion-reduce:transition-none"
        style={{ width: `min(85%, ${Math.min(1, ratio) * 25}rem, ${ratio * 39}dvh)`, aspectRatio: ratio }}
      >
        {["-top-px -left-px border-l border-t", "-top-px -right-px border-r border-t", "-bottom-px -left-px border-l border-b", "-bottom-px -right-px border-r border-b"].map((position) =>
          <span key={position} className={cn("absolute size-4 border-foreground/75", position)} aria-hidden />)}
        {job ? <PixelFill ratio={ratio} /> : (
          <svg viewBox="0 0 240 160" className="w-[72%] max-w-[16rem] text-chip-requests" aria-hidden fill="none" stroke="currentColor">
            <circle cx="162" cy="60" r="28" className="fill-chip-images/15 stroke-chip-images" />
            {Array.from({ length: 13 }, (_, i) => (
              <path key={i} strokeWidth="1.1" stroke={i < 5 ? "var(--chart-2)" : "currentColor"} d={`M12 ${124 - i * 3} C59 ${122 - i * 4} 69 ${106 - i * 8} 113 ${115 - i * 4} S179 ${122 - i * 3} 228 ${87 - i * 1.6}`} />
            ))}
          </svg>
        )}
        {size !== "auto" && !job ? <span className="absolute right-3 bottom-2 font-mono text-xs text-muted-foreground">{width} × {height}</span> : null}
      </div>
      <div role="status" className="flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
        {job ? (
          <><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /><span>{job.editing ? "Editing image" : "Generating image"}</span><span aria-live="off" className="font-mono">{seconds}s</span></>
        ) : <span>Your image will appear here</span>}
      </div>
    </div>
  );
}

function Preview({ item, onReuse, onRemove, onEdit }) {
  const [dimensions, setDimensions] = useState("");
  const [failed, setFailed] = useState(false);
  const { src, input, extension, usage } = item;
  const totalTokens = usage?.total_tokens ?? (usage?.input_tokens + usage?.output_tokens);
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(input.prompt);
      notify.success("Prompt copied");
    } catch {
      notify.error("Could not copy the prompt. Select the text to copy it.");
    }
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-2 text-xs text-muted-foreground">
        <span className="break-all font-mono text-foreground">{input.model}</span>
        <span className="flex flex-wrap items-center gap-2">
          {Number.isSafeInteger(totalTokens) && totalTokens > 0 ? <span>{totalTokens.toLocaleString()} <span>tokens</span></span> : null}
          {dimensions}<span className="uppercase">{extension}</span>
          <span>{(item.elapsed / 1000).toFixed(1)}s</span>
        </span>
      </div>
      <div className="relative grid min-h-52 flex-1 place-items-center overflow-hidden max-md:h-[38dvh] max-md:min-h-40 max-md:flex-none" style={dots}>
        {failed ? (
          <p role="alert" className="px-5 text-center text-sm">This image could not be displayed. Its link may have expired.</p>
        ) : (
          <Dialog>
            <DialogTrigger className="group absolute inset-3 cursor-zoom-in rounded outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="View full image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={input.prompt} referrerPolicy="no-referrer" className="size-full object-contain motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
                onError={() => setFailed(true)}
                onLoad={({ currentTarget }) => setDimensions(`${currentTarget.naturalWidth} × ${currentTarget.naturalHeight}`)} />
              <span className="absolute top-1 right-1 rounded-md border bg-control p-2 shadow-lift transition-colors group-hover:bg-accent"><Maximize2 className="size-4" /></span>
            </DialogTrigger>
            <DialogContent className="max-h-[96dvh] p-3 pt-12 sm:max-w-[94vw]">
              <DialogTitle className="sr-only">Generated image</DialogTitle>
              <DialogDescription className="sr-only" data-i18n-skip="true">{input.prompt}</DialogDescription>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={input.prompt} referrerPolicy="no-referrer" className="mx-auto max-h-[calc(96dvh-5rem)] object-contain" />
            </DialogContent>
          </Dialog>
        )}
      </div>
      <div className="grid min-w-0 gap-3 border-t bg-background px-4 py-4">
        <p data-i18n-skip="true" className="max-h-20 overflow-y-auto text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{input.prompt}</p>
        <div className="flex flex-wrap items-center gap-2">
          {item.blob && !failed && (
            <Button type="button" title="Edit this image" aria-label="Edit this image" onClick={() => onEdit(item)} disabled={!onEdit}>
              <Pencil /><span>Edit image</span>
            </Button>
          )}
          <Button variant="outline" title="Use settings" aria-label="Use settings" onClick={() => onReuse(input)}><RotateCcw /><span className="@max-[60rem]:hidden">Use settings</span></Button>
          <Button variant="ghost" size="icon" aria-label="Copy prompt" title="Copy prompt" onClick={copyPrompt}><Copy /></Button>
          <Button variant="ghost" size="icon" aria-label="Remove image" title="Remove image" onClick={() => onRemove(item.created)}><Trash2 /></Button>
          {extension ? (
            <Button asChild className="ml-auto" variant="outline">
              <a href={src} download={`${input.model}-${item.created}.${extension}`} title="Download" aria-label="Download"><Download /><span className="@max-[60rem]:hidden">Download</span></a>
            </Button>
          ) : (
            <Button asChild className="ml-auto" variant="outline">
              <a href={src} target="_blank" rel="noopener noreferrer"><ExternalLink />Open image</a>
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

export default function ImageResults({ size, job, results, selected, reference, onSelect, onReuse, onRemove, onEdit }) {
  const item = results.find((entry) => entry.created === selected) || results[0];
  return (
    <>
      {reference && !job ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-3 text-xs">
            <span className="font-medium">Reference image</span>
            <span className="min-w-0 truncate text-muted-foreground" data-i18n-skip="true">{reference.file.name}</span>
          </div>
          <div className="relative min-h-60 flex-1 overflow-hidden max-md:h-[38dvh] max-md:flex-none" style={dots}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={reference.src} className="absolute inset-0 size-full object-contain p-4" alt="Reference image" />
          </div>
        </>
      ) : job || !item ? (
        <div className="grid min-h-56 flex-1 place-items-center overflow-hidden" style={dots}>
          <FramingGuide key={job?.started || "empty"} size={job?.input.size || size} job={job} />
        </div>
      ) : (
        <Preview key={item.created} item={item} onReuse={onReuse} onRemove={onRemove} onEdit={onEdit} />
      )}
      {results.length ? (
        <div className="flex flex-col gap-2 border-t bg-background px-4 py-3">
          <div className="flex items-center gap-2 overflow-x-auto" aria-label="Images in this session">
            {results.map((entry, index) => (
              <button type="button" key={entry.created} onClick={() => onSelect(entry.created)} disabled={Boolean(job)}
                className="size-12 shrink-0 overflow-hidden rounded-md border-2 border-transparent outline-none aria-pressed:border-live focus-visible:border-foreground"
                aria-pressed={entry === item && !job && !reference} aria-label={`#${results.length - index} · ${entry.input.model}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={entry.src} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Only the last 6 images stay here. Download them before leaving this page.</p>
        </div>
      ) : null}
    </>
  );
}
