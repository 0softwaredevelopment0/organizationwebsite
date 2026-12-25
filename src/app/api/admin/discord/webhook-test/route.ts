import { NextRequest, NextResponse } from "next/server";
import { requirePermissionApi } from "@/lib/auth-utils";
import { testWebhook } from "@/lib/discord";

// POST /api/admin/discord/webhook-test — verify a webhook URL with Discord
export async function POST(req: NextRequest) {
  const { error } = await requirePermissionApi("discord.manage");
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const url = typeof body.url === "string" ? body.url.trim() : "";

  if (!url) {
    return NextResponse.json({ error: "Webhook URL is required" }, { status: 400 });
  }
  if (!/^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\//.test(url)) {
    return NextResponse.json(
      { valid: false, error: "Not a Discord webhook URL" },
      { status: 400 }
    );
  }

  const check = await testWebhook(url);
  return NextResponse.json(
    check.valid
      ? { valid: true, name: check.name }
      : { valid: false, error: "Discord rejected the webhook URL" },
    { status: check.valid ? 200 : 502 }
  );
}
