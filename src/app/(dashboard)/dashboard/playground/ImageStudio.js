"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Check, Frame, RefreshCw, Square } from "lucide-react";
import { EmptyState, Select } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Textarea } from "@/shared/components/ui/textarea";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { formatRate } from "@/shared/utils/modelPricing";
import { referenceLimitError } from "@/shared/utils/imageReferences";
import ImageResults from "./ImageResults";
import ImageReferences, { useImageReferences } from "./ImageReferences";
import { IMAGE_FORMATS, IMAGE_QUALITY, IMAGE_SIZES, MAX_PROMPT, imageError, requestImage } from "./imageRequest";

const STARTERS = [
  {
    title: "Product photo",
    en: "A matte black camera on a brushed steel table, grazing window light, crisp reflections and soft film grain. Studio product photograph, no lettering.",
    vi: "Máy ảnh đen nhám trên bàn thép xước, ánh sáng xiên từ cửa sổ, phản chiếu rõ nét và hạt phim mịn. Ảnh chụp sản phẩm trong studio, không chữ.",
  },
  {
    title: "Landscape",
    en: "Layers of rice terraces in Mù Cang Chải at sunrise. A tiny red umbrella on a winding path, wisps of mist in the valley, panoramic film photograph.",
    vi: "Ruộng bậc thang Mù Cang Chải lúc bình minh. Chiếc ô đỏ nhỏ trên lối đi uốn lượn, sương mỏng dưới thung lũng, ảnh phim toàn cảnh.",
  },
  {
    title: "Poster",
    en: "A screen-printed travel poster for Hội An at blue hour. Lanterns reflected on the river, bold shapes, warm gold ink on deep navy paper. Title: HỘI AN.",
    vi: "Áp phích du lịch Hội An in lụa vào giờ xanh. Đèn lồng soi bóng trên sông, mảng hình lớn, mực vàng ấm trên giấy xanh đậm. Tiêu đề HỘI AN.",
  },
];
const EDIT_STARTERS = [
  { title: "Background", en: "Replace the background with a warm, light grey studio backdrop. Preserve the subject, edges and natural shadows.", vi: "Đổi nền thành phông studio xám sáng hơi ấm. Giữ nguyên chủ thể, đường viền và bóng đổ tự nhiên." },
  { title: "Lighting", en: "Relight the scene with soft golden hour light from the left. Keep the composition and subject unchanged.", vi: "Đổi ánh sáng thành nắng vàng dịu từ bên trái. Giữ nguyên bố cục và chủ thể." },
  { title: "Watercolor", en: "Paint this as a watercolor on textured paper, keeping the original framing and colors.", vi: "Vẽ lại bằng màu nước trên giấy có vân, giữ nguyên khung hình và màu chủ đạo." },
];
const HISTORY_SIZE = 6;
const CHOICE = "rounded-md border text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default";
const ACTIVE = "border-live bg-accent text-foreground";
const INACTIVE = "border-input bg-control hover:bg-muted";

// Scroll only the studio. scrollIntoView can also move the entire shell on
// short mobile screens, hiding the mode switch and the selected key.
function showResult(panel, preview, pending) {
  if (!panel || !preview || getComputedStyle(preview).position === "sticky") return;
  const frame = panel.getBoundingClientRect();
  const target = preview.getBoundingClientRect();
  if (pending && target.left > frame.left + 1) return;
  // Keep Stop in reach while the preview is below the form.
  panel.scrollTop += target.top - frame.top - (pending ? 104 : 0);
}

function blockedReason(catalog, keys, apiKey, admin, models) {
  if (catalog.error || keys.error) return { title: catalog.error || keys.error };
  if (!catalog.models.length) return {
    title: "No image models are available",
    description: admin ? "Connect an account and enable a model under Text to image." : "Image creation is available when your administrator enables an image model.",
    href: admin && "/admin/media-providers/image", label: "Configure image models",
  };
  if (!apiKey) return {
    title: "You need an API key", description: "Create a key to use image models.", href: "/dashboard/api-keys?new=1", label: "Create a key",
  };
  if (apiKey.limitStatus?.expired || apiKey.limitStatus?.blocked || !models.length) return {
    title: apiKey.limitStatus?.expired ? "This key has expired" : apiKey.limitStatus?.blocked ? "This key reached its limit" : "This key has no image access",
    description: "Choose a different key or review the key’s limits and model access.",
    href: "/dashboard/api-keys", label: "Manage keys",
  };
  return null;
}

