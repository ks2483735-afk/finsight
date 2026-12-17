import type { AIProviderAdapter, ResearchEvidence } from "@/lib/ai/types";
import { fetchWithTimeout } from "@/lib/providers/fetch-with-timeout";
import { resolveApiKey, analysisMessages, parseAnalysis, responseError } from "@/providers/ai/shared";

const DEFAULT_MODEL = "gemini-2.5-flash";

async function generate(input: {
  prompt: string;
  evidence: ResearchEvidence[];
  maxOutputTokens: number;
}) {
  const apiKey = resolveApiKey("gemini");
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const messages = analysisMessages(input);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: messages.system }] },
      contents: [{ role: "user", parts: [{ text: messages.user }] }],
      generationConfig: {
        responseMimeType: "application/json",
        maxOutputTokens: input.maxOutputTokens,
        temperature: 0.2,
      },
    }),
    cache: "no-store",
  }, 20_000);
  if (!response.ok) throw await responseError(response, apiKey);
  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  if (!raw.trim()) throw new Error("Google Gemini returned no answer.");
  return parseAnalysis(raw, input.evidence);
}

export const geminiProvider: AIProviderAdapter = {
  id: "gemini",
  label: "Google Gemini",
  analyze(input) {
    return generate({ ...input, maxOutputTokens: input.maxOutputTokens ?? 800 });
  },
  async testConnection() {
    await generate({ prompt: "Reply with a short connection check.", evidence: [], maxOutputTokens: 32 });
  },
};
