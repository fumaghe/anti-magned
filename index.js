require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  ChannelType,
  PermissionFlagsBits,
} = require("discord.js");

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;
const ROLE_ID = process.env.ROLE_ID;

const CATEGORY_NAME = process.env.CATEGORY_NAME || "📊 SERVER STATS";
const INCLUDE_BOTS = process.env.INCLUDE_BOTS === "true";

const UPDATE_EVERY_MINUTES = Math.max(
  Number(process.env.UPDATE_EVERY_MINUTES || 10),
  5
);

if (!TOKEN || !GUILD_ID || !ROLE_ID) {
  console.error("Errore: controlla DISCORD_TOKEN, GUILD_ID e ROLE_ID nel file .env");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences,
  ],
});

function isOnlineStatus(presence) {
  return presence && ["online", "idle", "dnd"].includes(presence.status);
}

async function ensureCategory(guild) {
  const existingCategory = guild.channels.cache.find(
    (channel) =>
      channel.type === ChannelType.GuildCategory &&
      channel.name === CATEGORY_NAME
  );

  if (existingCategory) return existingCategory;

  return guild.channels.create({
    name: CATEGORY_NAME,
    type: ChannelType.GuildCategory,
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        allow: [PermissionFlagsBits.ViewChannel],
      },
    ],
  });
}

async function ensureVoiceChannel(guild, category, prefix, defaultName) {
  const existingChannel = guild.channels.cache.find(
    (channel) =>
      channel.type === ChannelType.GuildVoice &&
      channel.parentId === category.id &&
      channel.name.startsWith(prefix)
  );

  if (existingChannel) return existingChannel;

  return guild.channels.create({
    name: defaultName,
    type: ChannelType.GuildVoice,
    parent: category.id,
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        allow: [PermissionFlagsBits.ViewChannel],
        deny: [PermissionFlagsBits.Connect],
      },
    ],
  });
}

async function renameChannel(channel, newName) {
  if (channel.name === newName) return;

  await channel.setName(newName, "Aggiornamento statistiche server");
}

async function updateStats() {
  try {
    const guild = await client.guilds.fetch(GUILD_ID);

    await guild.channels.fetch();
    await guild.roles.fetch();
    await guild.members.fetch();

    const targetRole = guild.roles.cache.get(ROLE_ID);

    if (!targetRole) {
      console.error("Errore: il ROLE_ID inserito nel file .env non esiste nel server.");
      return;
    }

    const category = await ensureCategory(guild);

    const totalMembersPrefix = "〔👥〕 Membri:";
    const onlineMembersPrefix = "〔🟢〕 Online:";
    const roleOnlinePrefix = ` ${targetRole.name} online:`;

    const totalMembersChannel = await ensureVoiceChannel(
      guild,
      category,
      totalMembersPrefix,
      `${totalMembersPrefix} 0`
    );

    const onlineMembersChannel = await ensureVoiceChannel(
      guild,
      category,
      onlineMembersPrefix,
      `${onlineMembersPrefix} 0`
    );

    const roleOnlineChannel = await ensureVoiceChannel(
      guild,
      category,
      roleOnlinePrefix,
      `${roleOnlinePrefix} 0`
    );

    const members = guild.members.cache.filter((member) => {
      if (INCLUDE_BOTS) return true;
      return !member.user.bot;
    });

    const onlineUserIds = new Set(
      guild.presences.cache
        .filter((presence) => isOnlineStatus(presence))
        .map((presence) => presence.userId)
    );

    const totalMembers = members.size;

    const onlineMembers = members.filter((member) =>
      onlineUserIds.has(member.id)
    ).size;

    const roleOnlineMembers = members.filter(
      (member) =>
        member.roles.cache.has(ROLE_ID) && onlineUserIds.has(member.id)
    ).size;

    await renameChannel(
      totalMembersChannel,
      `${totalMembersPrefix} ${totalMembers}`
    );

    await renameChannel(
      onlineMembersChannel,
      `${onlineMembersPrefix} ${onlineMembers}`
    );

    await renameChannel(
      roleOnlineChannel,
      `${roleOnlinePrefix} ${roleOnlineMembers}`
    );

    console.log(
      `Statistiche aggiornate: Membri ${totalMembers} | Online ${onlineMembers} | ${targetRole.name} online ${roleOnlineMembers}`
    );
  } catch (error) {
    console.error("Errore durante l'aggiornamento delle statistiche:", error);
  }
}

client.once("ready", async () => {
  console.log(`Bot online come ${client.user.tag}`);

  await updateStats();

  setInterval(updateStats, UPDATE_EVERY_MINUTES * 60 * 1000);
});

client.login(TOKEN);