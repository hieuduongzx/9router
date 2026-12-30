import BasicChatPageClient from "../basic-chat/BasicChatPageClient";

/** Chat and image generation use the signed-in account's own key. */
export default function PlaygroundPage() {
  return <BasicChatPageClient />;
}
