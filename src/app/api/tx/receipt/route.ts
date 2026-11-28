import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { saveTxReceipt } from "@/lib/supabase/store";

const ReceiptSchema = z.object({
  scanId: z.string().uuid().optional(),
  walletAddress: z.string().trim().min(32).max(64),
  cluster: z.enum(["devnet", "mainnet-beta"]).default("devnet"),
  actionType: z.enum([
    "vault_init",
    "vault_deposit",
    "vault_withdraw",
    "guarded_payout",
    "override_payout",
  ]),
  mintAddress: z.string().trim().max(64).optional(),
  destinationAddress: z.string().trim().max(64).optional(),
  amountLamports: z.string().regex(/^\d+$/),
  txSignature: z.string().trim().min(32).max(128),
  overrideUsed: z.boolean().default(false),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ReceiptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid receipt payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const record = {
      id: crypto.randomUUID(),
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    await saveTxReceipt(record);

    return NextResponse.json({ ok: true, receipt: record });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save tx receipt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
