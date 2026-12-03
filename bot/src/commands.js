const {
  SlashCommandBuilder,
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits,
  ComponentType,
} = require('discord.js');
const store = require('./store');
const automod = require('./automod');
const tracker = require('./tracker');
const { xtimeout, clearX, isX } = require('./punish');
const { log, ensureLogChannel, syncLogAccess } = require('./logs');
const {
  EMOJI,
  EMOJI_SHIELD,
  EMOJI_ON,
  EMOJI_OFF,
  EMOJI_RAID,
  EMOJI_BELL,
  EMOJI_STATS,
  EMOJI_GEAR,
  EMOJI_WARN,
  EMOJI_ANNOUNCEMENT,
  DARK,
  RED,
  GIF,
  BANNER,
  INVITE_URL,
  DEV_URL,
  APP_ID,
  flag,
  canConfigure,
  canPunish,
  topPos,
  box,
} = require('./util');

const ANTIS = store.ANTIS;
const antiChoices = ANTIS.map((a) => ({ name: a, value: a }));
const punChoices = ['kick', 'ban', 'xtimeout'].map((p) => ({ name: p, value: p }));

const defs = [
  new SlashCommandBuilder().setName('help').setDescription('View Rize Bot commands and help menu'),
  new SlashCommandBuilder().setName('commands').setDescription('View Rize Bot commands and help menu'),
  new SlashCommandBuilder().setName('prefix').setDescription('Configure custom message-command prefix')
    .addSubcommand((s) => s.setName('set').setDescription('Set new prefix').addStringOption((o) => o.setName('new').setDescription('1-5 characters').setRequired(true).setMaxLength(5))),
  new SlashCommandBuilder().setName('anti').setDescription('Toggle a protection module on or off')
    .addStringOption((o) => o.setName('module').setDescription('Protection module').setRequired(true).addChoices(...antiChoices))
    .addStringOption((o) => o.setName('state').setDescription('Status').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' })),
  new SlashCommandBuilder().setName('punishment').setDescription('Configure punishment action for a module')
    .addStringOption((o) => o.setName('module').setDescription('Protection module').setRequired(true).addChoices(...antiChoices))
    .addStringOption((o) => o.setName('type').setDescription('Action').setRequired(true).addChoices(...punChoices)),
  new SlashCommandBuilder().setName('antinuke').setDescription('Inspect server protection status')
    .addSubcommand((s) => s.setName('stats').setDescription('Display active protection modules')),
  new SlashCommandBuilder().setName('whitelist').setDescription('Manage trusted roles, bots, and users')
    .addSubcommandGroup((g) => g.setName('role').setDescription('Manage whitelist role')
      .addSubcommand((s) => s.setName('add').setDescription('Designate config role').addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)))
      .addSubcommand((s) => s.setName('remove').setDescription('Clear designated config role')))
    .addSubcommandGroup((g) => g.setName('bot').setDescription('Manage trusted bots')
      .addSubcommand((s) => s.setName('add').setDescription('Exempt bot').addUserOption((o) => o.setName('bot').setDescription('Bot').setRequired(true)))
      .addSubcommand((s) => s.setName('remove').setDescription('Revoke bot exemption').addUserOption((o) => o.setName('bot').setDescription('Bot').setRequired(true))))
    .addSubcommandGroup((g) => g.setName('user').setDescription('Manage trusted users')
      .addSubcommand((s) => s.setName('add').setDescription('Exempt user').addUserOption((o) => o.setName('user').setDescription('User').setRequired(true)))
      .addSubcommand((s) => s.setName('remove').setDescription('Revoke user exemption').addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))))
    .addSubcommand((s) => s.setName('list').setDescription('View complete whitelist')),
  ...['kick', 'ban', 'xtimeout'].map((n) =>
    new SlashCommandBuilder().setName(n).setDescription(n === 'xtimeout' ? 'Apply 5-hour timeout, voice kick, and thread block' : `${n.toUpperCase()} a server member`)
      .addUserOption((o) => o.setName('user').setDescription('Target member').setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('Reason'))),
  new SlashCommandBuilder().setName('unpunish').setDescription('Remove an active X-Timeout from a member')
    .addUserOption((o) => o.setName('username').setDescription('Target member').setRequired(true)),
  new SlashCommandBuilder().setName('userinfo').setDescription('View member account details and status')
    .addUserOption((o) => o.setName('user').setDescription('Target member')),
  new SlashCommandBuilder().setName('monitor').setDescription('View member message speed and activity')
    .addUserOption((o) => o.setName('user').setDescription('Target member').setRequired(true)),
  new SlashCommandBuilder().setName('setup').setDescription('Create or verify private #rize-logs'),
  new SlashCommandBuilder().setName('badges').setDescription('View bot status and verification info'),
  new SlashCommandBuilder().setName('automod').setDescription('Configure native Discord AutoMod rules and badge status')
    .addSubcommand((s) => s.setName('setup').setDescription('Deploy native Discord AutoMod rules in this server'))
    .addSubcommand((s) => s.setName('status').setDescription('View active Discord AutoMod rules in this server'))
    .addSubcommand((s) => s.setName('badge').setDescription('Check or sync 100 AutoMod rules across servers for badge')),
  new SlashCommandBuilder().setName('lockdown').setDescription('Lock down server channels to prevent messages during raids')
    .addStringOption((o) => o.setName('scope').setDescription('Lock current channel or all text channels').setRequired(false).addChoices({ name: 'channel', value: 'channel' }, { name: 'all', value: 'all' }))
    .addChannelOption((o) => o.setName('channel').setDescription('Target channel (if scope is channel)').setRequired(false)),
  new SlashCommandBuilder().setName('unlock').setDescription('Unlock server channels and restore messaging')
    .addStringOption((o) => o.setName('scope').setDescription('Unlock current channel or all text channels').setRequired(false).addChoices({ name: 'channel', value: 'channel' }, { name: 'all', value: 'all' }))
    .addChannelOption((o) => o.setName('channel').setDescription('Target channel (if scope is channel)').setRequired(false)),
  new SlashCommandBuilder().setName('panic').setDescription('Emergency mode: lock all channels and auto-kick new joins')
    .addStringOption((o) => o.setName('action').setDescription('Emergency panic state').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }, { name: 'status', value: 'status' })),
  new SlashCommandBuilder().setName('slowmode').setDescription('Set slowmode cooldown for a channel')
    .addIntegerOption((o) => o.setName('seconds').setDescription('Slowmode cooldown in seconds (0 to 21600)').setRequired(true).setMinValue(0).setMaxValue(21600))
    .addChannelOption((o) => o.setName('channel').setDescription('Target channel (default: current channel)').setRequired(false)),
  new SlashCommandBuilder().setName('strip').setDescription('Strip all manageable roles from a member')
    .addUserOption((o) => o.setName('user').setDescription('Target member').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason for stripping roles').setRequired(false)),
  new SlashCommandBuilder().setName('announcement').setDescription('Send a server announcement in a boxed embed')
    .addStringOption((o) => o.setName('message').setDescription('Announcement message text').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('Target channel (default: current channel)').setRequired(false))
    .addStringOption((o) => o.setName('title').setDescription('Optional announcement title').setRequired(false)),
  new SlashCommandBuilder().setName('anc').setDescription('Quick alias for /announcement')
    .addStringOption((o) => o.setName('message').setDescription('Announcement message text').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('Target channel (default: current channel)').setRequired(false))
    .addStringOption((o) => o.setName('title').setDescription('Optional announcement title').setRequired(false)),
  new ContextMenuCommandBuilder().setName('Rize: Security Check').setType(ApplicationCommandType.User).setDMPermission(false),
  new ContextMenuCommandBuilder().setName('Rize: Scan Message').setType(ApplicationCommandType.Message).setDMPermission(false),
].map((c) => c.setDMPermission(false).toJSON());

