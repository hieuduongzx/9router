"use client";

import PropTypes from "prop-types";
import { Ban, Check, CircleCheck, CircleX, Copy, Ellipsis, FlaskConical, LoaderCircle, Route, Trash2 } from "lucide-react";
import { Badge, CapacityBadges } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";

function TestMark({ status }) {
  if (status === "ok") return <CircleCheck role="img" aria-label="Test passed" className="size-4 shrink-0 text-success" />;
  if (status === "error") return <CircleX role="img" aria-label="Test failed" className="size-4 shrink-0 text-destructive" />;
  return null;
}

TestMark.propTypes = { status: PropTypes.oneOf(["ok", "error"]) };

/** One model a caller can use. `callName` is what gets copied and typed into a client. */
export default function ModelRow({ selected, onSelect, callName, name, caps, isFree, testStatus, testing, copied, onCopy, onTest, onExport, exporting, onDisable, onRemove }) {
  const hasMenu = onExport || onDisable || onRemove;

  return (
    <li className="flex min-w-0 items-center gap-3 px-4 py-2 sm:px-5">
      {onSelect ? <Checkbox checked={selected} onCheckedChange={onSelect} aria-label={`Select ${callName}`} /> : null}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <code className="min-w-0 truncate font-mono text-sm" title={callName}>{callName}</code>
          <TestMark status={testStatus} />
          {isFree ? <Badge>Free</Badge> : null}
        </div>
        {name ? <p className="truncate text-sm text-muted-foreground">{name}</p> : null}
      </div>

      {/* The catalogue's search flag comes from documentation, not from a working test. */}
      {caps ? <CapacityBadges caps={{ ...caps, search: false }} className="hidden sm:inline-flex" /> : null}

      <div className="flex shrink-0 items-center">
        <Button type="button" variant="ghost" size="icon" onClick={onCopy} aria-label={copied ? `Copied ${callName}` : `Copy ${callName}`}>
          {copied ? <Check /> : <Copy />}
        </Button>
        {onTest ? (
          <Button type="button" variant="ghost" size="icon" onClick={onTest} disabled={testing} aria-label={`Test ${callName}`}>
            {testing ? <LoaderCircle className="animate-spin" /> : <FlaskConical />}
          </Button>
        ) : null}
        {hasMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={`More actions for ${callName}`}>
                {exporting ? <LoaderCircle className="animate-spin" /> : <Ellipsis />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {onExport ? <DropdownMenuItem disabled={exporting} onSelect={onExport}><Route />Add to model routes</DropdownMenuItem> : null}
              {onDisable ? <DropdownMenuItem onSelect={onDisable}><Ban />Disable</DropdownMenuItem> : null}
              {onRemove ? <DropdownMenuItem variant="destructive" onSelect={onRemove}><Trash2 />Remove</DropdownMenuItem> : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </li>
  );
}

ModelRow.propTypes = {
  selected: PropTypes.bool,
  onSelect: PropTypes.func,
  callName: PropTypes.string.isRequired,
  name: PropTypes.string,
  caps: PropTypes.object,
  isFree: PropTypes.bool,
  testStatus: PropTypes.oneOf(["ok", "error"]),
  testing: PropTypes.bool,
  copied: PropTypes.bool,
  onCopy: PropTypes.func.isRequired,
  onTest: PropTypes.func,
  onExport: PropTypes.func,
  exporting: PropTypes.bool,
  onDisable: PropTypes.func,
  onRemove: PropTypes.func,
};
