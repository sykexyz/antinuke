const {
  AutoModerationRuleTriggerType,
  AutoModerationRuleEventType,
  AutoModerationActionType,
  AutoModerationRuleKeywordPresetType,
  PermissionFlagsBits,
} = require('discord.js');

const RULE_PREFIX = 'Rize:';

function getRulesTemplate(alertChannelId = null) {
  const alertAction = alertChannelId
    ? [{ type: AutoModerationActionType.SendAlertMessage, metadata: { channel: alertChannelId } }]
    : [];

  return [
    {
      name: `${RULE_PREFIX} Anti-Invites`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Keyword,
      triggerMetadata: {
        keywordFilter: ['*discord.gg/*', '*discord.com/invite/*', '*discordapp.com/invite/*'],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Discord invite links are blocked by Rize AutoMod.' },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Anti-Phishing`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Keyword,
      triggerMetadata: {
        keywordFilter: [
          '*free-nitro*',
          '*steamcommunit*',
          '*gift-nitro*',
          '*dlscord.gg*',
          '*discrod.gift*',
          '*nitro-gift*',
          '*steam-promo*',
        ],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Phishing and scam links are blocked by Rize AutoMod.' },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Anti-Malware`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Keyword,
      triggerMetadata: {
        keywordFilter: ['*.exe*', '*.scr*', '*.bat*', '*.cmd*', '*.vbs*', '*token-grabber*'],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Dangerous file attachments and scripts are blocked by Rize AutoMod.' },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Anti-IP Loggers`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Keyword,
      triggerMetadata: {
        keywordFilter: ['*grabify.link*', '*iplogger.org*', '*2no.co*', '*yip.su*', '*blasze.com*'],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Known IP logger links are blocked by Rize AutoMod.' },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Anti-Webhook Leaks`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Keyword,
      triggerMetadata: {
        keywordFilter: ['*discord.com/api/webhooks/*', '*discordapp.com/api/webhooks/*'],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Discord webhook URLs are blocked by Rize AutoMod to prevent abuse.' },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Anti-Raid Flood`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Keyword,
      triggerMetadata: {
        keywordFilter: ['*@everyone raided*', '*nuked by*', '*server destroyed*', '*trash server raided*'],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Raid trigger phrases are blocked by Rize AutoMod.' },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Mass Mention Limit`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.MentionSpam,
      triggerMetadata: {
        mentionTotalLimit: 5,
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
          metadata: { customMessage: 'Mass mention spam is blocked by Rize AutoMod.' },
        },
        {
          type: AutoModerationActionType.Timeout,
          metadata: { durationSeconds: 300 },
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Anti-Spam Filter`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.Spam,
      triggerMetadata: {},
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
        },
        ...alertAction,
      ],
      enabled: true,
    },
    {
      name: `${RULE_PREFIX} Profanity & Slurs`,
      eventType: AutoModerationRuleEventType.MessageSend,
      triggerType: AutoModerationRuleTriggerType.KeywordPreset,
      triggerMetadata: {
        presets: [
          AutoModerationRuleKeywordPresetType.Profanity,
          AutoModerationRuleKeywordPresetType.SexualContent,
          AutoModerationRuleKeywordPresetType.Slurs,
        ],
      },
      actions: [
        {
          type: AutoModerationActionType.BlockMessage,
        },
        ...alertAction,
      ],
      enabled: true,
    },
  ];
}

async function setupGuildAutoMod(guild, alertChannelId = null) {
  if (!guild?.autoModerationRules) {
    return { ok: false, error: 'Guild AutoMod manager not available' };
  }

  const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  if (!me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return { ok: false, error: 'Missing Manage Server permission' };
  }

  const existing = await guild.autoModerationRules.fetch().catch(() => null);
  const existingMap = new Map();
  if (existing) {
    for (const rule of existing.values()) {
      existingMap.set(rule.name, rule);
    }
  }

  const templates = getRulesTemplate(alertChannelId);
  const results = [];
  let createdCount = 0;
  let existingCount = 0;
  let failedCount = 0;

  for (const t of templates) {
    if (existingMap.has(t.name)) {
      existingCount++;
      results.push({ name: t.name, status: 'existing' });
      continue;
    }

    try {
      await guild.autoModerationRules.create(t);
      createdCount++;
      results.push({ name: t.name, status: 'created' });
    } catch (err) {
      failedCount++;
      results.push({ name: t.name, status: 'failed', error: err.message });
    }
  }

  return {
    ok: true,
    created: createdCount,
    existing: existingCount,
    failed: failedCount,
    total: createdCount + existingCount,
    results,
  };
}

async function getGuildAutoModStatus(guild) {
  if (!guild?.autoModerationRules) {
    return { ok: false, error: 'Guild AutoMod manager not available' };
  }
  const rules = await guild.autoModerationRules.fetch().catch(() => null);
  if (!rules) return { ok: false, error: 'Failed to fetch AutoMod rules' };

  const rizeRules = [];
  const otherRules = [];

  for (const r of rules.values()) {
    const info = {
      id: r.id,
      name: r.name,
      enabled: r.enabled,
      triggerType: r.triggerType,
      actionsCount: r.actions?.length || 0,
    };
    if (r.name.startsWith(RULE_PREFIX) || r.creatorId === guild.client.user?.id) {
      rizeRules.push(info);
    } else {
      otherRules.push(info);
    }
  }

  return {
    ok: true,
    rizeRules,
    otherRules,
    totalRules: rules.size,
  };
}

async function countBotAutoModRules(client) {
  let totalRules = 0;
  let serversWithRules = 0;
  const breakdown = [];

  for (const guild of client.guilds.cache.values()) {
    try {
      const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
      if (!me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
        continue;
      }
      const rules = await guild.autoModerationRules.fetch().catch(() => null);
      if (!rules) continue;

      let guildRizeRules = 0;
      for (const r of rules.values()) {
        if (r.name.startsWith(RULE_PREFIX) || r.creatorId === client.user.id) {
          guildRizeRules++;
        }
      }

      if (guildRizeRules > 0) {
        serversWithRules++;
        totalRules += guildRizeRules;
        breakdown.push({ guildId: guild.id, guildName: guild.name, count: guildRizeRules });
      }
    } catch (_) {}
  }

  return {
    totalRules,
    serversWithRules,
    totalServers: client.guilds.cache.size,
    qualified: totalRules >= 100,
    breakdown,
  };
}

async function syncAutoModAcrossServers(client) {
  let totalCreated = 0;
  let totalExisting = 0;
  let totalServersConfigured = 0;
  const details = [];

  for (const guild of client.guilds.cache.values()) {
    try {
      const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
      if (!me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
        details.push({ guildName: guild.name, status: 'skipped_no_permission' });
        continue;
      }

      const res = await setupGuildAutoMod(guild);
      if (res.ok) {
        totalCreated += res.created;
        totalExisting += res.existing;
        if (res.created > 0 || res.existing > 0) {
          totalServersConfigured++;
        }
        details.push({
          guildName: guild.name,
          status: 'success',
          created: res.created,
          existing: res.existing,
        });
      } else {
        details.push({ guildName: guild.name, status: 'error', error: res.error });
      }
    } catch (err) {
      details.push({ guildName: guild.name, status: 'error', error: err.message });
    }
  }

  const grandTotal = totalCreated + totalExisting;

  return {
    totalCreated,
    totalExisting,
    grandTotal,
    totalServersConfigured,
    qualified: grandTotal >= 100,
    details,
  };
}

module.exports = {
  RULE_PREFIX,
  getRulesTemplate,
  setupGuildAutoMod,
  getGuildAutoModStatus,
  countBotAutoModRules,
  syncAutoModAcrossServers,
};
