export const runtime = "nodejs";

const DISCORD_API = "https://discord.com/api/v10";

const {
  DISCORD_TOKEN,
  GUILD_ID,
  MEMBERS_CHANNEL_ID,
  ONLINE_CHANNEL_ID,
  CRON_SECRET,
} = process.env;

async function discordRequest(path: string, options: RequestInit = {}) {
  const response = await fetch(`${DISCORD_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bot ${DISCORD_TOKEN}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Discord API error ${response.status}: ${text}`);
  }

  if (response.status === 204) return null;

  return response.json();
}

async function renameChannel(channelId: string, name: string) {
  return discordRequest(`/channels/${channelId}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");

  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (!DISCORD_TOKEN || !GUILD_ID || !MEMBERS_CHANNEL_ID || !ONLINE_CHANNEL_ID) {
    return Response.json(
      { error: "Missing environment variables" },
      { status: 500 }
    );
  }

  const guild = await discordRequest(`/guilds/${GUILD_ID}?with_counts=true`);

  const totalMembers = guild.approximate_member_count ?? 0;
  const onlineMembers = guild.approximate_presence_count ?? 0;

  await renameChannel(MEMBERS_CHANNEL_ID, `👥 Membri: ${totalMembers}`);
  await renameChannel(ONLINE_CHANNEL_ID, `🟢 Online: ${onlineMembers}`);

  return Response.json({
    ok: true,
    totalMembers,
    onlineMembers,
    updatedAt: new Date().toISOString(),
  });
}