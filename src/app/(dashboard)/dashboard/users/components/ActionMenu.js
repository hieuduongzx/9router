"use client";

import { MoreHorizontal } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Icon } from "@/shared/components/ui/icon";

/**
 * Overflow menu for account actions. Destructive items are kept apart by a rule.
 * @param {{items: Array<{label: string, icon: string, onSelect: () => void, disabled?: boolean, danger?: boolean}>, label: string, variant?: string}} props
 */
export default function ActionMenu({ items, label, variant = "ghost" }) {
  const renderItem = (item) => (
    <DropdownMenuItem
      key={item.label}
      disabled={item.disabled}
      onSelect={() => item.onSelect()}
      variant={item.danger ? "destructive" : "default"}
      className="min-h-9 cursor-pointer"
    >
      <Icon name={item.icon} />
      <span>{item.label}</span>
    </DropdownMenuItem>
  );
  const safe = items.filter((item) => !item.danger);
  const danger = items.filter((item) => item.danger);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant={variant} size="icon" aria-label={label} title="More actions">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {safe.map(renderItem)}
        {danger.length > 0 ? <DropdownMenuSeparator /> : null}
        {danger.map(renderItem)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
