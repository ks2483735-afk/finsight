import { createOpenAICompatibleAdapter } from "@/providers/ai/shared";

export const bazaarlinkProvider = createOpenAICompatibleAdapter({
  id: "bazaarlink",
  label: "BazaarLink",
  baseUrl: process.env.BAZAARLINK_BASE_URL?.trim() || "https://api.bazaarlink.ai/v1",
  model: process.env.BAZAARLINK_MODEL?.trim() || "google/gemini-2.5-flash",
});
