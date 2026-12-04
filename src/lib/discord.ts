import { prisma } from "@/lib/prisma";

/**
 * Получить Discord Webhook URL: из БД (Setting) или .env
 */
export async function getWebhookUrl(): Promise<string | null> {
  // Try from DB
  try {
    const setting = await prisma.setting.findUnique({
      where: { key: "DISCORD_WEBHOOK_URL" },
    });
    if (setting?.value) return setting.value;
  } catch {
    // DB not available
  }
  return process.env.DISCORD_WEBHOOK_URL || null;
}

export interface WebhookStatus {
  /** A webhook URL is stored (DB or .env). */
  configured: boolean;
  /** Discord accepted the webhook URL when we actually called it. */
  valid: boolean;
  /** The webhook's display name in Discord, when available. */
  name: string | null;
}

/**
 * Ask Discord whether a webhook URL is real and still active.
 * This is a live check — a stored URL alone is not treated as "configured".
 */
export async function testWebhook(webhookUrl: string): Promise<{ valid: boolean; name: string | null }> {
  try {
    const res = await fetch(webhookUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { valid: false, name: null };
    const data = await res.json().catch(() => null);
    return {
      valid: true,
      name: typeof data?.name === "string" ? data.name : null,
    };
  } catch {
    return { valid: false, name: null };
  }
}

/**
 * Load the configured webhook and test it against Discord.
 */
export async function getWebhookStatus(): Promise<WebhookStatus> {
  const webhookUrl = await getWebhookUrl();
  if (!webhookUrl) return { configured: false, valid: false, name: null };
  const check = await testWebhook(webhookUrl);
  return { configured: true, ...check };
}

export async function sendNewsToDiscord(title: string, content: string, url: string): Promise<boolean> {
  const webhookUrl = await getWebhookUrl();
  if (!webhookUrl) return false;

  try {
    const embed = {
      embeds: [
        {
          title: title,
          description: content.length > 400 ? content.slice(0, 400) + "..." : content,
          url: url,
          color: 0x00d4ff,
          timestamp: new Date().toISOString(),
          footer: {
            text: "Software Development",
            icon_url: "https://github.com/0softwaredevelopment0.png",
          },
        },
      ],
    };

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(embed),
    });

    return res.ok;
  } catch (err) {
    console.error("Discord webhook error:", err);
    return false;
  }
}

export async function sendDiscordMessage(content: string): Promise<boolean> {
  const webhookUrl = await getWebhookUrl();
  if (!webhookUrl) return false;

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    });

    return res.ok;
  } catch (err) {
    console.error("Discord webhook message error:", err);
    return false;
  }
}
