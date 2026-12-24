import Link from "next/link";
import { Plus } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import Section, { PUBLIC_BUTTON, SectionHeading } from "./Section";

const QUESTIONS = [
  ["What happens when my balance runs out?", "New calls are refused until you add credit. You never owe anything, and your keys and history stay as they are."],
  ["How is a call priced?", "Input, output and cached tokens are each multiplied by the model's listed price. The result is rounded up to a whole cent and taken from your balance."],
  ["Do I have to change my code?", "Change the base URL and the key. The gateway accepts OpenAI chat, OpenAI Responses and Anthropic Messages, streaming included."],
  ["Can I give a key to someone else?", "Yes. Give them their own key with a spend limit, a list of allowed models and an end date, and stop it whenever you want."],
  ["Can I try a model first?", "Yes. The playground in your dashboard sends messages to any published model and shows the tokens and estimated cost of each reply."],
];

export default function ClosingSection() {
  return (
    <>
      <Section labelledBy="questions-title" className="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14">
        <SectionHeading id="questions-title" title="Before you start" />
        <div className="divide-y divide-grid-line border-y border-grid-line">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex min-h-12 list-none items-center justify-between gap-4 text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                {question}
                <Plus aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-snappy group-open:rotate-45" />
              </summary>
              <p className="max-w-[62ch] pb-4 text-pretty text-sm leading-[1.45rem] text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
      </Section>
      <Section className="overflow-hidden text-center">
        <div aria-hidden className="dot-field pointer-events-none absolute inset-0 opacity-30" />
        <div className="relative flex flex-col items-center gap-7">
          <h2 className="font-headline text-[1.75rem] leading-9 sm:text-[2.125rem] sm:leading-[2.625rem]">Your first key takes a minute</h2>
          <Button asChild size="lg" className={PUBLIC_BUTTON}><Link href="/login?mode=register">Create an account</Link></Button>
        </div>
      </Section>
    </>
  );
}
