"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";

import ProviderIcon from "@/shared/components/ProviderIcon";
import { Button } from "@/shared/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/shared/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";
import { cn } from "@/shared/utils/cn";
import { formatRate } from "@/shared/utils/rates";

export default function ModelPicker({ groups, model, missingName, onChoose, inConversation, loading }) {
  const [open, setOpen] = useState(false);
  const label = model?.name || missingName || (loading ? "Loading models" : "No model");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" className="min-w-0 max-w-full justify-start px-2 text-[15px]" disabled={!groups.length} aria-label={`Model: ${label}`}>
          <span className={cn("truncate font-semibold", !model && "text-muted-foreground")} data-i18n-skip={model ? "true" : undefined}>{label}</span>
          <ChevronDown aria-hidden className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(26rem,calc(100vw-2rem))] p-0">
        <Command>
          <CommandInput placeholder="Search models" />
          <CommandList className="max-h-[min(24rem,60vh)]">
            <CommandEmpty>No model matches.</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup
                key={group.id}
                heading={group.name}
                className="px-1.5 pb-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:text-[13px] [&_[cmdk-group-heading]]:text-muted-foreground"
              >
                {group.models.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={`${group.name} ${item.name} ${item.id}`}
                    onSelect={() => { onChoose(item.id); setOpen(false); }}
                  >
                    <ProviderIcon providerId={group.icon || group.id} size={18} fallbackText={group.name.slice(0, 2)} />
                    <span className="min-w-0 flex-1 break-words" data-i18n-skip="true">{item.name}</span>
                    {item.pricing ? (
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title="Input and output price per million tokens">
                        {formatRate(item.pricing.input)} / {formatRate(item.pricing.output)}
                      </span>
                    ) : null}
                    <Check aria-hidden className={cn("size-4", item.id !== model?.id && "invisible")} />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
        {inConversation ? <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Choosing another model starts a new chat.</p> : null}
      </PopoverContent>
    </Popover>
  );
}
