require('dotenv').config();
const http = require('http');
const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const store = require('./store');
const anti = require('./anti');
const status = require('./status');
const { resume } = require('./punish');
const { ensureLogChannel } = require('./logs');
const cmds = require('./commands');

const token = (process.env.DISCORD_TOKEN || '').trim();

let client = null;

function createClient() {
  if (client) return client;
  client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildWebhooks,
      GatewayIntentBits.GuildPresences,
      GatewayIntentBits.AutoModerationConfiguration,
      GatewayIntentBits.AutoModerationExecution,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
  });

  client.once(Events.ClientReady, async (c) => {
    console.log(`[rize] up as ${c.user.tag} (${c.user.id}) in ${c.guilds.cache.size} servers`);
    try {
      await c.application.commands.set(cmds.defs);
      console.log(`[rize] ${cmds.defs.length} slash commands registered`);
    } catch (e) {
      console.error('[rize] command registration failed', e.message);
    }
    for (const g of c.guilds.cache.values()) store.guild(g.id);
    await resume(c).catch(console.error);
    status.start(c);
  });

  client.on(Events.GuildCreate, async (g) => {
    store.guild(g.id);
    await ensureLogChannel(g).catch(() => {});
  });

  client.on(Events.InteractionCreate, async (i) => {
    try {
      if (i.isButton() && i.customId === 'rize_open_help') return await cmds.run.help(cmds.fromSlash(i));
      if (i.isUserContextMenuCommand()) return await cmds.runUserContext(i);
      if (i.isMessageContextMenuCommand()) return await cmds.runMessageContext(i);
      if (!i.isChatInputCommand()) return;
      const fn = cmds.run[i.commandName];
      if (!fn) return;
      await fn(cmds.fromSlash(i));
    } catch (e) {
      console.error(`[interaction ${i.commandName || i.commandType}]`, e);
      const payload = { content: 'Rize hit an internal error. Try again in a moment.', ephemeral: true };
      (i.replied || i.deferred ? i.followUp(payload) : i.reply(payload)).catch(() => {});
    }
  });

  client.on(Events.MessageCreate, async (msg) => {
    if (!msg.guild || msg.author.bot) return;
    const { prefix } = store.guild(msg.guild.id);
    if (!msg.content.startsWith(prefix)) return;
    const [name, ...args] = msg.content.slice(prefix.length).trim().split(/\s+/);
    const fn = cmds.run[name?.toLowerCase()];
    if (!fn) return;
    try {
      await fn(cmds.fromMessage(msg, name.toLowerCase(), args));
    } catch (e) {
      console.error(`[msgcmd ${name}]`, e);
    }
  });

  anti.wire(client);

  client.on('shardDisconnect', (_, id) => console.warn(`[rize] shard ${id} disconnected, discord.js will reconnect`));
  client.on('shardReconnecting', (id) => console.log(`[rize] shard ${id} reconnecting`));
  client.on('error', (e) => console.error('[client]', e.message));

  return client;
}

process.on('unhandledRejection', (e) => console.error('[unhandled]', e));
process.on('uncaughtException', (e) => console.error('[uncaught]', e));


let httpServer = null;
function startHttpServer() {
  const port = Number(process.env.PORT) || 10000;
  if (httpServer) return httpServer;
  httpServer = http.createServer((req, res) => {
    const url = (req.url || '').split('?')[0];
    if (url === '/' || url === '/health' || url === '/ping') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          service: 'Rize Security Bot',
          discord_ready: Boolean(client && client.isReady && client.isReady()),
          servers: client ? client.guilds?.cache?.size || 0 : 0,
          uptime_seconds: Math.floor(process.uptime()),
        })
      );
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[rize] health check server listening on port ${port}`);
  });
  return httpServer;
}

let closing = false;
async function shutdown(sig) {
  if (closing) return;
  closing = true;
  console.log(`[rize] ${sig}, saving and closing`);
  await store.flush();
  if (httpServer) { try { httpServer.close(); } catch (_) {} }
  if (client) await client.destroy().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function start() {
  startHttpServer();
  if (!token || token.split('.').length !== 3) {
    console.log('[rize] DISCORD_TOKEN is missing or not configured in Netlify environment variables.');
    console.log('[rize] Add DISCORD_TOKEN in Site Settings -> Environment variables to connect the bot.');
    return null;
  }

  await store.load();
  const c = createClient();

  for (let tries = 1; tries <= 5; tries++) {
    try {
      await c.login(token);
      return c;
    } catch (e) {
      if (/TokenInvalid|invalid token/i.test(e.message)) {
        console.error('[rize] discord rejected the token. double check DISCORD_TOKEN.');
        return null;
      }
      const wait = Math.min(30, tries * 5);
      console.warn(`[rize] login attempt ${tries} failed (${e.message}), retrying in ${wait}s`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  }
  return null;
}

// only run directly if this file is the entry point
if (require.main === module) {
  start().catch((err) => {
    console.error('[rize] startup failed:', err.message);
  });
}

module.exports = { start, createClient, getClient: () => client };
