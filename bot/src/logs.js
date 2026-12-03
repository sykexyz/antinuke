const { ChannelType, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const store = require('./store');
const { RED, EMOJI_SHIELD, EMOJI_BELL, box } = require('./util');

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
    box('Server Protection Initialized', [
      'Rize is active. Protection against spam, raids, nukes, and unwanted bots is engaged.',
      'Messages, member joins, voice channels, threads, and role/channel changes are monitored.',
    ]),
    '',
    box('Recommended Setup', [
      '• Move Rize role above any roles to moderate in Server Settings.',
      '• Use /antinuke stats to inspect protection modules.',
      '• Use /lockdown or /panic in case of emergency raids.',
      '• Use /whitelist role to grant access to server managers.',
      '• Use /help to browse all available commands.',
    ]),
  ].join('\n');

  const e = new EmbedBuilder()
    .setColor(RED)
    .setTitle(`${EMOJI_SHIELD} Rize Bot Active`)
    .setDescription(desc)
    .setFooter({ text: 'RizeSec • Server Protection' })
    .setTimestamp();
  return ch.send({ embeds: [e] });
}

async function log(guild, title, desc, color = RED) {
  const ch = await ensureLogChannel(guild, { welcome: true });
  if (!ch) return;
  const boxedDesc = box(title, typeof desc === 'string' ? desc.split('\n') : desc);
  const e = new EmbedBuilder()
    .setColor(color)
    .setTitle(`${EMOJI_BELL} Security Event`)
    .setDescription(boxedDesc)
    .setTimestamp()
    .setFooter({ text: 'RizeSec • Server Protection' });
  ch.send({ embeds: [e] }).catch(() => {});
}

module.exports = { ensureLogChannel, syncLogAccess, sendWelcome, log };
