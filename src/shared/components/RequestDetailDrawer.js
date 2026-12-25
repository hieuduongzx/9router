"use client";

import { useCallback, useState } from "react";
import PropTypes from "prop-types";
import { Check, ChevronDown, ChevronRight, ChevronUp, CircleX, Copy } from "lucide-react";
import Drawer from "./Drawer";
import StatusPill, { getStatusTone } from "./StatusPill";
import { formatCount, formatDateTime, formatDuration, formatExactMoney } from "./usageFormat";
import { cn } from "@/shared/utils/cn";
import { getCachedTokens, getCacheCreationTokens, getInputTokens, getOutputTokens } from "@/shared/utils/requestTokens";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { formatRequestReasoning } from "@/shared/utils/requestReasoning";

const REPORT_FIELD_LIMIT = 4000;

function clampForReport(value) {
  if (value == null) return "—";
  if (typeof value === "object") {
    // Server-side truncation marker — say so instead of dumping the wrapper object.
    if (value._truncated) {
      return `[truncated by server · original ${value._originalSize} chars]\n${value._preview || ""}`;
    }
    const json = JSON.stringify(value, null, 2);
    return json.length > REPORT_FIELD_LIMIT ? `${json.slice(0, REPORT_FIELD_LIMIT)}…[+${json.length - REPORT_FIELD_LIMIT} chars]` : json;
  }
  const text = String(value);
  return text.length > REPORT_FIELD_LIMIT ? `${text.slice(0, REPORT_FIELD_LIMIT)}…[+${text.length - REPORT_FIELD_LIMIT} chars]` : text;
}

/**
 * Flatten one request into a paste-ready plain-text report for bug reports.
 * The API key is deliberately left out; everything else the drawer shows is kept.
 */
export function buildDetailReport(detail, providerName) {
  if (!detail) return "";
  const tokens = detail.tokens || {};
  const request = detail.request || {};
  const lines = [
    "=== Router2k request detail ===",
    `id           : ${detail.id || "—"}`,
    `time         : ${detail.timestamp || "—"}`,
    ...(detail.provider ? [`provider     : ${providerName || detail.providerName || detail.provider}${
      (providerName || detail.providerName) && detail.provider !== (providerName || detail.providerName)
        ? ` (${detail.provider})`
        : ""
    }`] : []),
    `model        : ${detail.model || "—"}`,
    `thinking     : request ${formatRequestReasoning(detail.reasoning?.request)} / upstream ${formatRequestReasoning(detail.reasoning?.upstream)}`,
    `mode         : ${request.stream === true ? "stream" : request.stream === false ? "sync" : "—"}`,
    `status       : ${detail.status || "—"}`,
    `latency      : ttft ${formatDuration(detail.latency?.ttft)} / total ${formatDuration(detail.latency?.total)}`,
    `tokens       : in ${getInputTokens(tokens)} (cached ${getCachedTokens(tokens)}, cacheCreate ${getCacheCreationTokens(tokens)}) / out ${tokens.completion_tokens || tokens.output_tokens || 0}`,
    `cost         : total ${formatExactMoney(detail.listedCost ?? detail.cost)}${detail.charge != null ? `, charged ${formatExactMoney(detail.charge)}` : ""} (in ${formatExactMoney(detail.costInput)} / out ${formatExactMoney(detail.costOutput)})`,
  ];

  if (detail.account?.username || detail.account?.apiKeyName || detail.apiKeyName) {
    lines.push(`account      : ${detail.account?.username || "—"} · key ${detail.account?.apiKeyName || detail.apiKeyName || "—"}`);
  }
  if (detail.connectionId) lines.push(`connectionId : ${detail.connectionId}`);
  if (detail.pxpipe) {
    lines.push(`pxpipe       : ${detail.pxpipe.applied ? `applied · saved ${detail.pxpipe.savedPct || 0}% · ${detail.pxpipe.imageCount || 0} images` : `skipped${detail.pxpipe.reason ? ` (${detail.pxpipe.reason})` : ""}`}`);
  }

  const requestSummary = {
    stream: request.stream,
    max_tokens: request.max_tokens ?? request.max_completion_tokens,
    messages: Array.isArray(request.messages) ? request.messages.length : request.messageCount,
    tools: Array.isArray(request.tools) ? request.tools.length : request.toolCount,
    tool_choice: request.tool_choice,
    response_format: request.response_format,
    thinking: request.thinking ?? request.reasoning ?? request.enable_thinking,
    reasoning_effort: request.reasoning_effort,
    thinking_budget: request.thinking_budget,
    output_config: request.output_config,
    thinkingConfig: request.thinkingConfig ?? request.generationConfig?.thinkingConfig,
    temperature: request.temperature,
    top_p: request.top_p,
  };
  const definedSummary = Object.fromEntries(Object.entries(requestSummary).filter(([, value]) => value !== undefined));

  lines.push(
    "",
    `--- request params ---\n${JSON.stringify(definedSummary)}`,
    "",
    `--- provider request ---\n${clampForReport(detail.providerRequest)}`,
    "",
    `--- provider response ---\n${clampForReport(detail.providerResponse)}`,
    "",
    `--- response content ---\n${clampForReport(detail.response?.content)}`,
  );
  if (detail.response?.thinking) lines.push("", `--- response thinking ---\n${clampForReport(detail.response.thinking)}`);
  if (detail.response?.error) lines.push("", `--- error ---\n${clampForReport(detail.response.error)}`);

  return lines.join("\n");
}