const embed = (title, desc, opts = {}) => {
  const e = new EmbedBuilder()
    .setColor(opts.color !== undefined ? opts.color : DARK)
    .setFooter({ text: opts.footer || 'RizeSec • Server Protection' })
    .setTimestamp();

  if (title) e.setTitle(title);
  if (desc) e.setDescription(desc);
  if (opts.thumbnail !== false) e.setThumbnail(opts.thumbnail || GIF);
  if (opts.image) e.setImage(opts.image);
  if (opts.author) e.setAuthor(opts.author);
  return e;
};

const no = (ctx, why = 'You need the whitelist role, server owner status, or a role above Rize.') =>
  ctx.reply({
    embeds: [
      embed(
        `${EMOJI_OFF} Access Denied`,
        `> ${why}\n> Make sure your role is placed above Rize in Server Settings.`
      ),
    ],
  });

const HELP_PAGES = [
  {
    category: 'Server Protection',
    buttonLabel: 'Protection',
    title: 'Protection Commands',
    commands: [
      {
        name: '/anti <module> <on|off>',
        desc: 'Turn an anti-abuse module on or off for this server.',
        usage: '/anti spam on',
        emoji: EMOJI_SHIELD,
      },
      {
        name: '/punishment <module> <action>',
        desc: 'Set punishment on violation (kick, ban, or xtimeout).',
        usage: '/punishment spam xtimeout',
        emoji: EMOJI_GEAR,
      },
      {
        name: '/antinuke stats',
        desc: 'View all active protection modules and actions.',
        usage: '/antinuke stats',
        emoji: EMOJI_STATS,
      },
      {
        name: '/prefix set <new>',
        desc: 'Change the custom prefix for message commands.',
        usage: '/prefix set new:!',
        emoji: EMOJI_GEAR,
      },
    ],
  },
  {
    category: 'Lockdown & Emergency',
    buttonLabel: 'Lockdown',
    title: 'Emergency & Lockdown',
    commands: [
      {
        name: '/lockdown [scope] [channel]',
        desc: 'Lock down channels to halt messaging during raids.',
        usage: '/lockdown scope:all',
        emoji: EMOJI_WARN,
      },
      {
        name: '/unlock [scope] [channel]',
        desc: 'Unlock channels and restore normal messaging permissions.',
        usage: '/unlock scope:all',
        emoji: EMOJI_ON,
      },
      {
        name: '/panic <action>',
        desc: 'Emergency mode: lock all channels and auto-kick new joins.',
        usage: '/panic action:on',
        emoji: EMOJI_WARN,
      },
      {
        name: '/slowmode <seconds> [channel]',
        desc: 'Set slowmode cooldown timer for a channel.',
        usage: '/slowmode seconds:5',
        emoji: EMOJI_GEAR,
      },
    ],
  },
  {
    category: 'AutoMod & Defense',
    buttonLabel: 'AutoMod',
    title: 'AutoMod & Defense',
    commands: [
      {
        name: '/strip <user> [reason]',
        desc: 'Strip all manageable roles from a compromised member.',
        usage: '/strip user:@member',
        emoji: EMOJI_WARN,
      },
      {
        name: '/automod setup',
        desc: 'Deploy 9 native Discord AutoMod rules in this server.',
        usage: '/automod setup',
        emoji: EMOJI_SHIELD,
      },
      {
        name: '/automod status',
        desc: 'View active Discord AutoMod rules in this server.',
        usage: '/automod status',
        emoji: EMOJI_SHIELD,
      },
      {
        name: '/automod badge',
        desc: 'Deploy or sync 100 AutoMod rules across servers for badge.',
        usage: '/automod badge',
        emoji: EMOJI_ON,
      },
    ],
  },
  {
    category: 'Announcements & Tools',
    buttonLabel: 'Announce',
    title: 'Announcements & Tools',
    commands: [
      {
        name: '/announcement <msg> [ch] [title]',
        desc: 'Broadcast an official server announcement in a boxed embed.',
        usage: '/announcement message:Hello Everyone!',
        emoji: EMOJI_ANNOUNCEMENT,
      },
      {
        name: '/anc <msg> [ch] [title]',
        desc: 'Quick alias for broadcasting server announcements.',
        usage: '/anc message:Server update',
        emoji: EMOJI_ANNOUNCEMENT,
      },
      {
        name: 'Rize: Security Check',
        desc: 'Right-click member → Apps to view violations and role rank.',
        usage: 'Right-click user → Apps → Rize: Security Check',
        emoji: EMOJI_STATS,
      },
      {
        name: 'Rize: Scan Message',
        desc: 'Right-click message → Apps to scan for spam and links.',
        usage: 'Right-click message → Apps → Rize: Scan Message',
        emoji: EMOJI_SHIELD,
      },
    ],
  },
  {
    category: 'Whitelist Management',
    buttonLabel: 'Whitelist',
    title: 'Whitelist Configuration',
    commands: [
      {
        name: '/whitelist role <add|remove>',
        desc: 'Grant server managers access to bot settings.',
        usage: '/whitelist role add role:@Security',
        emoji: EMOJI_SHIELD,
      },
      {
        name: '/whitelist bot <add|remove>',
        desc: 'Exempt a trusted bot from anti-botadd and anti-spam.',
        usage: '/whitelist bot add bot:@Bot',
        emoji: EMOJI_ON,
      },
      {
        name: '/whitelist user <add|remove>',
        desc: 'Exempt a trusted member from all anti modules.',
        usage: '/whitelist user add user:@User',
        emoji: EMOJI_ON,
      },
      {
        name: '/whitelist list',
        desc: 'View whitelisted roles, bots, and members.',
        usage: '/whitelist list',
        emoji: EMOJI_STATS,
      },
    ],
  },
  {
    category: 'Sanctions & Moderation',
    buttonLabel: 'Sanctions',
    title: 'Sanctions & Tracking',
    commands: [
      {
        name: '/unpunish <username>',
        desc: 'Revoke active 5-hour xtimeout for a member.',
        usage: '/unpunish username:@User',
        emoji: EMOJI_ON,
      },
      {
        name: '/userinfo [user]',
        desc: 'View member account creation, join date, and violations.',
        usage: '/userinfo user:@User',
        emoji: EMOJI_STATS,
      },
      {
        name: '/setup',
        desc: 'Create or verify the private #rize-logs channel.',
        usage: '/setup',
        emoji: EMOJI_BELL,
      },
      {
        name: '/monitor <user>',
        desc: 'View real-time message rate and voice activity.',
        usage: '/monitor user:@User',
        emoji: EMOJI_STATS,
      },
    ],
  },
  {
    category: 'Bot Information',
    buttonLabel: 'Bot Info',
    title: 'Bot Info & Badges',
    commands: [
      {
        name: '/badges',
        desc: 'View Rize Bot server count, AutoMod badge, and status.',
        usage: '/badges',
        emoji: EMOJI_SHIELD,
      },
      {
        name: '/help',
        desc: 'Open this interactive 7-page command browser.',
        usage: '/help',
        emoji: EMOJI,
      },
      {
        name: '/commands',
        desc: 'View complete paginated command list.',
        usage: '/commands',
        emoji: EMOJI,
      },
      {
        name: '/kick <user> [reason]',
        desc: 'Kick an abusive member from the server.',
        usage: '/kick user:@User reason:Raid',
        emoji: EMOJI_WARN,
      },
    ],
  },
];

