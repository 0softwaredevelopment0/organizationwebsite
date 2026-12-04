import { NextResponse } from "next/server";
import { getWebhookStatus } from "@/lib/discord";

interface ServerInfo {
  name: string;
  icon: string | null;
  memberCount: number;
  onlineCount: number;
  description: string | null;
}

/**
 * Fetch guild info from the Discord API. Returns the data plus whether any
 * source was actually configured, so a failed request is not reported as
 * "not configured".
 */
async function fetchServerInfo(): Promise<{
  configured: boolean;
  data: ServerInfo | null;
}> {
  const guildId = process.env.DISCORD_GUILD_ID;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const inviteCode = process.env.DISCORD_INVITE_CODE;

  // Try via Guild API (if bot token and server ID are available)
  if (guildId && botToken) {
    try {
      const res = await fetch(
        `https://discord.com/api/v10/guilds/${guildId}?with_counts=true`,
        {
          headers: {
            Authorization: `Bot ${botToken}`,
          },
          next: { revalidate: 120 }, // cache for 2 minutes
        }
      );

      if (res.ok) {
        const guild = await res.json();
        return {
          configured: true,
          data: {
            name: guild.name,
            icon: guild.icon
              ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=256`
              : null,
            memberCount: guild.approximate_member_count ?? guild.members?.length ?? 0,
            onlineCount: guild.approximate_presence_count ?? 0,
            description: guild.description || null,
          },
        };
      }
    } catch {
      // Fall through to the invite check.
    }
  }

  // Fallback: try via Invite API
  if (inviteCode) {
    try {
      const res = await fetch(
        `https://discord.com/api/v10/invites/${inviteCode}?with_counts=true`,
        { next: { revalidate: 120 } }
      );

      if (res.ok) {
        const data = await res.json();
        const guild = data.guild;
        return {
          configured: true,
          data: {
            name: guild?.name || "Discord Server",
            icon: guild?.icon
              ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=256`
              : null,
            memberCount: data.approximate_member_count ?? 0,
            onlineCount: data.approximate_presence_count ?? 0,
            description: guild?.description || null,
          },
        };
      }
    } catch {
      // Report as configured-but-unavailable below.
    }
  }

  return { configured: Boolean((guildId && botToken) || inviteCode), data: null };
}

// GET /api/discord/preview — get Discord server info
export async function GET() {
  try {
    // Test the webhook for real (DB or .env) instead of assuming that a stored
    // URL means the integration works.
    const [webhook, server] = await Promise.all([
      getWebhookStatus().catch(() => ({ configured: false, valid: false, name: null })),
      fetchServerInfo(),
    ]);

    const hasData = Boolean(server.data);
    // The server is usable when either the bot/invite lookup works or the
    // webhook responds. A stored-but-broken webhook shows as "Unavailable"
    // rather than "Not configured".
    const configured = server.configured || webhook.configured;
    const online = hasData || webhook.valid;

    return NextResponse.json({
      name: server.data?.name ?? "Software Development",
      icon: server.data?.icon ?? null,
      memberCount: server.data?.memberCount ?? 0,
      onlineCount: server.data?.onlineCount ?? 0,
      description: server.data?.description ?? null,
      configured,
      online,
      webhook,
    });
  } catch (error) {
    console.error("Discord preview error:", error);
    return NextResponse.json(
      {
        name: "Software Development",
        icon: null,
        memberCount: 0,
        onlineCount: 0,
        online: false,
        configured: false,
        description: null,
        webhook: { configured: false, valid: false, name: null },
      },
      { status: 200 }
    );
  }
}
