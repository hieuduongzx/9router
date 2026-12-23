import ConnectSection from "./components/ConnectSection";
import FallbackSection from "./components/FallbackSection";
import PrepaidDemo from "./components/PrepaidDemo";
import PublicFooter from "./components/PublicFooter";
import PublicHeader from "./components/PublicHeader";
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
        <PrepaidDemo />
        <ConnectSection />
        <FallbackSection />
        <StatementSection />
        <ClosingSection />
      </main>
      <PublicFooter />
    </div>
  );
}
