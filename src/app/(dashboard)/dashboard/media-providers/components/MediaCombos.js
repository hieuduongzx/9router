"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PropTypes from "prop-types";
import { ChevronRight, Plus } from "lucide-react";

import MemberIcon from "@/shared/components/MemberIcon";
import { Button } from "@/shared/components/ui/button";
import { describeMember, memberHealth } from "@/shared/utils/memberHealth";
import { notify } from "@/store/notificationStore";
import { comboRoutedModels } from "open-sse/services/comboMembers.js";

const MAX_ICONS = 6;

/** Combos of one kind: a single name that works through several providers in order. */
export default function MediaCombos({ kind, combos, connections, baseName, basePath }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const own = combos.filter((combo) => combo.kind === kind);

  const create = async () => {
    const taken = new Set(combos.map((combo) => combo.name));
    let name = baseName;
    for (let index = 1; taken.has(name); index += 1) name = `${baseName}-${index}`;
    setCreating(true);
    try {
      const response = await fetch("/api/combos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, models: [], kind }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The combo could not be created");
      router.push(`${basePath}/combo/${body.id}`);
    } catch (reason) {
      notify.error(reason.message);
      setCreating(false);
    }
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Combos</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">One model name that tries several providers in order.</p>
        </div>
        <Button variant="outline" size="sm" disabled={creating} onClick={create}><Plus /> Create combo</Button>
      </div>
      {own.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {own.map((combo) => {
            const members = comboRoutedModels(combo);
            return (
              <li key={combo.id}>
                <Link
                  href={`${basePath}/combo/${combo.id}`}
                  className="flex min-w-0 items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60 sm:px-6"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{combo.name}</span>
                    <span className="block text-[13px] text-muted-foreground">
                      {members.length === 0 ? "No providers yet" : members.length === 1 ? "1 provider" : `${members.length} providers`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {members.slice(0, MAX_ICONS).map((member) => (
                      <MemberIcon key={member} info={describeMember(member, { connections })} tone={memberHealth(member, { connections })?.tone} />
                    ))}
                    {members.length > MAX_ICONS ? <span className="text-[13px] text-muted-foreground">{`+${members.length - MAX_ICONS}`}</span> : null}
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

MediaCombos.propTypes = {
  kind: PropTypes.string.isRequired,
  combos: PropTypes.array.isRequired,
  connections: PropTypes.array.isRequired,
  baseName: PropTypes.string.isRequired,
  basePath: PropTypes.string.isRequired,
};
