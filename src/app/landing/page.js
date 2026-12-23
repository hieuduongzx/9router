import ConnectSection from "./components/ConnectSection";
import FallbackSection from "./components/FallbackSection";
import PublicFooter from "./components/PublicFooter";
import PublicHeader from "./components/PublicHeader";
import RateSection from "./components/RateSection";
import StatementSection, { ClosingSection } from "./components/StatementSection";

export const metadata = {
  title: "Router2k: prepaid access to AI models",
  description:
    "Load a balance, use one API key, and call any published model through an OpenAI-compatible API at its published rate.",
};

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main>
        <RateSection />
        <ConnectSection />
        <FallbackSection />
        <StatementSection />
        <ClosingSection />
      </main>
      <PublicFooter />
    </div>
  );
}
