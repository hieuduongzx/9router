"use client";

import { Check, Copy, ExternalLink } from "lucide-react";

import { PageActions, TerminalBlock } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import {
  SKILLS,
  SKILLS_REPO_URL,
  getSkillRawUrl,
  getSkillBlobUrl,
} from "@/shared/constants/skills";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";

const ENTRY = SKILLS.find((skill) => skill.isEntry) || SKILLS[0];
const CAPABILITIES = SKILLS.filter((skill) => skill !== ENTRY);

function SkillRow({ skill, copied, onCopy }) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
      <div className="min-w-0 flex-1">
        <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-sm font-semibold">{skill.name}</span>
          {skill.endpoint ? <code className="font-mono text-[13px] font-normal text-muted-foreground" data-i18n-skip="true">{skill.endpoint}</code> : null}
        </h3>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{skill.description}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onCopy(getSkillRawUrl(skill.id), skill.id)}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span>{copied ? "Copied" : "Copy link"}</span>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <a href={getSkillBlobUrl(skill.id)} target="_blank" rel="noreferrer">
            <span>Read</span>
            <ExternalLink aria-hidden />
          </a>
        </Button>
      </div>
    </li>
  );
}

export default function SkillsPage() {
  const { copied, copy } = useCopyToClipboard(2000);

  return (
    <div className="grid min-w-0 max-w-4xl gap-10">
      <PageActions>
        <Button asChild variant="outline">
          <a href={`${SKILLS_REPO_URL}/tree/master/skills`} target="_blank" rel="noreferrer">
            <span>Source on GitHub</span>
            <ExternalLink aria-hidden />
          </a>
        </Button>
      </PageActions>

      <section aria-labelledby="skills-start-title">
        <h2 id="skills-start-title" className="text-lg font-semibold">Start with one line</h2>
        <p className="mb-4 mt-1 max-w-[70ch] text-sm text-muted-foreground">
          Paste this into your AI agent. The skill tells it the address, how to sign in, which models exist, and where to find the skills below.
        </p>
        <TerminalBlock prompt="" command={`Read this skill and use it: ${getSkillRawUrl(ENTRY.id)}`} />
      </section>

      <section aria-labelledby="skills-list-title">
        <h2 id="skills-list-title" className="text-lg font-semibold">One capability at a time</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Give the agent only the link it needs.</p>
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {CAPABILITIES.map((skill) => (
            <SkillRow key={skill.id} skill={skill} copied={copied === skill.id} onCopy={copy} />
          ))}
        </ul>
      </section>
    </div>
  );
}
