import { prisma } from "@/lib/db/client";

/**
 * Whether this person has written to the account by DM in the last two days,
 * as seen in the webhooks already received. Echoes of what the account sends
 * do not count, except the greeting itself: the bot also sends it, through
 * Zernio, when this app is throttled, and nobody should get it twice. Messages arrive as "standby" once another app has the chat.
 * `exceptMessageId` is the message being answered, which proves nothing by itself.
 */
export async function isAlreadyTalking(personId: string, exceptMessageId = ""): Promise<boolean> {
  try {
    const rows = await prisma.$queryRaw<{ found: number }[]>`
      SELECT 1 AS found
      FROM "WebhookEvent" w,
           jsonb_array_elements(w.payload::jsonb->'entry') entry,
           jsonb_array_elements(
             coalesce(entry->'messaging', '[]') || coalesce(entry->'standby', '[]')
           ) event
      WHERE w."createdAt" > now() - interval '2 days'
        AND event->'message' IS NOT NULL
        AND coalesce(event->'message'->>'mid', '') <> ${exceptMessageId || "-"}
        AND (
          (event->'sender'->>'id' = ${personId}
            AND event->'message'->>'is_echo' IS DISTINCT FROM 'true')
          OR (event->'recipient'->>'id' = ${personId}
            AND event->'message'->>'is_echo' = 'true'
            AND event->'message'->>'text' ~* 'vi tu comentario')
        )
      LIMIT 1
    `;
    return rows.length > 0;
  } catch {
    // Not knowing must not cost anyone their greeting.
    return false;
  }
}
