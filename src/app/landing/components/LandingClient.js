"use client";

import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import ClosingSection from "./ClosingSection";
import ConnectSection from "./ConnectSection";
import ControlSection from "./ControlSection";
import CostSection from "./CostSection";
import Hero, { Points } from "./Hero";
import LiveSection from "./LiveSection";
import ModelExplorer from "./ModelExplorer";
import Section from "./Section";

const MODELS_SHOWN = 8;

/** One request for the catalog feeds the wheel, the price list and the estimate. */
export default function LandingClient() {
  const { models, loading, error } = usePublishedModels();
  return (
    <>
      <Hero models={models} loading={loading} />
      <Points />
      <Section id="models" labelledBy="models-title">
        <ModelExplorer models={models} loading={loading} error={error} heading="Models and prices" limit={MODELS_SHOWN} />
      </Section>
      {loading || models.length ? <CostSection models={models} /> : null}
      <ConnectSection />
      <ControlSection />
      <LiveSection />
      <ClosingSection />
    </>
  );
}
