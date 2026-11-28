import { NextResponse } from "next/server";
import { getRecentScans } from "@/lib/supabase/store";

export async function GET() {
  try {
    const scans = await getRecentScans(15);
    return NextResponse.json({ scans });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load threat feed";
    return NextResponse.json({ error: message, scans: [] }, { status: 500 });
  }
}