function renderHelpEmbed(pageIdx, prefix = '!') {
  const p = HELP_PAGES[pageIdx];
  const items = p.commands
    .map((c) => {
      const usageFormatted = c.usage.replace(/!/g, prefix);
      return [
        `• ${c.emoji} **\`${c.name}\`**`,
        `> ${c.desc}`,
        `> \`Usage:\` \`${usageFormatted}\``,
      ].join('\n');
    })
    .join('\n\n');

  const desc = [
    `• **Category:** \`${p.category}\` (Page ${pageIdx + 1} of ${HELP_PAGES.length})`,
    '',
    items,
    '',
    `> RizeSec • Server Protection & Security Engine`,
  ].join('\n');

  return new EmbedBuilder()
    .setColor(DARK)
    .setTitle(`${EMOJI_SHIELD} ${p.title}`)
    .setDescription(desc)
    .setImage(BANNER)
    .setThumbnail(GIF)
    .setFooter({ text: `Page ${pageIdx + 1} of ${HELP_PAGES.length} • RizeSec` })
    .setTimestamp();
}

function helpComponents(pageIdx, total) {
  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('rize_help_prev')
      .setLabel('‹ Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(pageIdx === 0),
    new ButtonBuilder()
      .setCustomId('rize_help_count')
      .setLabel(`${pageIdx + 1} / ${total}`)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId('rize_help_next')
      .setLabel('Next ›')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(pageIdx === total - 1)
  );

  const catRow1 = new ActionRowBuilder().addComponents(
    HELP_PAGES.slice(0, 4).map((cat, idx) =>
      new ButtonBuilder()
        .setCustomId(`rize_help_cat_${idx}`)
        .setLabel(cat.buttonLabel)
        .setStyle(pageIdx === idx ? ButtonStyle.Primary : ButtonStyle.Secondary)
    )
  );

  const catRow2 = new ActionRowBuilder().addComponents(
    HELP_PAGES.slice(4).map((cat, idx) => {
      const realIdx = idx + 4;
      return new ButtonBuilder()
        .setCustomId(`rize_help_cat_${realIdx}`)
        .setLabel(cat.buttonLabel)
        .setStyle(pageIdx === realIdx ? ButtonStyle.Primary : ButtonStyle.Secondary);
    })
  );

  const linkRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel('Invite Me')
      .setStyle(ButtonStyle.Link)
      .setURL(INVITE_URL),
    new ButtonBuilder()
      .setLabel('Website')
      .setStyle(ButtonStyle.Link)
      .setURL(DEV_URL)
  );

  return [navRow, catRow1, catRow2, linkRow];
}

