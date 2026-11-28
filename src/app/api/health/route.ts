import { NextResponse } from "next/server";
import { getAegisProgramId } from "@/lib/solana/aegis-program";
import { getCluster, getRpcUrl } from "@/lib/solana/rpc";
import { isSupabaseConfigured } from "@/lib/supabase/store";

export async function GET() {
  const cluster = getCluster();
  const rpcUrl = getRpcUrl(cluster);

  return NextResponse.json({
    ok: true,
    cluster,
    rpcUrl,
    programId: getAegisProgramId(),
    services: {
      rpc: Boolean(rpcUrl),
      gemini: Boolean(
        process.env.GEMINI_API_KEY?.trim() ||
          process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim(),
      ),
      firecrawl: Boolean(process.env.FIRECRAWL_API_KEY?.trim()),
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
      supabase: isSupabaseConfigured(),
      attester: Boolean(process.env.AEGIS_ATTESTER_SECRET_KEY?.trim()),
    },
  });
}
