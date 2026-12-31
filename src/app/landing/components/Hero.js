import Link from "next/link";
import PropTypes from "prop-types";
import { AudioLines, Braces, Coins } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import GatewayDrawing from "./GatewayDrawing";
import ModelReel from "./ModelReel";
import Section, { PUBLIC_BUTTON } from "./Section";
import StartButton from "./StartButton";

export default function Hero({ models, loading, week }) {
  const empty = !loading && models.length === 0;
  return (
    <Section className="grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div>
        <h1 className="font-headline text-[2.125rem] leading-[1.12] sm:text-[2.625rem]">
          One balance.
          <br />
          Every model.
        </h1>
        <p className="mt-5 max-w-[46ch] text-pretty text-base text-muted-foreground">
          Load credit once and call any published model with a single API key. Each call is charged at that model&rsquo;s listed rate. There is no subscription.
        </p>
        <div className="mt-9 flex flex-wrap gap-2.5">
          <StartButton />
          <Button asChild size="lg" variant="outline" className={PUBLIC_BUTTON}>{empty ? <Link href="#connect">Connect a client</Link> : <Link href="#models">See prices</Link>}</Button>
        </div>
      </div>
      <ModelReel models={models} loading={loading} fallback={<GatewayDrawing week={week} />} />
    </Section>
  );
}
Hero.propTypes = { models: PropTypes.array.isRequired, loading: PropTypes.bool, week: PropTypes.object.isRequired };

const POINTS = [
  { icon: Coins, color: "text-chip-cost", title: "Pay per call", body: "Your balance goes down by what each call used, rounded up to a cent. When it is empty, calls stop and nothing is owed." },
  { icon: Braces, color: "text-chip-requests", title: "Works with your tools", body: "Claude Code, Codex, Cursor or your own code. The gateway speaks the OpenAI and Anthropic formats and translates between them." },
  { icon: AudioLines, color: "text-chip-tokens", title: "More than chat", body: "Embeddings, images, speech and transcription go through the same address and the same key." },
];

export function Points() {
  return (
    <Section className="overflow-hidden">
      <div aria-hidden className="dot-field pointer-events-none absolute inset-x-0 bottom-0 h-2/3 opacity-35" />
      <div className="relative grid gap-10 sm:grid-cols-3 sm:gap-8 lg:gap-12">
        {POINTS.map((point) => (
          <div key={point.title}>
            <point.icon aria-hidden className={`size-7 ${point.color}`} strokeWidth={1.35} />
            <h2 className="mt-6 font-mono text-sm font-medium">{point.title}</h2>
            <p className="mt-1.5 max-w-[42ch] text-pretty text-sm leading-[1.45rem] text-muted-foreground">{point.body}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}