const run = {
  async help(ctx) {
    const cfg = store.guild(ctx.guild.id);
    let page = 0;
    const total = HELP_PAGES.length;

    const render = () => renderHelpEmbed(page, cfg.prefix || '!');
    const rows = () => helpComponents(page, total);

    const message = await ctx.reply({ embeds: [render()], components: rows() });
    if (!message?.createMessageComponentCollector) return message;

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 180000,
    });

    collector.on('collect', async (i) => {
      if (i.user.id !== ctx.member.id) {
        return i.reply({ content: 'Only the person who ran this command can use the buttons.', ephemeral: true });
      }
      if (i.customId === 'rize_help_prev') {
        page = Math.max(0, page - 1);
      } else if (i.customId === 'rize_help_next') {
        page = Math.min(total - 1, page + 1);
      } else if (i.customId.startsWith('rize_help_cat_')) {
        const catIdx = Number(i.customId.slice('rize_help_cat_'.length));
        if (!isNaN(catIdx) && catIdx >= 0 && catIdx < total) {
          page = catIdx;
        }
      }
      await i.update({ embeds: [render()], components: rows() }).catch(() => {});
    });

    collector.on('end', async () => {
      const disabled = rows();
      disabled.forEach((row) => row.components.forEach((btn) => btn.setDisabled(true)));
      await message.edit({ components: disabled }).catch(() => {});
    });

    return message;
  },

  async commands(ctx) {
    return run.help(ctx);
  },

  async setup(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const ch = await ensureLogChannel(ctx.guild);
    const desc = ch
      ? box('Log Channel Ready', [
          `• **Channel:** ${ch}`,
          '• **Visibility:** Whitelist role & server managers only',
          '• **Status:** Real-time security alerts enabled',
        ])
      : box('Setup Notice', ['Could not create the log channel. Please ensure Rize has Manage Channels permission.']);
    return ctx.reply({ embeds: [embed(`${EMOJI_BELL} Logs Setup`, desc)] });
  },

  async prefix(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const p = ctx.str('new');
    if (!p || p.length > 5) {
      return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Invalid Prefix`, box('Error', ['The prefix must be 1 to 5 characters long.']))] });
    }
    store.guild(ctx.guild.id).prefix = p;
    store.save();
    log(ctx.guild, 'prefix changed', `${ctx.member} set message prefix to \`${p}\``);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_GEAR} Prefix Updated`,
          box('Configuration Saved', [
            `• **New Prefix:** \`${p}\` (e.g. \`${p}help\`)`,
            '• **Slash Commands:** Always available using `/`',
          ])
        )
      ]
    });
  },

  async anti(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const mod = ctx.str('module');
    const state = ctx.str('state');
    if (!ANTIS.includes(mod) || !['on', 'off'].includes(state)) {
      return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Invalid Module`, box('Error', ['Please select a valid protection module and on/off state.']))] });
    }
    const isArmed = state === 'on';
    store.guild(ctx.guild.id).anti[mod].on = isArmed;
    store.save();
    log(ctx.guild, 'protection updated', `${ctx.member} turned anti ${mod} ${state}`);
    const p = store.guild(ctx.guild.id).anti[mod].punish;
    const statusIcon = isArmed ? EMOJI_ON : EMOJI_OFF;
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_SHIELD} Protection Updated`,
          box('Module Status', [
            `• **Module:** anti ${mod}`,
            `• **Status:** ${statusIcon} ${state.toUpperCase()}`,
            `• **Action on Violation:** \`${p}\``,
          ])
        )
      ]
    });
  },

  async punishment(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const mod = ctx.str('module');
    const type = ctx.str('type');
    if (!ANTIS.includes(mod) || !['kick', 'ban', 'xtimeout'].includes(type)) {
      return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Invalid Action`, box('Error', ['Please choose a valid module and action (kick, ban, or xtimeout).']))] });
    }
    store.guild(ctx.guild.id).anti[mod].punish = type;
    store.save();
    log(ctx.guild, 'punishment updated', `${ctx.member} set anti ${mod} action to ${type}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_GEAR} Punishment Configured`,
          box('Sanction Rule', [
            `• **Module:** anti ${mod}`,
            `• **New Action:** \`${type}\``,
          ])
        )
      ]
    });
  },

  async antinuke(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const cfg = store.guild(ctx.guild.id);
    const enabled = ANTIS.filter((a) => cfg.anti[a].on).length;
    const pct = Math.round((enabled / ANTIS.length) * 100);

    const lines = ANTIS.map((a) => {
      const isArmed = cfg.anti[a].on;
      const statusIcon = isArmed ? EMOJI_ON : EMOJI_OFF;
      return `• ${statusIcon} **anti ${a}**  ·  action: \`${cfg.anti[a].punish}\``;
    }).join('\n');

    const desc = [
      `• **Protection Overview:** \`${enabled} / ${ANTIS.length} Active (${pct}%)\``,
      '',
      lines,
      '',
      '> Use `/anti <module> <on|off>` to toggle or `/punishment <module> <action>` to change action.',
    ].join('\n');

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('rize_open_help').setLabel('Commands ›').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setLabel('Invite Me').setStyle(ButtonStyle.Link).setURL(INVITE_URL),
      new ButtonBuilder().setLabel('Website').setStyle(ButtonStyle.Link).setURL(DEV_URL)
    );

    return ctx.reply({
      embeds: [
        embed(`${EMOJI_SHIELD} Server Protection Status`, desc, { image: BANNER })
      ],
      components: [actionRow],
    });
  },

  async whitelist(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const cfg = store.guild(ctx.guild.id);
    const group = ctx.group();
    const sub = ctx.sub();

    if (sub === 'list') {
      const r = cfg.wl.role ? `<@&${cfg.wl.role}>` : 'None';
      const b = cfg.wl.bots.length ? cfg.wl.bots.map((id) => `<@${id}>`).join(', ') : 'None';
      const u = cfg.wl.users.length ? cfg.wl.users.map((id) => `<@${id}>`).join(', ') : 'None';

      const desc = box('Active Whitelist', [
        `• **Config Role:** ${r}`,
        `• **Trusted Bots:** ${b}`,
        `• **Trusted Users:** ${u}`,
      ]);

      return ctx.reply({ embeds: [embed(`${EMOJI_SHIELD} Whitelist Registry`, desc)] });
    }

    if (group === 'role') {
      if (sub === 'add') {
        const role = ctx.role('role');
        cfg.wl.role = role.id;
        store.save();
        await syncLogAccess(ctx.guild);
        log(ctx.guild, 'whitelist role added', `${ctx.member} set config role to ${role}`);
        return ctx.reply({ embeds: [embed(`${EMOJI_ON} Whitelist Role Set`, box('Role Designated', [`• **Role:** ${role}`, '• Members with this role can configure Rize settings.']))] });
      }
      if (sub === 'remove') {
        cfg.wl.role = null;
        store.save();
        log(ctx.guild, 'whitelist role removed', `${ctx.member} cleared the config role`);
        return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Whitelist Role Cleared`, box('Role Removed', ['• Only server owner and members above Rize can configure settings.']))] });
      }
    }

    if (group === 'bot') {
      const b = ctx.user('bot');
      if (!b?.bot) {
        return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Invalid Target`, box('Error', ['Please choose a valid bot account.']))] });
      }
      if (sub === 'add') {
        if (!cfg.wl.bots.includes(b.id)) cfg.wl.bots.push(b.id);
        store.save();
        log(ctx.guild, 'bot whitelisted', `${ctx.member} whitelisted bot ${b.tag}`);
        return ctx.reply({ embeds: [embed(`${EMOJI_ON} Bot Whitelisted`, box('Exemption Granted', [`• **Bot:** ${b} (\`${b.id}\`)`, '• Exempted from anti-botadd and anti-spam filters.']))] });
      }
      if (sub === 'remove') {
        cfg.wl.bots = cfg.wl.bots.filter((id) => id !== b.id);
        store.save();
        log(ctx.guild, 'bot unwhitelisted', `${ctx.member} removed ${b.tag} from whitelist`);
        return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Bot Removed`, box('Exemption Revoked', [`• **Bot:** ${b} (\`${b.id}\`)`, '• Now subject to standard bot protection rules.']))] });
      }
    }

    if (group === 'user') {
      const u = ctx.user('user');
      if (sub === 'add') {
        if (!cfg.wl.users.includes(u.id)) cfg.wl.users.push(u.id);
        store.save();
        log(ctx.guild, 'user whitelisted', `${ctx.member} whitelisted user ${u.tag}`);
        return ctx.reply({ embeds: [embed(`${EMOJI_ON} User Whitelisted`, box('Exemption Granted', [`• **User:** ${u} (\`${u.id}\`)`, '• Exempted from all anti-abuse rules.']))] });
      }
      if (sub === 'remove') {
        cfg.wl.users = cfg.wl.users.filter((id) => id !== u.id);
        store.save();
        log(ctx.guild, 'user unwhitelisted', `${ctx.member} removed ${u.tag} from whitelist`);
        return ctx.reply({ embeds: [embed(`${EMOJI_OFF} User Removed`, box('Exemption Revoked', [`• **User:** ${u} (\`${u.id}\`)`, '• Now subject to standard security enforcement.']))] });
      }
    }
  },

  async kick(ctx) {
    const target = ctx.user('user');
    const reason = ctx.str('reason') || 'Manual moderation';
    const m = target ? await ctx.guild.members.fetch(target.id).catch(() => null) : null;
    if (!m) return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Member Not Found`, box('Error', ['Could not find that member in this server.']))] });
    if (!canPunish(ctx.member, m)) return no(ctx, 'You cannot kick a member who outranks you or the bot.');

    await m.kick(`rize: ${reason}`);
    log(ctx.guild, 'manual kick', `${ctx.member} kicked ${m.user.tag} (\`${m.id}\`): ${reason}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_WARN} Member Kicked`,
          box('Action Summary', [
            `• **User:** ${m.user.tag} (\`${m.id}\`)`,
            `• **Moderator:** ${ctx.member}`,
            `• **Reason:** ${reason}`,
          ])
        )
      ]
    });
  },

  async ban(ctx) {
    const target = ctx.user('user');
    const reason = ctx.str('reason') || 'Manual moderation';
    const m = target ? await ctx.guild.members.fetch(target.id).catch(() => null) : null;
    if (m && !canPunish(ctx.member, m)) return no(ctx, 'You cannot ban a member who outranks you or the bot.');

    await ctx.guild.members.ban(target.id, { reason: `rize: ${reason}`, deleteMessageSeconds: 86400 });
    log(ctx.guild, 'manual ban', `${ctx.member} banned ${target.tag} (\`${target.id}\`): ${reason}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_WARN} Member Banned`,
          box('Action Summary', [
            `• **User:** ${target.tag} (\`${target.id}\`)`,
            `• **Moderator:** ${ctx.member}`,
            `• **Reason:** ${reason}`,
          ])
        )
      ]
    });
  },

  async xtimeout(ctx) {
    const target = ctx.user('user');
    const reason = ctx.str('reason') || 'Manual moderation';
    const m = target ? await ctx.guild.members.fetch(target.id).catch(() => null) : null;
    if (!m) return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Member Not Found`, box('Error', ['Could not find that member in this server.']))] });
    if (!canPunish(ctx.member, m)) return no(ctx, 'You cannot apply X-Timeout to a member who outranks you or the bot.');

    await xtimeout(m, reason);
    log(ctx.guild, 'manual xtimeout', `${ctx.member} applied xtimeout to ${m.user.tag} (\`${m.id}\`): ${reason}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_WARN} X-Timeout Applied`,
          box('Sanction Details', [
            `• **User:** ${m.user.tag} (\`${m.id}\`)`,
            '• **Duration:** 5 Hours',
            '• **Actions:** Chat timeout, VC disconnect, thread creation blocked',
            `• **Moderator:** ${ctx.member}`,
            `• **Reason:** ${reason}`,
          ])
        )
      ]
    });
  },

  async unpunish(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const target = ctx.user('username');
    if (!target) return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Target Required`, box('Error', ['Please mention or provide the user ID.']))] });
    const m = await ctx.guild.members.fetch(target.id).catch(() => null);

    if (m && topPos(ctx.member) <= topPos(m) && ctx.member.id !== ctx.guild.ownerId) {
      return no(ctx, 'You can only unpunish members below your highest role.');
    }

    clearX(ctx.guild.id, target.id);
    if (m && m.isCommunicationDisabled()) {
      await m.timeout(null, `rize unpunish by ${ctx.member.user.tag}`).catch(() => {});
    }
    log(ctx.guild, 'unpunished', `${ctx.member} removed xtimeout from ${target.tag} (\`${target.id}\`)`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_ON} Sanction Revoked`,
          box('Clear Status', [
            `• **User:** ${target.tag} (\`${target.id}\`)`,
            '• **Status:** X-Timeout cleared and timeout removed',
            `• **Moderator:** ${ctx.member}`,
          ])
        )
      ]
    });
  },

  async userinfo(ctx) {
    const u = ctx.user('user') || ctx.member.user;
    const m = await ctx.guild.members.fetch(u.id).catch(() => null);
    const v = tracker.violations(ctx.guild.id, u.id);
    const active = isX(ctx.guild.id, u.id);
    const statusText = active ? 'Timed out (X-Timeout active)' : (v.length > 0 ? `${v.length} recorded violation(s)` : 'Clean / No violations');

    const desc = box('Account Overview', [
      `• **User:** ${u} (\`${u.id}\`)`,
      `• **Account Type:** ${u.bot ? 'Bot' : 'Member'}`,
      `• **Highest Role:** ${m ? m.roles.highest : 'None'}`,
      `• **Created:** <t:${Math.floor(u.createdTimestamp / 1000)}:R>`,
      `• **Joined Server:** ${m ? `<t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : 'Not in server'}`,
      `• **Status:** ${statusText}`,
      `• **Total Violations:** ${v.length}`,
    ]);

    return ctx.reply({
      embeds: [
        embed(`${EMOJI_STATS} User Info: ${u.username}`, desc)
      ]
    });
  },

  async monitor(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const u = ctx.user('user');
    if (!u) return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Member Required`, box('Error', ['Please specify a member to monitor.']))] });
    const snap = tracker.snapshot(ctx.guild.id, u.id);

    const desc = box('Activity Analytics', [
      `• **Target:** ${u} (\`${u.id}\`)`,
      `• **Message Rate:** ${snap.rate}/min`,
      `• **Total Messages:** ${snap.messages}`,
      `• **Voice Time:** ${snap.vcMinutes} minutes`,
      `• **Server Joins:** ${snap.joins}`,
      `• **Threads Created:** ${snap.threads}`,
      `• **Rule Violations:** ${snap.violations}`,
    ]);

    return ctx.reply({
      embeds: [
        embed(`${EMOJI_STATS} Activity Monitor: ${u.username}`, desc)
      ]
    });
  },

  async lockdown(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const scope = ctx.str('scope') || 'channel';
    const channel = ctx.channel?.('channel') || ctx.guild.channels.cache.get(ctx.str('channel')) || ctx.raw?.channel;
    const me = ctx.guild.members.me || (await ctx.guild.members.fetchMe().catch(() => null));
    if (!me?.permissions.has(PermissionFlagsBits.ManageChannels) && !me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Missing Permissions`, box('Permission Error', ['Rize needs Manage Channels or Manage Roles permission to execute lockdown.']))],
      });
    }

    if (scope === 'all') {
      let locked = 0;
      const textChannels = ctx.guild.channels.cache.filter((c) => c.isTextBased() && !c.isThread());
      for (const ch of textChannels.values()) {
        try {
          await ch.permissionOverwrites.edit(ctx.guild.roles.everyone.id, {
            SendMessages: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false,
            SendMessagesInThreads: false,
          }, { reason: `Rize lockdown all by ${ctx.member.user.tag}` });
          locked++;
        } catch (_) {}
      }
      log(ctx.guild, 'lockdown activated', `${ctx.member} locked all channels (${locked} text channels).`);
      return ctx.reply({
        embeds: [
          embed(
            `${EMOJI_WARN} Server Lockdown Active`,
            box('Lockdown Status', [
              `• **Scope:** All Text Channels (${locked} channels)`,
              `• **Status:** Send Messages disabled for @everyone`,
              `• **Moderator:** ${ctx.member} (\`${ctx.member.id}\`)`,
              '',
              'Run `/unlock scope:all` to restore normal messaging.',
            ])
          ),
        ],
      });
    }

    if (!channel || !channel.isTextBased?.()) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Channel Not Found`, box('Error', ['Please specify a valid text channel.']))],
      });
    }

    try {
      await channel.permissionOverwrites.edit(ctx.guild.roles.everyone.id, {
        SendMessages: false,
        CreatePublicThreads: false,
        CreatePrivateThreads: false,
        SendMessagesInThreads: false,
      }, { reason: `Rize lockdown by ${ctx.member.user.tag}` });
    } catch (err) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Lockdown Failed`, box('Error', [err.message]))],
      });
    }

    if (channel.id !== ctx.raw?.channelId) {
      channel.send({
        embeds: [
          embed(
            `${EMOJI_WARN} Channel Locked`,
            box('Emergency Notice', [
              'This channel has been locked down by server moderation.',
              'Messaging is temporarily disabled.',
            ])
          ),
        ],
      }).catch(() => {});
    }

    log(ctx.guild, 'channel lockdown', `${ctx.member} locked down ${channel}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_WARN} Channel Locked Down`,
          box('Lockdown Status', [
            `• **Channel:** ${channel}`,
            `• **Status:** Send Messages disabled for @everyone`,
            `• **Moderator:** ${ctx.member}`,
            '',
            'Run `/unlock` to restore messaging.',
          ])
        ),
      ],
    });
  },

  async unlock(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const scope = ctx.str('scope') || 'channel';
    const channel = ctx.channel?.('channel') || ctx.guild.channels.cache.get(ctx.str('channel')) || ctx.raw?.channel;
    const me = ctx.guild.members.me || (await ctx.guild.members.fetchMe().catch(() => null));
    if (!me?.permissions.has(PermissionFlagsBits.ManageChannels) && !me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Missing Permissions`, box('Permission Error', ['Rize needs Manage Channels or Manage Roles permission to unlock.']))],
      });
    }

    if (scope === 'all') {
      let unlocked = 0;
      const textChannels = ctx.guild.channels.cache.filter((c) => c.isTextBased() && !c.isThread());
      for (const ch of textChannels.values()) {
        try {
          await ch.permissionOverwrites.edit(ctx.guild.roles.everyone.id, {
            SendMessages: null,
            CreatePublicThreads: null,
            CreatePrivateThreads: null,
            SendMessagesInThreads: null,
          }, { reason: `Rize unlock all by ${ctx.member.user.tag}` });
          unlocked++;
        } catch (_) {}
      }
      log(ctx.guild, 'channels unlocked', `${ctx.member} unlocked all channels (${unlocked} channels).`);
      return ctx.reply({
        embeds: [
          embed(
            `${EMOJI_ON} Server Unlocked`,
            box('Unlock Status', [
              `• **Scope:** All Text Channels (${unlocked} channels)`,
              `• **Status:** Normal permissions restored for @everyone`,
              `• **Moderator:** ${ctx.member}`,
            ])
          ),
        ],
      });
    }

    if (!channel || !channel.isTextBased?.()) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Channel Not Found`, box('Error', ['Please specify a valid text channel.']))],
      });
    }

    try {
      await channel.permissionOverwrites.edit(ctx.guild.roles.everyone.id, {
        SendMessages: null,
        CreatePublicThreads: null,
        CreatePrivateThreads: null,
        SendMessagesInThreads: null,
      }, { reason: `Rize unlock by ${ctx.member.user.tag}` });
    } catch (err) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Unlock Failed`, box('Error', [err.message]))],
      });
    }

    if (channel.id !== ctx.raw?.channelId) {
      channel.send({
        embeds: [
          embed(
            `${EMOJI_ON} Channel Unlocked`,
            box('Notice', [
              'This channel has been unlocked. Normal messaging has resumed.',
            ])
          ),
        ],
      }).catch(() => {});
    }

    log(ctx.guild, 'channel unlocked', `${ctx.member} unlocked ${channel}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_ON} Channel Unlocked`,
          box('Unlock Status', [
            `• **Channel:** ${channel}`,
            `• **Status:** Normal messaging restored for @everyone`,
            `• **Moderator:** ${ctx.member}`,
          ])
        ),
      ],
    });
  },

  async panic(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const action = ctx.str('action') || 'status';
    const cfg = store.guild(ctx.guild.id);

    if (action === 'status') {
      const st = cfg.panic;
      return ctx.reply({
        embeds: [
          embed(
            `${EMOJI_SHIELD} Emergency Panic Status`,
            box('Panic Mode Info', [
              `• **Current Status:** ${st ? `${EMOJI_WARN} ACTIVE` : `${EMOJI_OFF} Standby (Off)`}`,
              `• **When Active:** All text channels locked & all new member joins kicked instantly`,
              '',
              'Toggle using `/panic action:on` or `/panic action:off`',
            ])
          ),
        ],
      });
    }

    const turnOn = action === 'on';
    cfg.panic = turnOn;
    store.save();

    if (turnOn) {
      let locked = 0;
      const textChannels = ctx.guild.channels.cache.filter((c) => c.isTextBased() && !c.isThread());
      for (const ch of textChannels.values()) {
        try {
          await ch.permissionOverwrites.edit(ctx.guild.roles.everyone.id, {
            SendMessages: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false,
            SendMessagesInThreads: false,
          }, { reason: `Rize panic mode on by ${ctx.member.user.tag}` });
          locked++;
        } catch (_) {}
      }
      log(ctx.guild, 'panic mode activated', `${ctx.member} activated emergency panic mode. Locked ${locked} channels.`);
      return ctx.reply({
        embeds: [
          embed(
            `${EMOJI_WARN} Emergency Panic Mode Active`,
            box('Alert', [
              '• **Status:** PANIC ACTIVATED',
              `• **Channels:** Locked down ${locked} text channels`,
              '• **Join Defense:** All new member joins will be auto-kicked immediately',
              `• **Moderator:** ${ctx.member}`,
              '',
              'Run `/panic action:off` once the raid is neutralized.',
            ])
          ),
        ],
      });
    } else {
      let unlocked = 0;
      const textChannels = ctx.guild.channels.cache.filter((c) => c.isTextBased() && !c.isThread());
      for (const ch of textChannels.values()) {
        try {
          await ch.permissionOverwrites.edit(ctx.guild.roles.everyone.id, {
            SendMessages: null,
            CreatePublicThreads: null,
            CreatePrivateThreads: null,
            SendMessagesInThreads: null,
          }, { reason: `Rize panic mode off by ${ctx.member.user.tag}` });
          unlocked++;
        } catch (_) {}
      }
      log(ctx.guild, 'panic mode deactivated', `${ctx.member} deactivated emergency panic mode.`);
      return ctx.reply({
        embeds: [
          embed(
            `${EMOJI_ON} Emergency Panic Deactivated`,
            box('Status Restored', [
              '• **Status:** Normal operation resumed',
              `• **Channels:** Unlocked ${unlocked} channels`,
              '• **Join Defense:** Standard screening active',
              `• **Moderator:** ${ctx.member}`,
            ])
          ),
        ],
      });
    }
  },

  async slowmode(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const seconds = ctx.int?.('seconds') ?? parseInt(ctx.str('seconds'), 10);
    const channel = ctx.channel?.('channel') || ctx.guild.channels.cache.get(ctx.str('channel')) || ctx.raw?.channel;

    if (isNaN(seconds) || seconds < 0 || seconds > 21600) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Invalid Duration`, box('Error', ['Seconds must be a number between 0 and 21600 (6 hours).']))],
      });
    }

    if (!channel || !channel.setRateLimitPerUser) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Channel Not Found`, box('Error', ['Please specify a valid text channel.']))],
      });
    }

    try {
      await channel.setRateLimitPerUser(seconds, `Rize slowmode set by ${ctx.member.user.tag}`);
    } catch (err) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Slowmode Failed`, box('Error', [err.message]))],
      });
    }

    log(ctx.guild, 'slowmode updated', `${ctx.member} set slowmode in ${channel} to ${seconds}s`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_GEAR} Slowmode Configured`,
          box('Slowmode Details', [
            `• **Channel:** ${channel}`,
            `• **Cooldown:** ${seconds === 0 ? 'Disabled (0s)' : `${seconds} second(s) per message`}`,
            `• **Moderator:** ${ctx.member}`,
          ])
        ),
      ],
    });
  },

  async strip(ctx) {
    const targetUser = ctx.user('user');
    const reason = ctx.str('reason') || 'Compromised account role strip';
    const targetMember = targetUser ? await ctx.guild.members.fetch(targetUser.id).catch(() => null) : null;

    if (!targetMember) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Member Not Found`, box('Error', ['Could not locate that member in this server.']))],
      });
    }

    if (!canPunish(ctx.member, targetMember)) {
      return no(ctx, 'You cannot strip roles from a member who outranks you or the bot.');
    }

    const me = ctx.guild.members.me || (await ctx.guild.members.fetchMe().catch(() => null));
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Missing Permissions`, box('Error', ['Rize requires Manage Roles permission to strip roles.']))],
      });
    }

    const rolesToRemove = targetMember.roles.cache.filter(
      (r) => r.id !== ctx.guild.roles.everyone.id && !r.managed && r.position < me.roles.highest.position
    );

    if (rolesToRemove.size === 0) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} No Roles Strippable`, box('Notice', ['That member has no removable roles lower than Rize.']))],
      });
    }

    try {
      await targetMember.roles.remove(rolesToRemove, `Rize strip: ${reason} (by ${ctx.member.user.tag})`);
    } catch (err) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Strip Failed`, box('Error', [err.message]))],
      });
    }

    log(ctx.guild, 'roles stripped', `${ctx.member} stripped ${rolesToRemove.size} roles from ${targetMember} (\`${targetMember.id}\`): ${reason}`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_WARN} Member Roles Stripped`,
          box('Sanction Details', [
            `• **Target:** ${targetMember} (\`${targetMember.id}\`)`,
            `• **Roles Removed:** ${rolesToRemove.size} role(s)`,
            `• **Reason:** ${reason}`,
            `• **Moderator:** ${ctx.member}`,
          ])
        ),
      ],
    });
  },

  async announcement(ctx) {
    if (!canConfigure(ctx.member)) return no(ctx);
    const messageText = ctx.str('message');
    const titleText = ctx.str('title') || 'Server Announcement';
    const targetChannel = ctx.channel?.('channel') || ctx.guild.channels.cache.get(ctx.str('channel')) || ctx.raw?.channel;

    if (!messageText || messageText.trim().length === 0) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Missing Content`, box('Error', ['Please provide the message text for the announcement.']))],
      });
    }

    if (!targetChannel || !targetChannel.isTextBased?.()) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Channel Not Found`, box('Error', ['Please specify a valid text channel for the announcement.']))],
      });
    }

    const me = ctx.guild.members.me || (await ctx.guild.members.fetchMe().catch(() => null));
    if (!targetChannel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages) || !targetChannel.permissionsFor(me)?.has(PermissionFlagsBits.EmbedLinks)) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Missing Permissions`, box('Error', [`Rize cannot send embeds in ${targetChannel}.`]))],
      });
    }

    const ancEmbed = new EmbedBuilder()
      .setColor(RED)
      .setTitle(`${EMOJI_ANNOUNCEMENT} ${titleText}`)
      .setDescription(messageText.split('\n').map((l) => (l.trim() ? `> ${l}` : '>')).join('\n'))
      .setFooter({ text: `RizeSec • Broadcast by ${ctx.member.user.tag}` })
      .setTimestamp();

    try {
      await targetChannel.send({ embeds: [ancEmbed] });
    } catch (err) {
      return ctx.reply({
        embeds: [embed(`${EMOJI_OFF} Broadcast Failed`, box('Error', [err.message]))],
      });
    }

    log(ctx.guild, 'announcement posted', `${ctx.member} posted announcement to ${targetChannel}: "${titleText}"`);
    return ctx.reply({
      embeds: [
        embed(
          `${EMOJI_ANNOUNCEMENT} Announcement Broadcasted`,
          box('Delivery Status', [
            `• **Channel:** ${targetChannel}`,
            `• **Title:** ${titleText}`,
            `• **Sender:** ${ctx.member}`,
          ])
        ),
      ],
    });
  },

  async anc(ctx) {
    return run.announcement(ctx);
  },

  async automod(ctx) {
    const sub = ctx.sub() || ctx.str('action') || 'status';

    if (sub === 'setup') {
      if (!canConfigure(ctx.member)) return no(ctx);
      const me = ctx.guild.members.me || (await ctx.guild.members.fetchMe().catch(() => null));
      if (!me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return ctx.reply({
          embeds: [embed(`${EMOJI_OFF} Missing Permissions`, box('Permission Error', ['Rize needs Manage Server permission to create native AutoMod rules.']))],
        });
      }

      const logChan = ctx.guild.channels.cache.find((c) => c.name === 'rize-logs');
      const res = await automod.setupGuildAutoMod(ctx.guild, logChan?.id);
      if (!res.ok) {
        return ctx.reply({ embeds: [embed(`${EMOJI_OFF} Setup Failed`, box('Error', [res.error || 'Failed to setup AutoMod rules.']))] });
      }

      const desc = [
        box('Native Discord AutoMod Deployed', [
          `• **New Rules Created:** ${res.created}`,
          `• **Active Rules:** ${res.existing}`,
          `• **Server AutoMod Total:** ${res.total} / 9 rules active`,
        ]),
        '',
        box('Active Filter Highlights', [
          '• Discord Invites & Phishing Links',
          '• Malware & Dangerous File Formats',
          '• Known IP Logger Domains & Webhook Leaks',
          '• Raid Trigger Phrases & Mass Mention Spams',
          '• Suspicious Spam & Common Slurs / Profanity',
        ]),
        '',
        '*AutoMod rules run at Discord edge and block bad messages before they appear.*'
      ].join('\n');

      return ctx.reply({ embeds: [embed(`${EMOJI_SHIELD} AutoMod Configured`, desc)] });
    }

    if (sub === 'badge') {
      if (!canConfigure(ctx.member)) return no(ctx);
      const res = await automod.syncAutoModAcrossServers(ctx.guild.client);
      const needed = Math.max(0, 100 - res.grandTotal);
      const serversNeeded = Math.ceil(needed / 9);

      const statusLines = res.qualified
        ? [
            `• **Status:** ${EMOJI_ON} **100+ Rules Active! (Qualified)**`,
            '• Discord will automatically display the **Uses AutoMod** badge on Rize profile within 24 hours.',
          ]
        : [
            `• **Status:** ${EMOJI_OFF} In Progress (${res.grandTotal}/100 rules active)`,
            `• Need **${needed} more rules** (~${serversNeeded} more servers).`,
            `• Invite Rize to ${serversNeeded} more test servers with Manage Server, then run \`/automod badge\` again.`,
          ];

      const desc = [
        box('Uses AutoMod Badge Sync', [
          `• **Total Rules Created:** ${res.grandTotal} / 100`,
          `• **Configured Servers:** ${res.totalServersConfigured}`,
          ...statusLines,
        ]),
        '',
        '[Add Rize to Server](https://discord.com/oauth2/authorize?client_id=1574970846311620608&permissions=8&scope=bot%20applications.commands)'
      ].join('\n');

      return ctx.reply({ embeds: [embed(`${EMOJI_SHIELD} AutoMod Badge Tracker`, desc)] });
    }

    // Default: status
    const st = await automod.getGuildAutoModStatus(ctx.guild);
    if (!st.ok) {
      return ctx.reply({ embeds: [embed(`${EMOJI_OFF} AutoMod Status`, box('Error', [st.error || 'Failed to fetch status.']))] });
    }

    const rizeLines = st.rizeRules.length
      ? st.rizeRules.map((r) => `• \`${r.name}\` — ${r.enabled ? EMOJI_ON : EMOJI_OFF}`)
      : ['• No Rize AutoMod rules created in this server yet. Run `/automod setup` to deploy.'];

    const desc = [
      box(`Server AutoMod Rules (${st.totalRules} total)`, rizeLines),
      '',
      '*Run `/automod setup` to deploy all 9 recommended rules in this server.*'
    ].join('\n');

    return ctx.reply({ embeds: [embed(`${EMOJI_SHIELD} Server AutoMod Status`, desc)] });
  },

  async badges(ctx) {
    const client = ctx.guild.client;
    const guildCount = client.guilds.cache.size;
    const slashCount = defs.filter((item) => item.type === 1).length;
    let totalMembers = 0;
    for (const g of client.guilds.cache.values()) {
      totalMembers += g.memberCount || 0;
    }
    const autoInfo = await automod.countBotAutoModRules(client).catch(() => ({ totalRules: 0, serversWithRules: 0 }));

    const autoBadgeStatus = autoInfo.totalRules >= 100
      ? `Active (${autoInfo.totalRules}/100 rules across ${autoInfo.serversWithRules} servers) • Qualified`
      : `${autoInfo.totalRules}/100 rules (${autoInfo.serversWithRules} servers) • /automod badge`;

    const uptimeMs = process.uptime() * 1000;
    const days = Math.floor(uptimeMs / 86400000);
    const hours = Math.floor((uptimeMs % 86400000) / 3600000);
    const mins = Math.floor((uptimeMs % 3600000) / 60000);
    const uptimeStr = days > 0 ? `${days}d ${hours}h ${mins}m` : `${hours}h ${mins}m`;
    const pingMs = Math.round(client.ws?.ping || 16);

    const desc = [
      `• **Latency:** \`${pingMs}ms\``,
      `• **Uptime:** \`${uptimeStr}\``,
      `• **Users:** \`${totalMembers.toLocaleString()}\``,
      `• **Servers:** \`${guildCount}\``,
      '',
      `> Rize is built using **discord.js** and **node.js**`,
      `> \`v20.x\` by **DEV >> https://kxle.ct.ws**`,
      '',
      `• **Uses AutoMod Badge:** \`${autoBadgeStatus}\``,
      `• **Slash Commands (/):** \`Active (${slashCount} Registered)\``,
      `• **Application ID:** \`${APP_ID}\``,
    ].join('\n');

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('rize_open_help')
        .setLabel('Commands ›')
        .setStyle(ButtonStyle.Secondary)
    );

    const linkRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Invite Me')
        .setStyle(ButtonStyle.Link)
        .setURL(INVITE_URL),
      new ButtonBuilder()
        .setLabel('Website')
        .setStyle(ButtonStyle.Link)
        .setURL(DEV_URL)
    );

    const badgesEmbed = new EmbedBuilder()
      .setColor(DARK)
      .setTitle(`${EMOJI_SHIELD} Rize Security Bot`)
      .setDescription(desc)
      .setImage(BANNER)
      .setThumbnail(GIF)
      .setFooter({ text: 'RizeSec • Server Protection' })
      .setTimestamp();

    return ctx.reply({ embeds: [badgesEmbed], components: [actionRow, linkRow] });
  },
};

