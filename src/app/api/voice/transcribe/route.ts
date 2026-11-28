import { NextResponse } from "next/server";
import { GEMINI_STT_MODELS, getGeminiApiKey } from "@/lib/agent/gemini";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

function normalizeAudioMimeType(rawType: string): string {
  const base = rawType.split(";")[0]?.trim().toLowerCase();
  if (!base || !base.startsWith("audio/")) {
    return "audio/webm";
  }
  return base;
}

export async function POST(request: Request) {
  try {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured for voice transcription" },
        { status: 503 },
      );
    }

    const formData = await request.formData();
    const audioEntry = formData.get("audio");

    if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
      return NextResponse.json(
        { error: "Provide a non-empty audio recording." },
        { status: 400 },
      );
    }

    if (audioEntry.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio recording exceeds 5 MB limit." },
        { status: 413 },
      );
    }

    const mimeType = normalizeAudioMimeType(audioEntry.type || "audio/webm");
    const base64Audio = Buffer.from(await audioEntry.arrayBuffer()).toString(
      "base64",
    );

    let lastReason = "Transcription failed";

    for (const modelId of GEMINI_STT_MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: "Transcribe the spoken English Solana DeFi voice command verbatim into plain text. Return only the transcript with no quotes or commentary.",
                    },
                    {
                      inlineData: {
                        mimeType,
                        data: base64Audio,
                      },
                    },
                  ],
                },
              ],
            }),
            signal: AbortSignal.timeout(20_000),
          },
        );

        if (!res.ok) {
          lastReason = `Gemini STT HTTP ${res.status}`;
          continue;
        }

        const payload = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };

        const transcript =
          payload.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? "")
            .join(" ")
            .trim() ?? "";

        if (transcript) {
          return NextResponse.json({ transcript, modelId });
        }

        lastReason = "No speech detected in audio recording";
      } catch (err) {
        lastReason =
          err instanceof Error ? err.message : "Gemini STT request failed";
      }
    }

    return NextResponse.json({ error: lastReason }, { status: 422 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Voice transcription failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
