"use client";

import { useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import PropTypes from "prop-types";
import {
  Copy,
  KeyRound,
  LayoutDashboard,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./ui/command";
import { useTheme } from "@/shared/hooks/useTheme";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { notify } from "@/store/notificationStore";

/**
 * ⌘K command palette over the dashboard rail, built on `ui/command` (cmdk in
 * the Radix dialog — real focus trap, Escape, scroll lock).
 *
 * Navigation is the same list the sidebar renders (`flattenNavForPalette`), so
 * there is no server round-trip and no result that turns out not to exist.
 * Quick actions are client-only conveniences; the shell switch is plain
 * navigation, the same as the avatar menu's, and never writes any state.
 */
export default function JumpToPalette({ open, onClose, items, variant = "user", canSwitchShell = false }) {
  const router = useRouter();
  const shellPath = useShellPath();
  const { theme, setTheme } = useTheme();
  const { baseUrl } = useGatewayBaseUrl();
  const { copy } = useCopyToClipboard(1500);
  const returnFocusRef = useRef(null);

  const groups = useMemo(() => {
    const byGroup = new Map();
    for (const item of items) {
      const key = item.group || "Pages";
      if (!byGroup.has(key)) byGroup.set(key, []);
      byGroup.get(key).push(item);
    }
    return [...byGroup.entries()];
  }, [items]);

  const inAdminShell = variant === "admin";

  const run = (action) => {
    onClose();
    action();
  };

  const go = (href) => run(() => router.push(href));

  const themeOptions = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Command palette"
      description="Jump to a page or run a quick action."
      contentProps={{
        // The palette opens from a keyboard shortcut as often as from a button,
        // so there is no Radix trigger to return to: remember whatever had
        // focus and hand it back on close.
        onOpenAutoFocus: () => {
          returnFocusRef.current = document.activeElement;
        },
        onCloseAutoFocus: (event) => {
          const target = returnFocusRef.current;
          if (target && target.isConnected && typeof target.focus === "function") {
            event.preventDefault();
            target.focus();
          }
        },
      }}
      footer={
        <div className="flex items-center gap-4 border-t bg-muted/40 px-3.5 py-2 text-[11px] text-muted-foreground">
          <KeyHint keys={["↑", "↓"]} label="Navigate" />
          <KeyHint keys={["↵"]} label="Open" />
          <KeyHint keys={["Esc"]} label="Close" />
        </div>
      }
    >
      <CommandInput placeholder="Search pages and actions…" aria-label="Search pages and actions" />
      <CommandList>
        <CommandEmpty>No matching page or action.</CommandEmpty>

        {groups.map(([group, groupItems]) => (
          <CommandGroup key={group} heading={group}>
            {groupItems.map((item) => {
              const ItemIcon = item.icon;
              return (
                <CommandItem
                  key={`${item.href}-${item.label}`}
                  value={`${item.label} ${group} ${item.href}`}
                  onSelect={() => go(item.href)}
                >
                  {ItemIcon ? <ItemIcon aria-hidden /> : null}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}

        <CommandSeparator />

        <CommandGroup heading="Quick actions">
          <CommandItem
            value="copy gateway base url endpoint v1"
            disabled={!baseUrl}
            onSelect={() =>
              run(() => {
                copy(baseUrl, "base-url");
                notify.success(`Copied ${baseUrl}`);
              })
            }
          >
            <Copy aria-hidden />
            <span className="min-w-0 flex-1 truncate">Copy gateway base URL</span>
            <CommandShortcut className="font-mono tracking-normal">/v1</CommandShortcut>
          </CommandItem>

          <CommandItem
            value="create new api key"
            onSelect={() => go(shellPath("/dashboard/api-keys?new=1"))}
          >
            <KeyRound aria-hidden />
            <span className="min-w-0 flex-1 truncate">Create API key</span>
          </CommandItem>

          {canSwitchShell ? (
            <CommandItem
              value={inAdminShell ? "switch shell go to my dashboard user" : "switch shell go to admin panel"}
              onSelect={() =>
                // Full navigation on purpose, matching the avatar menu: the two
                // shells are separate layouts.
                run(() => window.location.assign(inAdminShell ? "/dashboard" : "/admin"))
              }
            >
              {inAdminShell ? <LayoutDashboard aria-hidden /> : <ShieldCheck aria-hidden />}
              <span className="min-w-0 flex-1 truncate">
                {inAdminShell ? "Go to My Dashboard" : "Go to Admin Panel"}
              </span>
              <CommandShortcut className="tracking-normal">Switch shell</CommandShortcut>
            </CommandItem>
          ) : null}
        </CommandGroup>

        <CommandGroup heading="Theme">
          {themeOptions.map((option) => {
            const ThemeIcon = option.icon;
            const active = theme === option.value;
            return (
              <CommandItem
                key={option.value}
                value={`theme ${option.label} mode appearance`}
                onSelect={() => run(() => setTheme(option.value))}
              >
                <ThemeIcon aria-hidden />
                <span className="min-w-0 flex-1 truncate">{option.label} theme</span>
                {active ? <CommandShortcut className="tracking-normal">Current</CommandShortcut> : null}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

function KeyHint({ keys, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex items-center gap-0.5">
        {keys.map((key) => (
          <kbd
            key={key}
            className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-background px-1 font-mono text-[10px] font-medium text-muted-foreground"
          >
            {key}
          </kbd>
        ))}
      </span>
      {label}
    </span>
  );
}

KeyHint.propTypes = {
  keys: PropTypes.arrayOf(PropTypes.string).isRequired,
  label: PropTypes.string.isRequired,
};

JumpToPalette.propTypes = {
  open: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  items: PropTypes.arrayOf(
    PropTypes.shape({
      href: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      group: PropTypes.string,
      icon: PropTypes.elementType,
    }),
  ).isRequired,
  variant: PropTypes.oneOf(["user", "admin"]),
  canSwitchShell: PropTypes.bool,
};