async function runUserContext(ctx) {
  const target = ctx.user;
  const member = ctx.targetMember;
  const violations = tracker.violations(ctx.guild.id, target.id);
  const activeX = isX(ctx.guild.id, target.id);

  const desc = box('Security Inspection', [
    `• **User:** ${target} (\`${target.id}\`)`,
    `• **Account Type:** ${target.bot ? 'Bot' : 'Member'}`,
    `• **Highest Role:** ${member ? member.roles.highest : 'None'}`,
    `• **Created:** <t:${Math.floor(target.createdTimestamp / 1000)}:R>`,
    `• **Joined:** ${member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Not in server'}`,
    `• **X-Timeout:** ${activeX ? 'Active (5-hour timeout)' : 'None'}`,
    `• **Violations:** ${violations.length}`,
  ]);

  return ctx.reply({
    embeds: [
      embed(`${EMOJI_STATS} Security Check: ${target.username}`, desc),
    ],
    ephemeral: true,
  });
}

async function runMessageContext(ctx) {
  const target = ctx.targetMessage;
  const author = target.author;
  const content = target.content || '';
  const hasLink = /https?:\/\/\S+/i.test(content);
  const hasInvite = /(discord\.(gg|io|me|li)|discord(app)?\.com\/invite|dsc\.gg)\/[\w-]+/i.test(content);
  const capsRatio = content.length > 8 ? (content.replace(/[^A-Z]/g, '').length / content.length) : 0;

  const desc = box('Content Inspection', [
    `• **Author:** ${author} (\`${author.id}\`)`,
    `• **Channel:** <#${target.channelId}>`,
    `• **Length:** ${content.length} characters`,
    `• **Contains Link:** ${hasLink ? `${EMOJI_ON} Yes` : `${EMOJI_OFF} No`}`,
    `• **Contains Discord Invite:** ${hasInvite ? `${EMOJI_ON} Yes` : `${EMOJI_OFF} No`}`,
    `• **Uppercase Ratio:** ${Math.round(capsRatio * 100)}%`,
    '',
    `• **Message Snippet:**`,
    `> ${content.slice(0, 200).replace(/\n/g, ' ') || '*No text content*'}`,
  ]);

  return ctx.reply({
    embeds: [
      embed(`${EMOJI_SHIELD} Message Security Scan`, desc),
    ],
    ephemeral: true,
  });
}

