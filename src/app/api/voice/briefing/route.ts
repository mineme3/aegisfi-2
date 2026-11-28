import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { GEMINI_TTS_MODELS, getGeminiApiKey } from "@/lib/agent/gemini";

const BriefingRequestSchema = z.object({
  text: z.string().trim().min(1).max(600),
  voiceId: z.string().trim().min(1).max(64).optional(),
});

const DEFAULT_ELEVENLABS_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";
const DEFAULT_GEMINI_VOICE_NAME = "Kore";

function wrapPcm16AsWav(pcmBytes: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBytes.length, 40);

  return Buffer.concat([header, pcmBytes]);
}

async function synthesizeWithGeminiTts(text: string): Promise<{
  audio: Uint8Array;
  contentType: string;
  modelId: string;
}> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  let lastError: unknown = new Error("Gemini TTS synthesis failed");

  for (const modelId of GEMINI_TTS_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: DEFAULT_GEMINI_VOICE_NAME },
                },
              },
            },
          }),
          signal: AbortSignal.timeout(20_000),
        },
      );

      if (!res.ok) {
        lastError = new Error(`Gemini TTS (${modelId}) HTTP ${res.status}`);
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }>;
      };

      const inline = payload.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data,
      )?.inlineData;

      if (!inline?.data) {
        lastError = new Error(`Gemini TTS (${modelId}) returned no audio`);
        continue;
      }

      const raw = Buffer.from(inline.data, "base64");
      const mime = (inline.mimeType ?? "audio/wav").toLowerCase();

      if (mime.includes("l16") || mime.includes("pcm")) {
        const rateMatch = mime.match(/rate=(\d+)/);
        const rate = rateMatch ? Number.parseInt(rateMatch[1], 10) : 24000;
        return {
          audio: new Uint8Array(wrapPcm16AsWav(raw, rate)),
          contentType: "audio/wav",
          modelId,
        };
      }

      return {
        audio: new Uint8Array(raw),
        contentType: mime.split(";")[0] || "audio/wav",
        modelId,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = BriefingRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid briefing payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const errors: string[] = [];
    const elevenLabsKey = process.env.ELEVENLABS_API_KEY?.trim();

    if (elevenLabsKey) {
      try {
        const voiceId =
          parsed.data.voiceId ||
          process.env.ELEVENLABS_VOICE_ID?.trim() ||
          DEFAULT_ELEVENLABS_VOICE_ID;

        const client = new ElevenLabsClient({ apiKey: elevenLabsKey });
        const audioStream = await client.textToSpeech.convert(voiceId, {
          text: parsed.data.text,
          modelId: "eleven_flash_v2_5",
          outputFormat: "mp3_44100_128",
        });

        return new Response(audioStream, {
          status: 200,
          headers: {
            "Content-Type": "audio/mpeg",
            "Cache-Control": "no-store",
            "X-TTS-Provider": "elevenlabs",
          },
        });
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : "ElevenLabs synthesis failed",
        );
      }
    }

    try {
      const tts = await synthesizeWithGeminiTts(parsed.data.text);
      return new Response(Buffer.from(tts.audio), {
        status: 200,
        headers: {
          "Content-Type": tts.contentType,
          "Cache-Control": "no-store",
          "X-TTS-Provider": `gemini:${tts.modelId}`,
        },
      });
    } catch (err) {
      errors.push(
        err instanceof Error ? err.message : "Gemini TTS synthesis failed",
      );
    }

    return NextResponse.json(
      {
        fallbackToBrowserSpeech: true,
        reason: errors.join(" | ") || "No TTS provider available",
      },
      { status: 503 },
    );
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "TTS synthesis failed";
    return NextResponse.json(
      { fallbackToBrowserSpeech: true, reason },
      { status: 503 },
    );
  }
}
