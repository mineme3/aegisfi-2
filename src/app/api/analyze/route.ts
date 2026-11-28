import { NextResponse } from "next/server";
import { z } from "zod";
import { runAegisAudit } from "@/lib/agent/aegis-agent";
import { saveAuditScan } from "@/lib/supabase/store";

const AnalyzeRequestSchema = z
  .object({
    mintAddress: z.string().trim().max(64).optional().nullable(),
    projectUrl: z.string().trim().max(512).optional().nullable(),
    presetId: z
      .enum(["trap-rug-token", "verified-safe-token"])
      .optional()
      .nullable(),
    cluster: z.enum(["devnet", "mainnet-beta"]).optional(),
    publishAttestation: z.boolean().optional(),
  })
  .refine(
    (data) => Boolean(data.presetId || data.mintAddress || data.projectUrl),
    {
      message: "Provide a mintAddress, projectUrl, or demo presetId.",
    },
  );

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = AnalyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid audit request", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const result = await runAegisAudit(parsed.data);
    await saveAuditScan(result);

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to run audit";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
