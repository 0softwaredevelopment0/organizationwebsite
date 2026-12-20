import { prisma } from "@/lib/prisma";
import { DEFAULT_LICENSE_LABEL, DEFAULT_LICENSE_URL, isSafeLicenseUrl } from "@/lib/license";

/**
 * Получить настройку: сначала из БД, если нет — из .env
 */
export async function getSetting(key: string): Promise<string | null> {
  try {
    const setting = await prisma.setting.findUnique({ where: { key } });
    if (setting?.value) return setting.value;
  } catch {
    // DB not available, fall back to env
  }
  return process.env[key] || null;
}

/**
 * Получить Discord Webhook URL: из БД или .env
 */
export async function getDiscordWebhookUrl(): Promise<string | null> {
  return getSetting("DISCORD_WEBHOOK_URL");
}

/**
 * Footer license link config: DB setting, falling back to the defaults.
 */
export async function getLicenseConfig(): Promise<{ label: string; url: string }> {
  const [label, url] = await Promise.all([
    getSetting("LICENSE_LABEL"),
    getSetting("LICENSE_URL"),
  ]);
  return {
    label: label?.trim() || DEFAULT_LICENSE_LABEL,
    url: isSafeLicenseUrl(url) ? url.trim() : DEFAULT_LICENSE_URL,
  };
}

/**
 * Save setting to DB
 */
export async function setSetting(key: string, value: string): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}