function fromSlash(i) {
  const o = i.options;
  return {
    raw: i,
    guild: i.guild,
    member: i.member,
    reply: async (p) => {
      if (i.replied || i.deferred) return i.followUp(p);
      const result = await i.reply({ ...p, fetchReply: true });
      return result || i.fetchReply().catch(() => null);
    },
    str: (n) => o.getString(n),
    user: (n) => o.getUser(n),
    role: (n) => o.getRole(n),
    channel: (n) => o.getChannel(n),
    int: (n) => o.getInteger(n),
    sub: () => o.getSubcommand(false),
    group: () => o.getSubcommandGroup(false),
  };
}

function fromMessage(msg, name, args) {
  const users = [...msg.mentions.users.values()];
  const roles = [...msg.mentions.roles.values()];
  const channels = [...msg.mentions.channels.values()];
  const named = {};
  if (name === 'prefix') named.new = args[1];
  if (name === 'anti') [named.module, named.state] = args;
  if (name === 'punishment') [named.module, named.type] = args;
  if (['kick', 'ban', 'xtimeout'].includes(name)) named.reason = args.slice(1).join(' ') || null;
  if (name === 'lockdown' || name === 'unlock') {
    if (args[0] === 'all') named.scope = 'all';
    else named.scope = 'channel';
  }
  if (name === 'panic') named.action = args[0] || 'status';
  if (name === 'slowmode') named.seconds = parseInt(args[0], 10);
  if (name === 'strip') named.reason = args.slice(1).join(' ') || null;
  if (name === 'announcement' || name === 'anc') {
    named.message = args.join(' ');
  }
  const isWl = name === 'whitelist';
  return {
    raw: msg,
    guild: msg.guild,
    member: msg.member,
    reply: (p) => msg.reply({ ...p, ephemeral: undefined, allowedMentions: { repliedUser: false } }),
    str: (n) => named[n] ?? null,
    user: () => users[0] || null,
    role: () => roles[0] || null,
    channel: () => channels[0] || null,
    int: (n) => typeof named[n] === 'number' ? named[n] : (parseInt(args[0], 10) || null),
    sub: () => (isWl ? (args[0] === 'list' ? 'list' : args[1]) : args[0]),
    group: () => (isWl && args[0] !== 'list' ? args[0] : null),
  };
}

module.exports = { defs, run, fromSlash, fromMessage, runUserContext, runMessageContext, renderHelpEmbed, helpComponents };
