import type { ProviderDescriptor } from "@/lib/providers/types";

/** Google Gemini — direct Gemini API adapter. */
export const geminiDescriptor: ProviderDescriptor = {
  id: "gemini",
  name: "Google Gemini",
  kind: "ai",
  envVar: "GEMINI_API_KEY",
  docsUrl: "https://ai.google.dev/gemini-api/docs",
  keyUrl: "https://aistudio.google.com/apikey",
  adapterImplemented: true,
  plannedIn: "v0.5",
  description: "Grounded financial research through Google's Gemini API.",
};
