"use client";

import { useEffect } from "react";

import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import ClosingSection from "./ClosingSection";
import ConnectSection from "./ConnectSection";
import ControlSection from "./ControlSection";
import CostSection from "./CostSection";
import Hero, { Points } from "./Hero";
import LiveSection from "./LiveSection";
import ModelExplorer from "./ModelExplorer";
import Section from "./Section";
import { useWeekRanking } from "./useWeekRanking";

const MODELS_SHOWN = 8;

/** One request for the catalog feeds the wheel, the price list and the estimate. */
export default function LandingClient() {
  const { models, loading, error } = usePublishedModels();
  const week = useWeekRanking();

  // The price list changes height when it arrives, which moves whatever a link
  // such as /#cost had scrolled to.
  useEffect(() => {
    if (!loading && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loading]);

  return (
    <>
      <Hero models={models} loading={loading} week={week} />
      <Points />
      <Section id="models" labelledBy="models-title">
        {/* Without prices there is no estimate: "Cost" leads here, where the reason is. */}
        {loading || models.length ? null : <span id="cost" className="absolute top-0 scroll-mt-14" />}
        <ModelExplorer models={models} loading={loading} error={error} heading="Models and prices" limit={MODELS_SHOWN} />
      </Section>
      {loading || models.length ? <CostSection models={models} /> : null}
      <ConnectSection />
      <ControlSection />
      <LiveSection week={week} />
      <ClosingSection />
    </>
  );
}
