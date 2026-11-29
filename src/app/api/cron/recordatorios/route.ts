import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCronEnv, MissingConfigurationError } from "@/config/env";
import { runRemindersJob } from "@/services/reminders-job";

/** Vercel Cron: GET con Authorization: Bearer <CRON_SECRET>. */
export async function GET(req: Request) {
  let secret: string;
  try {
    secret = getCronEnv().CRON_SECRET;
  } catch (e) {
    if (e instanceof MissingConfigurationError) return NextResponse.json({ error: "No configurado" }, { status: 503 });
    throw e;
  }
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const result = await runRemindersJob();
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