function SizeChoices({ size, onChange }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">Aspect ratio</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {IMAGE_SIZES.map(({ value, label }) => {
          const [w, h] = value.split("x").map(Number);
          return (
            <button key={value} type="button" title={value === "auto" ? label : value}
              aria-pressed={size === value} onClick={() => onChange(value)}
              className={cn(CHOICE, "flex min-h-14 flex-col items-center justify-center gap-1 py-2 text-xs", size === value ? ACTIVE : INACTIVE)}>
              <span className="grid h-4 place-items-center" aria-hidden>
                {value === "auto" ? <Frame className="size-4" /> : (
                  <span className="rounded-[2px] border-[1.5px] border-current" style={{ width: w / 84, height: h / 84 }} />
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function ImageStudio({ catalog, keys, apiKey, admin, form }) {
  const shellPath = useShellPath();
  const { draft, update, model, models, setChosen } = form;
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [job, setJob] = useState(null);
  const [error, setError] = useState("");
  const promptRef = useRef(null);
  const panelRef = useRef(null);
  const previewRef = useRef(null);
  const errorRef = useRef(null);
  const controller = useRef(null);
  const urls = useRef(new Set());
  const refs = useImageReferences({ references: draft.references, update, panel: panelRef, busy: Boolean(job) });
  const editing = draft.references.length > 0;
  const block = blockedReason(catalog, keys, apiKey, admin, models);
  const canSubmit = Boolean(model) && !block && !job && !refs.checking && !refs.error && Boolean(draft.prompt.trim()) && draft.prompt.length <= MAX_PROMPT;

  useEffect(() => {
    const retained = urls.current;
    return () => {
      controller.current?.abort();
      for (const url of retained) URL.revokeObjectURL(url);
      retained.clear();
    };
  }, []);

  useEffect(() => {
    for (const url of urls.current) {
      if (results.some((item) => item.src === url)) continue;
      URL.revokeObjectURL(url);
      urls.current.delete(url);
    }
  }, [results]);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  useEffect(() => {
    if (job) showResult(panelRef.current, previewRef.current, true);
  }, [job]);

  useEffect(() => {
    if (selected != null) showResult(panelRef.current, previewRef.current, false);
  }, [selected]);

  const handleGenerate = async (event) => {
    event.preventDefault();
    if (!canSubmit || controller.current) return;
    const pending = new AbortController();
    controller.current = pending;
    // History holds settings and output only. Removing a reference releases
    // its original bytes, even if the result remains in the history strip.
    const { references, ...settings } = draft;
    const files = references.map((ref) => ref.file);
    const input = { ...settings, prompt: draft.prompt.trim(), model: model.id };
    const started = event.timeStamp;
    setJob({ started, input, editing });
    setError("");
    try {
      const { blob, url, usage, elapsed } = await requestImage({ ...input, files, apiKey: apiKey.key, signal: pending.signal });
      if (pending.signal.aborted) return;
      const src = blob ? URL.createObjectURL(blob) : url;
      if (blob) urls.current.add(src);
      const item = {
        src, blob, input, usage, elapsed, created: Math.floor(performance.timeOrigin + started),
        extension: blob?.type.split("/")[1],
      };
      setResults((items) => [item, ...items].slice(0, HISTORY_SIZE));
      refs.setActive(null);
      setSelected(item.created);
      window.dispatchEvent(new Event("account-profile-updated"));
      if (apiKey.limitStatus) void keys.refresh();
    } catch (reason) {
      if (!pending.signal.aborted) {
        setError(imageError(reason.status));
        if (reason.status === 404) void catalog.refresh();
        if ([401, 403, 429].includes(reason.status)) void keys.refresh();
      }
    } finally {
      if (controller.current === pending) {
        controller.current = null;
        setJob(null);
      }
    }
  };

  const applyPrompt = (next) => {
    update(next);
    setError("");
    promptRef.current?.focus();
  };

  const editResult = (item) => {
    const file = new File([item.blob], `image.${item.extension}`, { type: item.blob.type });
    const limit = referenceLimitError([file]);
    if (limit) {
      setError(limit);
      return;
    }
    refs.setActive(0);
    refs.setError("");
    if (models.some((entry) => entry.id === item.input.model)) setChosen(item.input.model);
    applyPrompt({ references: [refs.preview(file)], prompt: "", size: item.input.size, quality: item.input.quality, format: item.input.format });
  };

  if (catalog.loading || keys.loading) return <Skeleton className="m-5 flex-1" />;
  const needsKey = !apiKey && models.length > 0 && !keys.error && !catalog.error;
  if (block && !needsKey && !results.length && !job) {
    return (
      <EmptyState className="flex-1" title={block.title} description={block.description} action={
        block.href ? <Button asChild><Link href={shellPath(block.href)}>{block.label}</Link></Button>
          : <Button variant="outline" onClick={() => { keys.refresh(); catalog.refresh(); }}><RefreshCw />Try again</Button>
      } />
    );
  }

  return (
    <div ref={panelRef} className="@container relative min-h-0 min-w-0 flex-1 overflow-y-auto" {...refs.dropHandlers}>
      {refs.dragging && (
        <div className="pointer-events-none sticky top-0 z-20 h-0">
          <div className="grid h-[calc(100dvh-9rem)] place-items-center border-2 border-dashed border-live bg-background/90 text-lg font-medium">Drop images to edit</div>
        </div>
      )}
      <div className="grid min-h-full min-w-0 grid-cols-1 @min-[48rem]:grid-cols-[minmax(20rem,23rem)_minmax(0,1fr)]">
        <form onSubmit={handleGenerate} className="flex min-w-0 flex-col gap-4 border-b px-4 py-5 @min-[48rem]:border-r @min-[48rem]:border-b-0 @min-[48rem]:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{editing ? "Edit image" : "Text to image"}</h2>
            {admin ? <Link className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" href="/admin/media-providers/image">Configure models</Link> : null}
          </div>
          <fieldset className="flex min-w-0 flex-col gap-1.5">
            <legend className="mb-2 text-sm font-medium">Image model</legend>
            {models.map((entry) => (
              <button key={entry.id} type="button" aria-pressed={model?.id === entry.id} onClick={() => { setChosen(entry.id); setError(""); }}
                className={cn(CHOICE, "flex min-w-0 items-center justify-between gap-2 px-3 py-2.5 text-left", model?.id === entry.id ? ACTIVE : INACTIVE)}>
                <span data-i18n-skip="true">
                  <span className="block font-semibold">{entry.name}</span>
                  <span className="block break-all font-mono text-xs text-muted-foreground">{entry.id}</span>
                </span>
                {model?.id === entry.id ? <Check aria-hidden className="size-4 shrink-0" /> : null}
              </button>
            ))}
            {!block && !model ? (
              <p role="alert" className="text-sm text-muted-foreground">Your last model is unavailable with this key. Select a model or change keys.</p>
            ) : null}
          </fieldset>
          <ImageReferences input={refs} />
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="image-prompt">{editing ? "Editing instructions" : "Image prompt"}</Label>
              <span className="text-xs tabular-nums text-muted-foreground">{draft.prompt.length} / {MAX_PROMPT}</span>
            </div>
            <Textarea
              ref={promptRef} id="image-prompt" required maxLength={MAX_PROMPT} rows={5}
              placeholder={editing ? "Describe what to change and what to keep…" : "Describe the subject, light, setting and style…"}
              className="max-h-64 min-h-28 resize-y leading-6 [field-sizing:fixed]"
              value={draft.prompt} onChange={(event) => update({ prompt: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form.requestSubmit();
                }
              }}
            />
            <div className="flex flex-wrap gap-1.5">
              {(editing ? EDIT_STARTERS : STARTERS).map((starter) => (
                <Button type="button" key={starter.title} variant="secondary" size="xs" className="max-md:h-9"
                  onClick={() => applyPrompt({ prompt: document.documentElement.lang.startsWith("vi") ? starter.vi : starter.en })}>
                  {starter.title}
                </Button>
              ))}
            </div>
          </div>
          <SizeChoices size={draft.size} onChange={(size) => update({ size })} />
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <Select label="Quality" value={draft.quality} placeholder="" options={IMAGE_QUALITY} onChange={(event) => update({ quality: event.target.value })} />
            <Select label="File format" value={draft.format} placeholder="" options={IMAGE_FORMATS} onChange={(event) => update({ format: event.target.value })} />
          </div>
          <div className="flex flex-col gap-2.5">
            {block && !needsKey ? <p role="alert" className="text-sm text-destructive">{block.title}</p> : null}
            {error ? <p role="alert" ref={errorRef} className="text-sm text-destructive">{error}</p> : null}
            {job ? (
              <Button key="stop" type="button" size="lg" variant="outline" onClick={(event) => {
                // Aborting may re-render this form before the browser's click
                // default action. Never let a stop click submit another job.
                event.preventDefault();
                controller.current?.abort();
              }}><Square />Stop generation</Button>
            ) : needsKey ? (
              <Button asChild size="lg"><Link href={shellPath(block.href)}>{block.label}</Link></Button>
            ) : (
              <Button key="submit" type="submit" size="lg" disabled={!canSubmit}><ArrowUp />{editing ? "Apply edits" : "Generate image"}</Button>
            )}
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
              {model?.pricing ? (
                <span>{formatRate(model.pricing.input)} / {formatRate(model.pricing.output)} <span>per 1M tokens in / out</span></span>
              ) : model ? <span>No token rate set</span> : null}
              <kbd className="hidden font-mono md:inline">Ctrl ↵</kbd>
            </div>
          </div>
        </form>
        <div ref={previewRef} className="flex min-h-[22rem] min-w-0 flex-col bg-canvas @min-[48rem]:[@media(min-height:42rem)]:sticky @min-[48rem]:top-0 @min-[48rem]:[@media(min-height:42rem)]:h-[calc(100dvh-7rem)]">
          <ImageResults
            size={draft.size} job={job} results={results} selected={selected}
            reference={draft.references[refs.active ?? (!results.length ? 0 : -1)]}
            onSelect={(id) => { refs.setActive(null); setSelected(id); }}
            onEdit={refs.checking ? null : editResult}
            onRemove={(created) => setResults((items) => items.filter((item) => item.created !== created))}
            onReuse={({ model, ...values }) => { setChosen(model); applyPrompt(values); }}
          />
        </div>
      </div>
    </div>
  );
}
