import { generateText, Output } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getGeminiApiKey, runWithGeminiFallback } from "@/lib/agent/gemini";
import { sanitizeUntrustedText } from "@/lib/agent/sanitizer";
import { TRAP_DEMO_MINT, WSOL_MINT } from "@/lib/demo-presets";

const IntentRequestSchema = z.object({
  transcript: z.string().trim().min(1).max(400),
});

const ParsedIntentSchema = z.object({
  action: z.enum(["audit", "payout", "vault_status", "demo_trap", "demo_safe"]),
  mintAddress: z.string().max(64).nullable().optional(),
  projectUrl: z.string().max(256).nullable().optional(),
  destinationAddress: z.string().max(64).nullable().optional(),
  amountSol: z.number().nonnegative().max(1000).nullable().optional(),
  summary: z.string().max(160),
});

function deterministicIntentFallback(transcript: string) {
  const clean = sanitizeUntrustedText(transcript, 400);
  const lower = clean.toLowerCase();

  const solanaAddrMatch = clean.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/);
  const urlMatch = clean.match(/https?:\/\/[^\s]+/i);
  const amountMatch = lower.match(/(\d+(?:\.\d+)?)\s*sol\b/);

  if (lower.includes("trap") || lower.includes("rug")) {
    return {
      action: "demo_trap" as const,
      mintAddress: TRAP_DEMO_MINT,
      projectUrl: null,
      destinationAddress: null,
      amountSol: amountMatch ? Number.parseFloat(amountMatch[1]) : null,
      summary: "Running Trap Token (Rug Shield) audit demo.",
    };
  }
  if (lower.includes("wsol") || lower.includes("safe") || lower.includes("wrapped sol")) {
    return {
      action: "demo_safe" as const,
      mintAddress: WSOL_MINT,
      projectUrl: "https://solana.com",
      destinationAddress: null,
      amountSol: amountMatch ? Number.parseFloat(amountMatch[1]) : null,
      summary: "Running Verified Safe (WSOL) audit.",
    };
  }
  if (lower.includes("vault") && (lower.includes("status") || lower.includes("balance"))) {
    return {
      action: "vault_status" as const,
      mintAddress: null,
      projectUrl: null,
      destinationAddress: null,
      amountSol: null,
      summary: "Refreshing GuardVault on-chain balance and spend policy.",
    };
  }
  if (lower.includes("swap") || lower.includes("send") || lower.includes("payout") || lower.includes("pay")) {
    return {
      action: "payout" as const,
      mintAddress: solanaAddrMatch ? solanaAddrMatch[0] : null,
      projectUrl: urlMatch ? urlMatch[0] : null,
      destinationAddress: null,
      amountSol: amountMatch ? Number.parseFloat(amountMatch[1]) : 0.1,
      summary: "Checking token safety before preparing GuardVault payout.",
    };
  }

  return {
    action: "audit" as const,
    mintAddress: solanaAddrMatch ? solanaAddrMatch[0] : null,
    projectUrl: urlMatch ? urlMatch[0] : null,
    destinationAddress: null,
    amountSol: amountMatch ? Number.parseFloat(amountMatch[1]) : null,
    summary: "Auditing target token or project URL.",
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = IntentRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid voice intent request", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const cleanTranscript = sanitizeUntrustedText(parsed.data.transcript, 400);
    if (!getGeminiApiKey()) {
      return NextResponse.json(deterministicIntentFallback(cleanTranscript));
    }

    try {
      const { result } = await runWithGeminiFallback((google, modelId) =>
        generateText({
          model: google(modelId),
          output: Output.object({ schema: ParsedIntentSchema }),
          prompt: [
            "Parse the user's Solana DeFi voice command into a structured action.",
            "Actions: demo_trap (user mentions trap/rug demo), demo_safe (user mentions safe/wsol demo), payout (user wants to send/swap/payout SOL), vault_status (user checks vault), audit (default token/site audit).",
            `User transcript: "${cleanTranscript}"`,
          ].join("\n"),
        }),
      );

      if (result.output) {
        return NextResponse.json(result.output);
      }
    } catch {
      // Fallback cleanly to deterministic parser
    }

    return NextResponse.json(deterministicIntentFallback(cleanTranscript));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to parse voice intent";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
