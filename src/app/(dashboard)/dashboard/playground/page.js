import BasicChatPageClient from "../basic-chat/BasicChatPageClient";

/** The admin chat for every account: published models only, billed to the caller's own key. */
export default function PlaygroundPage() {
  return <BasicChatPageClient />;
}
