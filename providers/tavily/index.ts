import type { ProviderDescriptor } from "@/lib/providers/types";

export const tavilyDescriptor: ProviderDescriptor = {
  id: "tavily-search",
  name: "Tavily Search",
  kind: "search",
  envVar: "TAVILY_API_KEY",
  docsUrl: "https://docs.tavily.com/documentation/api-reference/endpoint/search",
  keyUrl: "https://app.tavily.com/home",
  adapterImplemented: true,
  plannedIn: "v0.5",
  description: "Explicit web search for the Search page, alongside local company and news results.",
};
