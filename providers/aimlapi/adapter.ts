import { createOpenAICompatibleAdapter } from "@/providers/ai/shared";

export const aimlapiProvider = createOpenAICompatibleAdapter({
  id: "aimlapi",
  label: "AIMLAPI",
  baseUrl: process.env.AIMLAPI_BASE_URL?.trim() || "https://api.aimlapi.com/v1",
  model: process.env.AIMLAPI_MODEL?.trim() || "google/gemini-2.5-flash",
});
