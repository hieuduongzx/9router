"use client";

import { SquarePen, Trash2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";

function relativeTime(value) {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return "";
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

export default function ChatHistory({ sessions, activeId, onOpen, onNew, onDelete, onDeleteAll }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="p-3">
        <Button type="button" variant="outline" className="w-full justify-start" onClick={onNew}>
          <SquarePen aria-hidden />
          <span>New chat</span>
        </Button>
      </div>
      {sessions.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {sessions.map((session) => {
            const active = session.id === activeId;
            return (
              <li key={session.id} className={cn("flex items-center rounded-md", active ? "bg-secondary" : "hover:bg-accent")}>
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => onOpen(session.id)}
                  className="min-w-0 flex-1 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
                >
                  <span className="block truncate text-sm font-medium" data-i18n-skip="true">{session.title}</span>
                  <span className="block truncate text-xs text-muted-foreground" data-i18n-skip="true">{session.modelName} · {relativeTime(session.updatedAt)}</span>
                </button>
                <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" onClick={() => onDelete(session)} aria-label={`Delete ${session.title}`}>
                  <Trash2 aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-5 py-3 text-sm text-muted-foreground">Your chats are kept in this browser only.</p>
      )}
      {sessions.length > 1 ? (
        <div className="border-t p-2">
          <Button type="button" variant="ghost" className="w-full justify-start text-muted-foreground" onClick={onDeleteAll}>
            <Trash2 aria-hidden />
            <span>Delete all chats</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
