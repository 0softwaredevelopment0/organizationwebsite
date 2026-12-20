// Default wiki content used to seed the database on first run. After seeding,
// articles and sections are managed from the admin panel (stored in Postgres).
// Also used as a read-only fallback if the database is unreachable.

import type { WikiArticle, WikiSection } from "./wiki-types";

export type { WikiArticle, WikiSection } from "./wiki-types";

export const WIKI_SECTIONS: WikiSection[] = [
  {
    name: "UltimateImprovements",
    icon: "fa-solid fa-plug",
    description: "The UltimateImprovements Minecraft plugin suite: features, commands and systems.",
  },
];

export const WIKI_ARTICLES: WikiArticle[] = [
  {
    slug: "reports-reputation-statuses",
    section: "UltimateImprovements",
    title: "Reports, Reputation & Account Standing",
    icon: "fa-solid fa-star-half-stroke",
    updated: "2026-09-24",
    content: `UltimateImprovements ships a connected moderation stack: players file reports, the staff team resolves them with verdicts, and every outcome feeds two independent reputation scales — a numeric score and a Discord-style Account Standing.

## Report system

Any player can report another player with \`/ui report\`. Reports live in the database, expire automatically, and land in the moderation queue for the staff team.

- \`/ui report <player> <reason>\` — file a report (one active report at a time)
- \`/ui repstatus\` — check the status of your own report
- \`/ui reports list|add|remove\` — staff: manage the moderation queue
- \`/ui modreport <name>\` — staff: open a moderation session for a report

A moderator handles a report in a chat-guided session: first a written conclusion, then one of three verdicts — Accepted (confirmed), Declined (rejected) or Closed.

## Numeric reputation

The first scale is an integer score issued by staff. Players cannot give reputation to each other — only the team can, and every change is logged and broadcast to other staff for transparency.

- \`/ui rep [player]\` — view reputation and standing (everyone)
- \`/ui rep give <player> <+/-N> [reason]\` — change the score (staff), limited to ±100 per change
- \`/ui rep set <player> <N>\` — set an absolute value (admin)
- \`/ui rep top\` — leaderboard
- \`/ui rep history [player]\` — last changes with actor, source and reason

> Every give/set is recorded in the reputation log (who, whom, how much, why) and announced to staff with the ui.rep.notify permission.

## Automatic adjustments

Moderation outcomes move the score automatically. Amounts are config-toggled (0 disables a source):

- Confirmed report verdict — −5 to the reported player
- Warn — −1
- Mute — −3
- Ban — −10

## Account Standing (second scale)

The second scale mirrors Discord's account standings. It is issued separately by moderators and does not depend on the numeric score — a player can be Suspended with a positive score or All good with zero reputation.

- ✔ All good — no issues, full trust
- ⚠ Limited — minor issues
- ⚠ Very limited — serious violations
- ⛔ At risk — one step from suspension
- ☠ Suspended — restricted account

\`\`\`
/ui rep status <player> <allgood|limited|verylimited|atrisk|suspended|none>
\`\`\`

## Permissions

- \`ui.command.rep\` — view reputation
- \`ui.command.rep.give\` — change the numeric score
- \`ui.command.rep.set\` — absolute set
- \`ui.command.rep.status\` — issue Account Standing
- \`ui.command.rep.history.other\` — view other players' history
- \`ui.rep.notify\` — receive staff change notifications`,
  },
];
