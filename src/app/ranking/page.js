import PublicPage from "@/app/landing/components/PublicPage";
import RankingBoard from "./RankingBoard";

export { publicViewport as viewport } from "@/app/landing/viewport";

export const metadata = {
  title: "Model ranking | Router2k",
  description: "The models people call most through this gateway, by requests or tokens, from the last hour to all time.",
};

export default function PublicRankingPage() {
  return (
    <PublicPage
      title="Most called models"
      description="Ranked by traffic through this gateway. Totals only: no prompts, accounts or keys are shown."
    >
      <RankingBoard />
    </PublicPage>
  );
}
