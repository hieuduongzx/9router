"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Check, Copy, Download, Pause, Play, Search, Trash2 } from "lucide-react";

import { ConfirmModal, EmptyState, SegmentedControl } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { CONSOLE_LOG_CONFIG } from "@/shared/constants/config";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";

const MAX_LINES = CONSOLE_LOG_CONFIG.maxLines;

const LEVELS = [
  { value: "all", label: "All" },
  { value: "warn", label: "Warnings" },
  { value: "error", label: "Errors" },
];

// Only the level word is coloured; a wall of coloured lines hides the errors in it.
const LEVEL_CLASS = { warn: "font-semibold text-warning", error: "font-semibold text-destructive" };

/** Saves the lines on screen, so a problem can be sent to somebody. */
function downloadLines(entries) {
  const url = URL.createObjectURL(new Blob([entries.map((entry) => `${entry.level}\t${entry.line}`).join("\n")], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `router2k-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

// "[12:30:45] ▶ [CONTEXT] message" — every part but the message is optional.
const LINE_RE = /^(?:\[(\d{1,2}:\d{2}:\d{2})\]\s*)?(?:([^\w[\]]*)(\[[A-Za-z][^\]\n]*\]))?([\s\S]*)$/;

// Line ids are kept per page load so rows keep their identity as old lines drop off.
let nextId = 0;

function toEntry(raw) {
  const line = typeof raw === "string" ? raw : String(raw?.line ?? "");
  const [, time = "", symbol = "", context = "", message = ""] = line.match(LINE_RE) || [];
  return {
    id: nextId++,
    line,
    level: raw?.level || "log",
    time,
    context,
    message: `${symbol.trim() ? `${symbol.trim()} ` : ""}${message.trim()}`,
  };
}

const LogLine = memo(function LogLine({ entry }) {
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 px-4 py-1 hover:bg-muted sm:px-6">
      <span className={cn("text-muted-foreground", LEVEL_CLASS[entry.level])}>{entry.level}</span>
      <span className="min-w-0 whitespace-pre-wrap break-words">
        {entry.time ? <span className="tabular-nums text-muted-foreground">{entry.time} </span> : null}
        {entry.context ? <span className="font-semibold">{entry.context} </span> : null}
        {entry.message}
      </span>
    </li>
  );
});

export default function ConsoleLogClient() {
  const [logs, setLogs] = useState([]);
  const [connection, setConnection] = useState("connecting");
  const [frozen, setFrozen] = useState(null);
  const [level, setLevel] = useState("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [following, setFollowing] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const scrollRef = useRef(null);
  const { copied, copy } = useCopyToClipboard(1500);

  useEffect(() => {
    const source = new EventSource("/api/translator/console-logs/stream");
    const append = (lines) => setLogs((prev) => [...prev, ...lines.map(toEntry)].slice(-MAX_LINES));

    source.onopen = () => setConnection("live");
    source.onerror = () => setConnection("lost");
    source.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "init") setLogs(message.logs.slice(-MAX_LINES).map(toEntry));
      else if (message.type === "line") append([message.line]);
      else if (message.type === "lines") append(message.lines);
      else if (message.type === "clear") {
        setLogs([]);
        setFrozen(null);
      }
    };
    return () => source.close();
  }, []);

  const shown = frozen || logs;
  const paused = frozen !== null;
  const missed = useMemo(() => {
    if (!frozen) return 0;
    const last = frozen.at(-1)?.id ?? -1;
    return logs.filter((entry) => entry.id > last).length;
  }, [frozen, logs]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return shown.filter((entry) => (level === "all" || entry.level === level)
      && (!needle || entry.line.toLowerCase().includes(needle)));
  }, [shown, level, query]);

  // Errors scroll away fast, so the switch says how many there are before anyone looks.
  const levels = useMemo(() => LEVELS.map((option) => {
    const count = option.value === "all" ? 0 : shown.filter((entry) => entry.level === option.value).length;
    return count ? { ...option, label: <><span>{option.label}</span><span className="tabular-nums">{count}</span></> } : option;
  }), [shown]);

  useEffect(() => {
    if (following && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [visible, following]);

  const handleScroll = (event) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    setFollowing(scrollHeight - scrollTop - clientHeight < 32);
  };

  const handleClear = async () => {
    setConfirmClear(false);
    setError("");
    try {
      // The stream answers with "clear", which empties every open viewer.
      const res = await fetch("/api/translator/console-logs", { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The log was not cleared");
    } catch (err) {
      setError(err.message);
    }
  };

  const status = paused
    ? (missed ? `Paused, ${missed} new` : "Paused")
    : { live: "Live", connecting: "Connecting", lost: "Disconnected, retrying" }[connection];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 border-b px-4 py-3 sm:px-6 lg:flex-row lg:items-center">
        <h1 className="flex items-baseline gap-3">
          <span className="text-base font-semibold">Console log</span>
          <span role="status" className={cn("text-sm font-normal text-muted-foreground", connection === "lost" && !paused && "text-destructive")}>{status}</span>
        </h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:ml-auto">
          <SegmentedControl options={levels} value={level} onChange={setLevel} size="lg" ariaLabel="Level" />
          <div className="relative min-w-40 flex-1 lg:w-60 lg:flex-none">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter lines" aria-label="Filter lines" className="pl-9" />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" aria-pressed={paused} onClick={() => setFrozen(paused ? null : logs)}>
              {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
              <span>{paused ? "Resume" : "Pause"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => copy(visible.map((entry) => entry.line).join("\n"))}
              disabled={!visible.length}
              aria-label={copied ? "Copied" : "Copy the lines shown"}
              title="Copy the lines shown"
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            </Button>
            <Button type="button" variant="outline" size="icon" onClick={() => downloadLines(visible)} disabled={!visible.length} aria-label="Download the lines shown" title="Download the lines shown">
              <Download aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon" onClick={() => setConfirmClear(true)} disabled={!logs.length} aria-label="Clear the log" title="Clear the log">
              <Trash2 aria-hidden />
            </Button>
          </div>
        </div>
      </div>

      {error ? <Alert variant="destructive" className="rounded-none"><AlertDescription>{error}</AlertDescription></Alert> : null}

      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} onScroll={handleScroll} tabIndex={0} role="log" aria-label="Console log" className="h-full overflow-y-auto outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/40">
          {visible.length ? (
            <ul className="py-3 font-mono text-sm leading-5" data-i18n-skip="true">
              {visible.map((entry) => <LogLine key={entry.id} entry={entry} />)}
            </ul>
          ) : connection === "connecting" ? null : (
            <EmptyState
              className="h-full"
              title={!shown.length ? "Nothing logged yet"
                : query.trim() || level === "all" ? "No line matches"
                  : level === "error" ? "No errors in the log" : "No warnings in the log"}
              description={shown.length ? "Change the filter to see other lines." : "Lines appear here as the server writes them."}
              action={shown.length ? <Button type="button" variant="outline" onClick={() => { setLevel("all"); setQuery(""); }}>Show all lines</Button> : null}
            />
          )}
        </div>
        {!following && visible.length ? (
          <Button
            type="button"
            className="absolute bottom-4 left-1/2 -translate-x-1/2 shadow-float active:-translate-x-1/2"
            onClick={() => setFollowing(true)}
          >
            <ArrowDown aria-hidden />
            <span>Jump to latest</span>
          </Button>
        ) : null}
      </div>

      <ConfirmModal
        isOpen={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClear}
        title="Clear the log?"
        message="Every open console log is emptied, and the lines can't be brought back. Download them first if you still need them."
        confirmText="Clear the log"
      />
    </div>
  );
}
