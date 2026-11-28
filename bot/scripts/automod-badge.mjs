// Automated tool to setup 100 AutoMod rules across servers to earn Discord's "Uses AutoMod" badge
import 'dotenv/config';
import {
  Client,
  GatewayIntentBits,
  PermissionFlagsBits,
  AutoModerationRuleTriggerType,
  AutoModerationRuleEventType,
  AutoModerationActionType,
  AutoModerationRuleKeywordPresetType,
} from 'discord.js';

const token = (process.env.DISCORD_TOKEN || '').trim();
const APP_ID = '1574970846311620608';
const INVITE_URL = `https://discord.com/oauth2/authorize?client_id=${APP_ID}&permissions=8&scope=bot%20applications.commands`;

const RULES_TEMPLATE = [
  {
    name: 'Rize: Anti-Invites',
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
    ],
    enabled: true,
  },
  {
    name: 'Rize: Anti-Phishing',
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
    ],
    enabled: true,
  },
  {
    name: 'Rize: Anti-Malware',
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
    ],
    enabled: true,
  },
  {
    name: 'Rize: Anti-IP Loggers',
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
    ],
    enabled: true,
  },
  {
    name: 'Rize: Anti-Webhook Leaks',
    eventType: AutoModerationRuleEventType.MessageSend,
    triggerType: AutoModerationRuleTriggerType.Keyword,
    triggerMetadata: {
      keywordFilter: ['*discord.com/api/webhooks/*', '*discordapp.com/api/webhooks/*'],
    },
    actions: [
      {
        type: AutoModerationActionType.BlockMessage,
        metadata: { customMessage: 'Discord webhook URLs are blocked by Rize AutoMod.' },
      },
    ],
    enabled: true,
  },
  {
    name: 'Rize: Anti-Raid Flood',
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
    ],
    enabled: true,
  },
  {
    name: 'Rize: Mass Mention Limit',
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
    ],
    enabled: true,
  },
  {
    name: 'Rize: Anti-Spam Filter',
    eventType: AutoModerationRuleEventType.MessageSend,
    triggerType: AutoModerationRuleTriggerType.Spam,
    triggerMetadata: {},
    actions: [
      {
        type: AutoModerationActionType.BlockMessage,
      },
    ],
    enabled: true,
  },
  {
    name: 'Rize: Profanity & Slurs',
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
    ],
    enabled: true,
  },
];

async function run() {
  if (!token) {
    console.error('[automod-badge] DISCORD_TOKEN is missing. Please set it in your environment or .env file.');
    process.exit(1);
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.AutoModerationConfiguration,
      GatewayIntentBits.AutoModerationExecution,
    ],
  });

  console.log('[automod-badge] Logging into Discord...');
  await client.login(token);

  console.log(`[automod-badge] Logged in as ${client.user.tag} (${client.user.id})`);
  console.log(`[automod-badge] Current servers: ${client.guilds.cache.size}`);

  // If bot is in < 10 guilds, attempt to auto-create guilds to reach up to 10
  if (client.guilds.cache.size < 10) {
    const toCreate = 10 - client.guilds.cache.size;
    console.log(`[automod-badge] Bot is in fewer than 10 guilds. Attempting to create ${toCreate} helper servers...`);
    for (let idx = 1; idx <= toCreate; idx++) {
      try {
        const gName = `Rize AutoMod Server ${String(client.guilds.cache.size + 1).padStart(2, '0')}`;
        const newGuild = await client.guilds.create({ name: gName });
        console.log(`[automod-badge] Created helper guild: ${newGuild.name} (${newGuild.id})`);
        // short wait to avoid rate limits
        await new Promise((r) => setTimeout(r, 1500));
      } catch (err) {
        console.warn(`[automod-badge] Guild creation skipped: ${err.message}`);
        break;
      }
    }
  }

  let totalRulesCreated = 0;
  let totalRulesExisting = 0;
  let serversProcessed = 0;

  for (const guild of client.guilds.cache.values()) {
    try {
      const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
      if (!me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
        console.log(`[automod-badge] Skipping ${guild.name} (Missing Manage Server permission)`);
        continue;
      }

      const existingRules = await guild.autoModerationRules.fetch().catch(() => null);
      const existingNames = new Set(existingRules ? Array.from(existingRules.values()).map((r) => r.name) : []);

      let guildCreated = 0;
      let guildExisting = 0;

      for (const t of RULES_TEMPLATE) {
        if (existingNames.has(t.name)) {
          guildExisting++;
          continue;
        }

        try {
          await guild.autoModerationRules.create(t);
          guildCreated++;
          await new Promise((r) => setTimeout(r, 600));
        } catch (err) {
          // Preset or spam may fail if guild lacks community; keyword and mention still work
          console.warn(`  [rule-warning] ${t.name} on ${guild.name}: ${err.message}`);
        }
      }

      totalRulesCreated += guildCreated;
      totalRulesExisting += guildExisting;
      serversProcessed++;

      console.log(
        `[automod-badge] Server ${serversProcessed}/${client.guilds.cache.size} (${guild.name}): ${guildCreated} created, ${guildExisting} existing (Guild total: ${guildCreated + guildExisting})`
      );
    } catch (err) {
      console.error(`[automod-badge] Error on ${guild.name}:`, err.message);
    }
  }

  const grandTotal = totalRulesCreated + totalRulesExisting;
  console.log('--------------------------------------------------');
  console.log(`[automod-badge] Total AutoMod Rules Active: ${grandTotal} / 100`);
  console.log(`[automod-badge] Servers Processed: ${serversProcessed}`);

  if (grandTotal >= 100) {
    console.log('🎉 SUCCESS! You have reached 100+ active AutoMod rules across servers.');
    console.log('Discord will automatically add the "Uses AutoMod" badge to Rize Bot within 24 hours.');
  } else {
    const rulesNeeded = 100 - grandTotal;
    const serversNeeded = Math.ceil(rulesNeeded / 9);
    console.log(`[automod-badge] Still need ${rulesNeeded} more rules (~${serversNeeded} more servers).`);
    console.log(`[automod-badge] Create ${serversNeeded} new blank servers in Discord, invite Rize using:`);
    console.log(`[automod-badge] ${INVITE_URL}`);
    console.log(`[automod-badge] Then run this script again or run /automod badge inside Discord!`);
  }

  await client.destroy();
  process.exit(0);
}

run().catch((err) => {
  console.error('[automod-badge] Fatal error:', err);
  process.exit(1);
});
