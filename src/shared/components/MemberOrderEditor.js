"use client";

import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { ArrowDown, ArrowUp, ArrowUpToLine, Ellipsis, GripVertical, LoaderCircle, Pencil, Play, Trash2 } from "lucide-react";

import MemberIcon from "./MemberIcon";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";
import { cn } from "@/shared/utils/cn";

const TONES = {
  success: "text-success",
  warning: "text-warning",
  error: "text-destructive",
  muted: "text-muted-foreground",
};

function MemberRow({
  id,
  member,
  position,
  index,
  count,
  info,
  status,
  result,
  enabled,
  onToggle,
  onMove,
  onRename,
  onTest,
  onRemove,
  editing,
  setEditing,
  busy,
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: busy });
  const [draft, setDraft] = useState(member);

  const commit = () => {
    const next = draft.trim();
    if (next && next !== member) onRename(next);
    setEditing(false);
  };

  // Escape closes the surrounding dialog, so it has to stop here while editing.
  const onKeyDown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setEditing(false);
    }
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative flex min-w-0 items-center gap-2 border-b border-border bg-card py-2.5 pl-1.5 pr-2 last:border-b-0 sm:gap-3 sm:pr-3",
        isDragging && "z-10 rounded-lg border-transparent shadow-float",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${member}`}
        className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 active:cursor-grabbing"
      >
        <GripVertical aria-hidden className="size-4" />
      </button>

      <span className={cn("w-5 shrink-0 text-center text-sm font-semibold", enabled ? "text-foreground" : "text-muted-foreground")}>
        {enabled ? position : "–"}
      </span>
      <MemberIcon info={info} tone={enabled ? status?.tone : undefined} size={24} />

      {editing ? (
        <Input
          autoFocus
          aria-label="Model ID"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className="h-9 min-w-0 flex-1 font-mono"
        />
      ) : (
        <div className="min-w-0 flex-1">
          <p className={cn("break-words text-sm font-medium leading-5", enabled ? "text-foreground" : "text-muted-foreground")}>
            {info?.title || member}
          </p>
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
            {info?.providerName ? <span>{info.providerName}</span> : null}
            {result ? (
              <span className={cn("inline-flex min-w-0 items-center gap-1 break-words", TONES[result.tone])}>
                {result.busy ? <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin" /> : null}
                {result.label}
              </span>
            ) : enabled && status?.label ? (
              <span className={cn("min-w-0 break-words", TONES[status.tone])}>{status.label}</span>
            ) : null}
            {enabled ? null : <span>Skipped</span>}
          </p>
        </div>
      )}

      <div className="flex shrink-0 items-center gap-0.5">
        <Button type="button" variant="ghost" size="icon-sm" className="max-sm:hidden" disabled={busy || index === 0} onClick={() => onMove(index - 1)} aria-label={`Move ${member} up`}>
          <ArrowUp />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" className="max-sm:hidden" disabled={busy || index === count - 1} onClick={() => onMove(index + 1)} aria-label={`Move ${member} down`}>
          <ArrowDown />
        </Button>
        {onToggle ? (
          <span className="mx-1.5 inline-flex">
            <Switch checked={enabled} disabled={busy} onCheckedChange={onToggle} aria-label={`Use ${member}`} />
          </span>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={`More actions for ${member}`}>
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44" onCloseAutoFocus={(event) => editing && event.preventDefault()}>
            {onTest ? (
              <DropdownMenuItem disabled={result?.busy} onSelect={onTest}>
                <Play /> Test member
              </DropdownMenuItem>
            ) : null}
            {onRename ? (
              <DropdownMenuItem onSelect={() => { setDraft(member); setEditing(true); }}>
                <Pencil /> Edit model ID
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(0)}>
              <ArrowUpToLine /> Move to top
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === 0} className="sm:hidden" onSelect={() => onMove(index - 1)}>
              <ArrowUp /> Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === count - 1} className="sm:hidden" onSelect={() => onMove(index + 1)}>
              <ArrowDown /> Move down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <Trash2 /> Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

/**
 * The ordered member list of a route or a media combo: drag by the handle, use
 * the arrow keys on it, or press the up and down buttons. The caller owns the
 * data; members are plain routing strings and must be unique.
 */
export default function MemberOrderEditor({
  members,
  onChange,
  disabledMembers = [],
  onToggle,
  onRename,
  onRemove,
  onTest,
  describe,
  getStatus,
  getResult,
  busy = false,
}) {
  const [editingMember, setEditingMember] = useState("");
  const off = useMemo(() => new Set(disabledMembers), [disabledMembers]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // Older rows can hold the same member twice, so the id carries its occurrence.
  const items = useMemo(() => {
    const result = [];
    let position = 0;
    for (const member of members) {
      const occurrence = result.filter((item) => item.member === member).length;
      if (!off.has(member)) position += 1;
      result.push({ id: `${member}#${occurrence}`, member, position });
    }
    return result;
  }, [members, off]);

  const move = (from, to) => {
    if (to < 0 || to >= members.length || from === to) return;
    onChange(arrayMove(members, from, to));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={({ active, over }) => {
        if (!over) return;
        move(items.findIndex((item) => item.id === active.id), items.findIndex((item) => item.id === over.id));
      }}
    >
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <ol className="min-w-0 rounded-lg border border-border [&>li:first-child]:rounded-t-lg [&>li:last-child]:rounded-b-lg">
          {items.map(({ id, member, position }, index) => (
            <MemberRow
              key={id}
              id={id}
              member={member}
              index={index}
              count={items.length}
              position={position}
              info={describe?.(member)}
              status={getStatus?.(member)}
              result={getResult?.(member, index)}
              enabled={!off.has(member)}
              busy={busy}
              editing={editingMember === id}
              setEditing={(next) => setEditingMember(next ? id : "")}
              onMove={(to) => move(index, to)}
              onToggle={onToggle ? (next) => onToggle(member, next) : undefined}
              onRename={onRename ? (next) => onRename(index, next) : undefined}
              onTest={onTest ? () => onTest(member) : undefined}
              onRemove={() => onRemove(index)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

MemberOrderEditor.propTypes = {
  members: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  disabledMembers: PropTypes.arrayOf(PropTypes.string),
  onToggle: PropTypes.func,
  onRename: PropTypes.func,
  onTest: PropTypes.func,
  describe: PropTypes.func,
  getStatus: PropTypes.func,
  getResult: PropTypes.func,
  busy: PropTypes.bool,
};
