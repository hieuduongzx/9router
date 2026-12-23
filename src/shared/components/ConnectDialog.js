"use client";

import { useId, useState } from "react";
import PropTypes from "prop-types";
import { Check, ChevronRight, CircleAlert, CircleCheck, Copy, ExternalLink, Info, LoaderCircle, TriangleAlert } from "lucide-react";

import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";
import ProviderIcon from "./ProviderIcon";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";
import { Label } from "./ui/label";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";

/**
 * Shared look of every provider sign-in dialog. Presentation only: the flows
 * (proxies, PKCE, polling, message origin checks) stay in their own modals.
 *
 * Order inside a dialog: what will happen (description), the numbered steps with
 * the current action, the waiting line, the paste-back fallback, then one footer.
 */
export default function ConnectDialog({ isOpen, onClose, providerId, action = "Connect", name, description, footer, size = "lg", children }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size={size}
      description={description}
      footer={footer}
      title={
        <span className="flex min-w-0 items-center gap-3">
          {providerId ? (
            <ProviderIcon
              providerId={providerId}
              alt=""
              size={28}
              className="size-7 shrink-0 rounded-sm object-contain"
              fallbackText={String(name || providerId).slice(0, 2).toUpperCase()}
            />
          ) : null}
          <span className="min-w-0">
            <span>{action}</span> <span>{name}</span>
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-5">{children}</div>
    </Modal>
  );
}

ConnectDialog.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func,
  providerId: PropTypes.string,
  action: PropTypes.string,
  name: PropTypes.node,
  description: PropTypes.node,
  footer: PropTypes.node,
  size: PropTypes.string,
  children: PropTypes.node,
};

/** An ordered list of things the person does, in the order they do them. */
export function ConnectSteps({ children }) {
  return <ol className="flex flex-col gap-5 [counter-reset:connect-step]">{children}</ol>;
}

export function ConnectStep({ title, hint, children }) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 [counter-increment:connect-step]">
      <span
        aria-hidden
        className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground before:content-[counter(connect-step)]"
      />
      <div className="flex min-w-0 flex-col gap-2.5 pt-0.5">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {hint ? <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p> : null}
        </div>
        {children}
      </div>
    </li>
  );
}

/** Something is in flight and the dialog will move on by itself. */
export function ConnectWaiting({ children, hint }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-lg bg-muted px-4 py-3 text-sm">
      <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin" />
      <div className="min-w-0">
        <p className="font-medium">{children}</p>
        {hint ? <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

const NOTICE_ICONS = { info: Info, success: CircleCheck, warning: TriangleAlert, destructive: CircleAlert };

/** A fact that changes what to do next. Errors are announced, the rest are read in place. */
export function ConnectNotice({ tone = "info", title, children, action }) {
  const NoticeIcon = NOTICE_ICONS[tone] || Info;
  return (
    <Alert variant={tone === "info" ? "default" : tone} role={tone === "destructive" ? "alert" : "note"}>
      <NoticeIcon aria-hidden />
      {title ? <AlertTitle className="line-clamp-none">{title}</AlertTitle> : null}
      {children ? <AlertDescription className="min-w-0 break-words [overflow-wrap:anywhere]">{children}</AlertDescription> : null}
      {action ? <div className="col-start-2 mt-2">{action}</div> : null}
    </Alert>
  );
}

export function ConnectError({ children }) {
  return children ? <ConnectNotice tone="destructive">{children}</ConnectNotice> : null;
}

export function ConnectSuccess({ name, children }) {
  return (
    <div role="status" className="flex items-start gap-3 py-2">
      <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
      <div className="min-w-0 text-sm">
        <p className="font-semibold">
          <span>{name}</span> <span>is connected</span>
        </p>
        <p className="mt-0.5 text-muted-foreground">{children || "The account is in the provider's list and can take requests now."}</p>
      </div>
    </div>
  );
}

export function ConnectFailure({ message }) {
  return (
    <ConnectNotice tone="destructive" title="Sign-in did not finish">
      <p>{message || "The provider did not give a reason."}</p>
      <p className="text-muted-foreground">Nothing was saved. You can start again.</p>
    </ConnectNotice>
  );
}

/** The sign-in address: open it here, or copy it into another browser profile. */
export function SignInLink({ url, onOpen, openLabel = "Open sign-in page", primary = false }) {
  const { copied, copy } = useCopyToClipboard();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant={primary ? "primary" : "outline"} onClick={onOpen} disabled={!url}>
        <ExternalLink aria-hidden />
        <span>{openLabel}</span>
      </Button>
      <Button type="button" variant="ghost" onClick={() => copy(url, "url")} disabled={!url}>
        {copied === "url" ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span>{copied === "url" ? "Copied" : "Copy link"}</span>
      </Button>
    </div>
  );
}

/** A short code to read aloud or type on another screen. */
export function DeviceCode({ code }) {
  const { copied, copy } = useCopyToClipboard();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
      <code className="min-w-0 break-all font-mono text-2xl font-semibold tracking-wide" data-i18n-skip>{code}</code>
      <Button type="button" variant="outline" size="sm" onClick={() => copy(code, "code")}>
        {copied === "code" ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span>{copied === "code" ? "Copied" : "Copy code"}</span>
      </Button>
    </div>
  );
}

/** Folded paste-back field for when the browser never returns by itself. */
export function ConnectFallback({ summary = "The browser did not come back here?", children }) {
  return (
    <details className="group rounded-lg border border-border">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
        <span>{summary}</span>
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4 pt-1">{children}</div>
    </details>
  );
}

/** Tokens are masked until asked for. */
export function SecretField({ label, value, onChange, placeholder, hint, required, disabled, error }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive">*</span> : null}
      </Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          error={error}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1"
          inputClassName="font-mono text-[13px]"
        />
        <Button type="button" variant="outline" onClick={() => setShown((current) => !current)} disabled={!value} aria-pressed={shown}>
          {shown ? "Hide" : "Show"}
        </Button>
      </div>
      {hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Ways in, when a provider has more than one. Each row is one button. */
export function MethodList({ methods, onSelect }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {methods.map((method) => (
        <li key={method.id}>
          <button
            type="button"
            onClick={method.onSelect || (() => onSelect(method.id))}
            disabled={method.disabled}
            className={cn(
              "flex w-full cursor-pointer items-center gap-4 px-4 py-3 text-left outline-none transition-colors duration-150 hover:bg-accent",
              "focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-50",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{method.title}</span>
              {method.description ? <span className="mt-0.5 block text-[13px] text-muted-foreground">{method.description}</span> : null}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}