function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

Section.propTypes = { title: PropTypes.string.isRequired, children: PropTypes.node };

function Row({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right text-foreground">{children}</dd>
    </div>
  );
}

Row.propTypes = { label: PropTypes.string.isRequired, children: PropTypes.node };

function Figure({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-lg font-semibold text-foreground">{value}</dd>
    </div>
  );
}

Figure.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.node };

function toText(value) {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function Payload({ title, value, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const { copied, copy } = useCopyToClipboard(1500);
  const text = toText(value);
  if (!text) return null;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 py-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-sm text-left text-sm font-medium text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-90")} />
          <span className="truncate">{title}</span>
        </button>
        <Button variant="ghost" size="sm" onClick={() => copy(text)} aria-label={`Copy ${title}`}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      {open ? (
        <pre className="terminal-block mb-3 max-h-[320px] max-w-full overflow-auto whitespace-pre-wrap break-words p-4">{text}</pre>
      ) : null}
    </div>
  );
}

Payload.propTypes = { title: PropTypes.string.isRequired, value: PropTypes.any, defaultOpen: PropTypes.bool };

function TokenTable({ detail }) {
  const tokens = detail.tokens;
  const input = getInputTokens(tokens);
  const output = getOutputTokens(tokens);
  const cached = getCachedTokens(tokens);
  const charged = detail.charge != null;
  const rows = [
    { label: "Input", tokens: input, cost: detail.costInput },
    // Always listed, even at zero: "read nothing from cache" is the fact people check for.
    { label: input > 0 ? `Read from cache (${Math.round((cached / input) * 100)}%)` : "Read from cache", tokens: cached, part: true },
    { label: "Written to cache", tokens: getCacheCreationTokens(tokens), part: true },
    { label: "Output", tokens: output, cost: detail.costOutput },
    ...(Number.isFinite(tokens?.reasoning_tokens) ? [{ label: "Thinking", tokens: tokens.reasoning_tokens, part: true }] : []),
  ];
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border text-xs text-muted-foreground">
          <th scope="col" className="py-2 text-left font-medium"><span className="sr-only">Kind</span></th>
          <th scope="col" className="py-2 text-right font-medium">Tokens</th>
          <th scope="col" className="py-2 text-right font-medium">Cost</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className={row.part ? "text-muted-foreground" : "text-foreground"}>
            <th scope="row" className={cn("py-1.5 text-left font-normal", row.part && "pl-4")}>{row.label}</th>
            <td className="py-1.5 text-right">{formatCount(row.tokens)}</td>
            <td className="py-1.5 text-right">{row.part ? "" : formatExactMoney(row.cost)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-border font-semibold">
          <th scope="row" className="py-2 text-left">{charged ? "Total at listed rates" : "Total"}</th>
          <td className="py-2 text-right">{formatCount(input + output)}</td>
          <td className="py-2 text-right">{formatExactMoney(detail.listedCost ?? detail.cost)}</td>
        </tr>
        {charged ? (
          <tr className="font-semibold">
            <th scope="row" colSpan={2} className="pb-2 text-left">Charged, rounded up to the cent</th>
            <td className="pb-2 text-right">{formatExactMoney(detail.charge)}</td>
          </tr>
        ) : null}
      </tfoot>
    </table>
  );
}

TokenTable.propTypes = { detail: PropTypes.object.isRequired };

export function useRequestDetailDrawer() {
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [detailError, setDetailError] = useState("");

  const viewDetail = useCallback(async (log) => {
    if (!log?.detailId) return;
    setLoadingDetailId(log.detailId);
    setDetailError("");
    try {
      const response = await fetch(
        `/api/usage/request-details/${encodeURIComponent(log.detailId)}`,
        { cache: "no-store" },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Unable to load request detail");

      const detailTokens = body.tokens || {};
      const hasStoredTokens = (detailTokens.prompt_tokens || detailTokens.input_tokens || 0)
        + (detailTokens.completion_tokens || detailTokens.output_tokens || 0) > 0;
      setSelectedDetail({
        ...body,
        tokens: hasStoredTokens
          ? detailTokens
          : {
              prompt_tokens: log.inputTokens || 0,
              completion_tokens: log.outputTokens || 0,
            },
        account: {
          username: log.username,
          email: log.email,
          apiKeyName: log.apiKeyName,
        },
      });
      setIsDrawerOpen(true);
    } catch (error) {
      setDetailError(error.message);
    } finally {
      setLoadingDetailId(null);
    }
  }, []);

  const closeDetail = useCallback(() => setIsDrawerOpen(false), []);

  return {
    closeDetail,
    detailError,
    isDrawerOpen,
    loadingDetailId,
    selectedDetail,
    viewDetail,
  };
}

export default function RequestDetailDrawer({
  detail,
  isOpen,
  onClose,
  providerName,
  showProviderDetails = true,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}) {
  // `detail.providerName` is the server-resolved label (custom providers are
  // stored under a generated id); `detail.provider` is that raw id, last resort.
  const resolvedProviderName = providerName || detail?.providerName || detail?.provider || "Unknown";
  const { copied, copy } = useCopyToClipboard(1500);

  const headerActions = (onPrev || onNext) ? (
    <>
      <Button variant="ghost" size="icon-sm" onClick={onPrev} disabled={!hasPrev} aria-label="Previous request"><ChevronUp aria-hidden /></Button>
      <Button variant="ghost" size="icon-sm" onClick={onNext} disabled={!hasNext} aria-label="Next request"><ChevronDown aria-hidden /></Button>
    </>
  ) : null;

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Request details" headerActions={headerActions} width="lg">
      {detail ? (
        // Keyed so opened payloads close again when stepping to the next request.
        <DetailBody
          key={detail.id}
          detail={detail}
          providerName={resolvedProviderName}
          showProviderDetails={showProviderDetails}
          copied={copied}
          copy={copy}
        />
      ) : null}
    </Drawer>
  );
}

/** Shown when the provider's own message is not available to the reader. */
function failureAdvice(status) {
  if (status === 429) return "The model was busy. Nothing was charged. Wait a moment, or try another model.";
  if (status === 499) return "Your app closed the connection before the model answered. Nothing was charged.";
  if (status >= 400 && status < 500) return "The model refused the request as it was sent. Nothing was charged. Check its size and parameters.";
  return "The model did not answer. Nothing was charged. Try again, or use another model.";
}

function DetailBody({ detail, providerName, showProviderDetails, copied, copy }) {
  const failed = ["failed", "rateLimited"].includes(getStatusTone(detail.status).key);
  const streamed = detail.request?.stream;
  const mode = streamed === true ? "Streaming" : streamed === false ? "Single response" : "—";
  const keyName = detail.account?.apiKeyName || detail.apiKeyName;
  const error = detail.response?.error;
  const errorCode = detail.response?.status;
  // Account history returns payloads as `{ redacted: true }`; only the admin detail route carries them.
  const redacted = Boolean(detail.request?.redacted);
  const pxpipe = detail.pxpipe;
  // The account list outlives the per-request record that timing comes from.
  const trimmed = detail.reasoning === null;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusPill status={detail.status} />
          <span className="text-sm text-muted-foreground">{formatDateTime(detail.timestamp, { seconds: true })}</span>
        </div>
        <p className="mt-3 break-words text-xl font-semibold tracking-[-0.01em] text-foreground">{detail.model || "Unknown model"}</p>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {detail.charge != null
            ? <Figure label="Charged" value={formatExactMoney(detail.charge)} />
            : <Figure label="Cost" value={formatExactMoney(detail.cost)} />}
          <Figure label="Duration" value={formatDuration(detail.latency?.total)} />
          <Figure label="First token" value={detail.latency?.ttft > 0 ? formatDuration(detail.latency.ttft) : "—"} />
          <Figure label="Tokens" value={formatCount(getInputTokens(detail.tokens) + getOutputTokens(detail.tokens))} />
        </dl>
        {failed ? (
          <Alert variant="destructive" className="mt-5">
            <CircleX aria-hidden />
            <AlertTitle>{errorCode ? `The provider answered ${errorCode}` : "The request failed"}</AlertTitle>
            <AlertDescription><p className="break-words">{error ? toText(error) : failureAdvice(errorCode)}</p></AlertDescription>
          </Alert>
        ) : null}
      </div>

      <Section title="Route">
        <dl className="divide-y divide-border border-y border-border">
          {detail.publicModel && detail.publicModel !== detail.model ? <Row label="Model requested">{detail.publicModel}</Row> : null}
          <Row label={detail.publicModel && detail.publicModel !== detail.model ? "Model used" : "Model"}>{detail.model || "—"}</Row>
          {showProviderDetails ? <Row label="Provider">{providerName}</Row> : null}
          {showProviderDetails && detail.connectionId ? (
            <Row label="Provider account"><code className="font-mono text-xs">{detail.connectionId}</code></Row>
          ) : null}
          {keyName ? <Row label="API key">{keyName}</Row> : null}
          {detail.account?.username ? <Row label="Account">{detail.account.username}</Row> : null}
          {trimmed ? null : (
            <>
              <Row label="Mode">{mode}</Row>
              <Row label="Thinking requested">{formatRequestReasoning(detail.reasoning?.request, "Not set")}</Row>
              <Row label="Thinking sent to provider">{formatRequestReasoning(detail.reasoning?.upstream, "Not set")}</Row>
            </>
          )}
        </dl>
        {trimmed ? <p className="mt-2 text-sm text-muted-foreground">Timing and thinking are kept for the most recent requests only.</p> : null}
        <p className="mt-2 text-sm text-muted-foreground">
          When a route falls back to another provider, each attempt is logged as its own request.
        </p>
      </Section>

      <Section title="Tokens and cost">
        <TokenTable detail={detail} />
      </Section>

      {pxpipe ? (
        <Section title="Image compression (PXPIPE)">
          <dl className="divide-y divide-border border-y border-border">
            <Row label="Result">{pxpipe.applied ? "Applied" : "Skipped"}</Row>
            {pxpipe.applied ? (
              <>
                <Row label="Input before, estimated">{formatCount(pxpipe.tokensBeforeEst)} tokens</Row>
                <Row label="Input after, estimated">{formatCount(pxpipe.tokensAfterEst)} tokens</Row>
                <Row label="Savings">{pxpipe.savedPct || 0}%</Row>
                <Row label="Images">{pxpipe.imageCount || 0} in {formatDuration(pxpipe.durationMs || 0)}</Row>
              </>
            ) : (
              <Row label="Reason">{[pxpipe.reason, pxpipe.detail].filter(Boolean).join(": ") || "—"}</Row>
            )}
          </dl>
        </Section>
      ) : null}

      <Section title="Payloads">
        {redacted ? (
          <p className="text-sm text-muted-foreground">Prompts and replies are not shown in account history.</p>
        ) : (
          <div className="divide-y divide-border border-y border-border">
            <Payload title="Client request" value={detail.request} />
            {showProviderDetails ? <Payload title="Request sent to provider" value={detail.providerRequest} /> : null}
            {showProviderDetails ? <Payload title="Provider response" value={detail.providerResponse} /> : null}
            <Payload title="Thinking" value={detail.response?.thinking} />
            <Payload title="Response to client" value={detail.response?.content || (error ? "" : "[No content]")} />
          </div>
        )}
      </Section>

      <Section title="For support">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <code className="min-w-0 break-all font-mono text-xs text-muted-foreground">{detail.id}</code>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => copy(String(detail.id || ""), "trace")}>
              {copied === "trace" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied === "trace" ? "Copied" : "Copy ID"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => copy(buildDetailReport(detail, providerName), "report")}>
              {copied === "report" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied === "report" ? "Copied" : "Copy report"}
            </Button>
          </div>
        </div>
      </Section>
    </div>
  );
}

DetailBody.propTypes = {
  detail: PropTypes.object.isRequired,
  providerName: PropTypes.string,
  showProviderDetails: PropTypes.bool,
  copied: PropTypes.string,
  copy: PropTypes.func.isRequired,
};

RequestDetailDrawer.propTypes = {
  detail: PropTypes.object,
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  providerName: PropTypes.string,
  showProviderDetails: PropTypes.bool,
  onPrev: PropTypes.func,
  onNext: PropTypes.func,
  hasPrev: PropTypes.bool,
  hasNext: PropTypes.bool,
};
