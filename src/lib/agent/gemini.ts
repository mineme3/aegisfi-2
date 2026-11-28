import { createGoogleGenerativeAI } from "@ai-sdk/google";

export const DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";
export const FALLBACK_GEMINI_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash",
] as const;

export const GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
  "gemini-2.5-flash-preview-tts",
] as const;

export const GEMINI_STT_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-transcribe",
] as const;

const DEPRECATED_MODELS = new Set(["gemini-2.5-flash"]);

export function getGeminiApiKey(): string | undefined {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    undefined
  );
}

export function getGeminiTextModels(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const candidates: string[] = [];
  if (configured && !DEPRECATED_MODELS.has(configured)) {
    candidates.push(configured);
  }
  for (const m of FALLBACK_GEMINI_MODELS) {
    if (!candidates.includes(m)) {
      candidates.push(m);
    }
  }
  return candidates;
}

export async function runWithGeminiFallback<T>(
  runner: (
    google: ReturnType<typeof createGoogleGenerativeAI>,
    modelId: string,
  ) => Promise<T>,
): Promise<{ result: T; modelId: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const models = getGeminiTextModels();
  let lastError: unknown = new Error("No Gemini models available");

  for (const modelId of models) {
    try {
      const result = await runner(google, modelId);
      return { result, modelId };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}
