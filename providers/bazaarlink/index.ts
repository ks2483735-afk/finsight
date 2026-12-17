import type { ProviderDescriptor } from "@/lib/providers/types";

/** BazaarLink — OpenAI-compatible chat-completions adapter. */
export const bazaarlinkDescriptor: ProviderDescriptor = {
  id: "bazaarlink",
  name: "BazaarLink",
  kind: "ai",
  envVar: "BAZAARLINK_API_KEY",
  docsUrl: "https://bazaarlink.ai/en/docs",
  keyUrl: "https://bazaarlink.ai/free",
  adapterImplemented: true,
  plannedIn: "v0.5",
  description:
    "Grounded financial research through BazaarLink's OpenAI-compatible API.",
};
