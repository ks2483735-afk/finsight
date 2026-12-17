import type { ProviderDescriptor } from "@/lib/providers/types";

/** AIMLAPI — OpenAI-compatible chat-completions adapter. */
export const aimlapiDescriptor: ProviderDescriptor = {
  id: "aimlapi",
  name: "AIMLAPI",
  kind: "ai",
  envVar: "AIMLAPI_API_KEY",
  docsUrl: "https://docs.aimlapi.com",
  keyUrl: "https://aimlapi.com",
  adapterImplemented: true,
  plannedIn: "v0.5",
  description:
    "Grounded financial research through AIMLAPI's chat-completions endpoint.",
};
