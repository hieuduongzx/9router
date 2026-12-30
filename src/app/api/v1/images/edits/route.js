import { handleImageGeneration } from "@/sse/handlers/imageGeneration.js";

export { OPTIONS } from "../generations/route.js";

export async function POST(request) {
  return handleImageGeneration(request, { edit: true });
}
