const { ChannelType, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const store = require('./store');
const { DARK, EMOJI_SHIELD, EMOJI_BELL, GIF } = require('./util');

const NAME = 'rize-logs';

async function ensureLogChannel(guild, { welcome = true } = {}) {
  const cfg = store.guild(guild.id);
  let ch = cfg.logChannel && guild.channels.cache.get(cfg.logChannel);
  if (!ch) ch = guild.channels.cache.find((c) => c.name === NAME && c.type === ChannelType.GuildText);
  if (ch) {
    cfg.logChannel = ch.id;
    store.save();
    return ch;
  }

  const me = guild.members.me;
  if (!me?.permissions.has(PermissionFlagsBits.ManageChannels)) return null;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks] },
  ];
  if (cfg.wl.role) overwrites.push({ id: cfg.wl.role, allow: [PermissionFlagsBits.ViewChannel] });

  try {
    ch = await guild.channels.create({
      name: NAME,
      type: ChannelType.GuildText,
      permissionOverwrites: overwrites,
      reason: 'rize log channel',
    });
  } catch (e) {
    console.warn(`[logs] couldn't make channel in ${guild.name}:`, e.message);
    return null;
  }
  cfg.logChannel = ch.id;
  store.save();
  if (welcome) await sendWelcome(ch).catch(() => {});
  return ch;
}

// when the whitelist role changes, let it see the logs
async function syncLogAccess(guild) {
  const cfg = store.guild(guild.id);
  const ch = cfg.logChannel && guild.channels.cache.get(cfg.logChannel);
  if (ch && cfg.wl.role) await ch.permissionOverwrites.edit(cfg.wl.role, { ViewChannel: true }).catch(() => {});
}

function sendWelcome(ch) {
  const desc = [
    '• **System Status:** `RizeSec Active & Armed`',
    '• **Monitored Scope:** `Messages, joins, voice, threads, roles, channels`',
    '',
    '> Rize is active. Protection against spam, raids, nukes, and rogue bots is running.',
    '',
    '**Quick Setup Checklist**',
    '• Move the Rize role above any roles to moderate in Server Settings.',
    '• Use `/antinuke stats` to view and configure protection modules.',
    '• Use `/whitelist role` to grant management access to your security staff.',
    '• Use `/lockdown` or `/panic` in emergency raid situations.',
    '• Use `/help` to browse all interactive commands.',
  ].join('\n');

  const e = new EmbedBuilder()
    .setColor(DARK)
    .setTitle(`${EMOJI_SHIELD} Rize Server Protection Active`)
    .setDescription(desc)
    .setThumbnail(GIF)
    .setFooter({ text: 'RizeSec • Server Protection' })
    .setTimestamp();
  return ch.send({ embeds: [e] });
}

async function log(guild, title, desc, color = DARK) {
  const ch = await ensureLogChannel(guild, { welcome: true });
  if (!ch) return;
  const lines = typeof desc === 'string' ? desc.split('\n') : desc;
  const formattedDesc = lines.map((l) => (l.startsWith('•') || l.startsWith('>') ? l : `• ${l}`)).join('\n');
  const e = new EmbedBuilder()
    .setColor(color)
    .setTitle(`${EMOJI_BELL} ${title}`)
    .setDescription(formattedDesc)
    .setThumbnail(GIF)
    .setTimestamp()
    .setFooter({ text: 'RizeSec • Server Protection' });
  ch.send({ embeds: [e] }).catch(() => {});
}

module.exports = { ensureLogChannel, syncLogAccess, sendWelcome, log };
