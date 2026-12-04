import { getWebhookUrl } from "@/lib/discord";

export interface DiscordWebhookPayload {
  content: string;
  username?: string;
  avatar_url?: string;
}

export const GLOBAL_SEND_INTERVAL_MS = 1000;
export const USER_COOLDOWN_MS = 1000;

/** Messages waiting to be delivered to Discord (global, oldest first). */
const queue: DiscordWebhookPayload[] = [];
/** userId -> last accepted send timestamp, used for the fixed 1s user cooldown. */
const lastUserSend = new Map<string, number>();
let draining = false;
let lastSentAt = 0;

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function getQueueDepth(): number {
  return queue.length;
}

export function getCooldownRemainingMs(userId: string): number {
  const last = lastUserSend.get(userId);
  if (!last) return 0;
  return Math.max(0, last + USER_COOLDOWN_MS - Date.now());
}

export function markUserSend(userId: string) {
  lastUserSend.set(userId, Date.now());
  // Keep the map from growing forever on a long-running process.
  if (lastUserSend.size > 5000) {
    const cutoff = Date.now() - USER_COOLDOWN_MS;
    for (const [id, time] of lastUserSend) {
      if (time < cutoff) lastUserSend.delete(id);
    }
  }
}

/**
 * Add a message to the outgoing Discord queue and start the drain loop.
 * Returns the number of messages currently waiting (including this one).
 */
export function enqueueDiscordMessage(payload: DiscordWebhookPayload): number {
  queue.push(payload);
  void drainQueue();
  return queue.length;
}

async function drainQueue() {
  if (draining) return;
  draining = true;
  try {
    while (queue.length > 0) {
      const waitMs = Math.max(0, lastSentAt + GLOBAL_SEND_INTERVAL_MS - Date.now());
      if (waitMs > 0) await sleep(waitMs);

      const payload = queue.shift();
      if (!payload) break;

      const webhookUrl = await getWebhookUrl();
      if (webhookUrl) {
        try {
          await fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(10000),
          });
        } catch (err) {
          console.error("Discord queue delivery failed:", err);
        }
      }
      lastSentAt = Date.now();
    }
  } finally {
    draining = false;
  }
}
