const fs = require('node:fs');
const path = require('node:path');

const SEEN_FILE = path.join(__dirname, 'seen.json');
const MAX_CODES = 20;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

const SOURCES = [
  { name: 'Volleyball Legends Fandom Wiki', url: 'https://volleyball-legends.fandom.com/wiki/Codes', api: 'https://volleyball-legends.fandom.com/api.php?action=parse&page=Codes&prop=text&format=json&formatversion=2&redirects=1' },
  { name: 'Pro Game Guides', url: 'https://progameguides.com/roblox/haikyuu-legends-codes/' },
  { name: 'Beebom', url: 'https://beebom.com/haikyuu-legends-codes/' },
  { name: 'Try Hard Guides', url: 'https://tryhardguides.com/haikyuu-legends-codes/' },
  { name: 'Destructoid', url: 'https://www.destructoid.com/haikyuu-legends-codes/' },
  { name: 'Pocket Tactics', url: 'https://www.pockettactics.com/haikyuu-legends-codes' },
  { name: 'GamesRadar', url: 'https://www.gamesradar.com/games/sports/volleyball-legends-codes/' },
  { name: 'Fossbytes', url: 'https://fossbytes.com/volleyball-legends-codes/' },
  { name: 'RoCodes', url: 'https://rocodes.gg/codes/volleyball-legends' },
  { name: 'Respawnwise', url: 'https://respawnwise.com/volleyball-legends-codes/' },
  { name: 'Roblox Den', url: 'https://robloxden.com/game-codes/volleyball-legends', corroborateOnly: true },
  { name: 'VolleyballLegends.wiki', url: 'https://www.volleyballlegends.wiki/codes', corroborateOnly: true }
];

const STOP_WORDS = new Set('ROBLOX DISCORD TWITTER YOUTUBE TIKTOK CODE CODES REWARD REWARDS NEW COPY ACTIVE EXPIRED INACTIVE WORKING STATUS DESCRIPTION FREE SHOP FAQ NOTE HTML CSS JAVASCRIPT FUNCTION CONST VAR NULL TRUE FALSE UNDEFINED HTTP HTTPS WWW VBL NPC PVP MVP_LIST GEMS YEN SPINS LUCKY STYLE ABILITY UPDATE SEASON GAME PLAY LOGIN MENU SHARE HOME NEWS GUIDES WIKI USE REDEEM CHECK ADVERTISEMENT RELATED'.split(' '));
const REWARD_WORDS = /spins?|lucky|ability|style|yen|gems?|potions?|coins?/i;
const EXPIRED = /\b(expired|inactive|not working|no longer|old codes)\b/i;
const ACTIVE = /\b(active|working|new|latest|all)\b.*\bcodes?\b|\bcodes? list\b|^volleyball legends codes\b/i;
const NEUTRAL = /\b(how|where|what|why|when|faq|redeem|related|more|about|tier)\b/i;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', lowbar: '_' };
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fifteen: 15 };

const decode = text => text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
  if (entity[0] !== '#') return ENTITIES[entity.toLowerCase()] ?? match;
  const point = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
  return point <= 0x10ffff ? String.fromCodePoint(point) : match;
});

const clean = html => decode(html.replace(/<[^>]+>/g, ' ')).replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();

const strip = html => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|nav|footer|aside|select|template)\b[\s\S]*?<\/\1>/gi, ' ');

function readCode(text) {
  const head = text
    .replace(/^\s*(?:new code\s+|new\s+)/i, '')
    .split(/\s*(?:[–—:(=|]|\s-\s|\bredeem\b)/i)[0]
    .replace(/\s*\b(?:new!?|copy)\s*$/i, '')
    .replace(/(?<=[A-Z0-9_])New$/, '')
    .trim();
  if (!/^[A-Za-z0-9_]{3,40}!?$/.test(head) || !/[A-Za-z]/.test(head)) return null;
  if (head !== head.toUpperCase() && !head.includes('_')) return null;
  const code = head.toUpperCase();
  return STOP_WORDS.has(code) ? null : code;
}

function readReward(text) {
  const normalized = text.replace(/\b(one|two|three|four|five|six|seven|ten|fifteen)\b/gi, word => NUMBERS[word.toLowerCase()]);
  const match = normalized.match(/(\d[\d,]*)\s*x?\s+((?:(?:free|lucky|normal|style|ability|xp|tournament)\s+)*(?:spins?|yen|gems|potions?|coins?|shells|crystals))/i);
  if (!match) return null;
  const reward = match[2].replace(/\b\w/g, letter => letter.toUpperCase());
  return `${match[1]} ${Number(match[1].replace(/,/g, '')) > 1 ? reward.replace(/(Spin|Potion|Coin)$/, '$1s') : reward}`;
}

function parse(html) {
  const entries = [];
  const prose = [];
  let section = 'neutral';
  let expiredLevel = 7;
  for (const [, tag, inner] of strip(html).matchAll(/<(h[1-6]|p|li|tr)\b[^>]*>([\s\S]*?)(?=<\/\1>|<(?:h[1-6]|p|li|tr)\b)/gi)) {
    const name = tag.toLowerCase();
    const text = clean(inner);
    if (!text) continue;
    if (name[0] === 'h') {
      const level = Number(name[1]);
      if (EXPIRED.test(text)) {
        section = 'expired';
        expiredLevel = level;
      } else if (section !== 'expired' || level <= expiredLevel) {
        section = NEUTRAL.test(text) ? 'neutral' : ACTIVE.test(text) ? 'active' : 'neutral';
      }
      prose.push(text);
      continue;
    }
    if (name === 'p' && text.length < 140 && /codes?\b.*:$|^(expired|inactive|active|working)\b.*codes?/i.test(text)) {
      section = EXPIRED.test(text) ? 'expired' : 'active';
      expiredLevel = 6;
      continue;
    }
    if (name === 'p') prose.push(...text.split(/(?<=[.!?])\s+/));
    if (section === 'neutral') continue;
    let parts = [text];
    if (name === 'tr') parts = [...inner.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)].map(cell => clean(cell[1]));
    if (name !== 'tr' && section === 'expired') parts = text.split(/\s*[|,·]\s*/);
    for (const part of parts) {
      const code = readCode(part);
      if (!code) continue;
      const marked = name !== 'p' || /<(strong|b|code)\b/i.test(inner);
      entries.push({ code, expired: section === 'expired' || EXPIRED.test(text), reward: readReward(text), strong: marked && REWARD_WORDS.test(text) });
      if (name === 'tr') break;
    }
  }
  return { entries, prose };
}

async function scan(source) {
  const response = await fetch(source.api ?? source.url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = source.api ? (await response.json()).parse.text : await response.text();
  const page = parse(html);
  if (!page.entries.length) throw new Error('no codes parsed');
  console.log(`${source.name}: ${page.entries.filter(entry => !entry.expired).length} active`);
  return { ...source, ...page };
}

function collect(pages) {
  const codes = new Map();
  for (const page of pages) {
    for (const entry of page.entries) {
      const item = codes.get(entry.code) ?? { code: entry.code, active: new Map(), expired: new Set() };
      if (entry.expired) item.expired.add(page.name);
      else if (!item.active.has(page.name) || entry.reward) item.active.set(page.name, { page, ...entry });
      codes.set(entry.code, item);
    }
  }
  return [...codes.values()].filter(({ active, expired }) => {
    const hits = [...active.values()];
    const trusted = hits.filter(hit => !hit.page.corroborateOnly);
    return trusted.length > 0 && active.size > expired.size && (active.size >= 2 || trusted.some(hit => hit.strong));
  });
}

function mostCommon(values) {
  const counts = new Map();
  for (const value of values.filter(Boolean)) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function describe(items) {
  const pages = new Set(items.flatMap(item => [...item.active.values()].map(hit => hit.page)));
  const names = items.map(item => item.code);
  const updates = names.flatMap(code => code.match(/^UPDATE_?(\d+)$/)?.[1] ?? []);
  const scored = [...pages].flatMap(page => page.prose.map(sentence => {
    const numbers = [...sentence.matchAll(/update[\s_]*(\d+)/gi)].map(match => match[1]);
    if (sentence.length < 30 || sentence.length > 300) return null;
    if (/redeem|expire|bookmark|check back|level \d+|discord|how to|we['’]ve|follow us/i.test(sentence)) return null;
    if (updates.length && numbers.length && !numbers.some(number => updates.includes(number))) return null;
    let score = 0;
    if (numbers.some(number => updates.includes(number))) score += 3;
    if (/christmas|holiday|festive|halloween|easter|valentine|anniversary|event|milestone/i.test(sentence)) score += 2;
    if (/\b(adds?|added|adding|introduc\w+|rework\w*|returns?|returned|brings?|brought|features?)\b/i.test(sentence)) score += 2;
    if (names.some(code => sentence.toUpperCase().includes(code))) score += 1;
    return score >= 2 ? { sentence, score, source: page.name } : null;
  })).filter(Boolean).sort((a, b) => b.score - a.score);

  const best = scored.filter((entry, index) => scored.findIndex(other => other.sentence === entry.sentence) === index).slice(0, 2);
  const haystack = `${names.join(' ')} ${best.map(entry => entry.sentence).join(' ')}`.replace(/_/g, ' ');
  const kinds = [];
  if (updates.length || /\bupdate \d+/i.test(haystack)) kinds.push(`Game update${updates.length ? ` ${[...new Set(updates)].join(', ')}` : ''}`);
  if (/christmas|holiday|festive|halloween|easter|valentine|anniversary|\bevent\b/i.test(haystack)) kinds.push('Special event');
  if (/\b(likes|visits|members|favs|milestone)\b/i.test(haystack)) kinds.push('Milestone');

  const details = best.length
    ? best.map(entry => `• ${entry.sentence} (${entry.source})`).join('\n')
    : 'No extra event/update description was found.';
  return `**${kinds.join(' + ') || 'Unknown trigger'}**\n${details}`.slice(0, 1024);
}

function localTime(date) {
  const timeZone = 'Europe/Paris';
  const day = new Intl.DateTimeFormat('en-US', { timeZone, month: 'long', day: 'numeric', year: 'numeric' }).format(date);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'short' }).formatToParts(date);
  const part = type => parts.find(entry => entry.type === type).value;
  return `${day} at ${part('hour')}:${part('minute')}:${part('second')} ${part('timeZoneName')}`;
}

function codeCards(items) {
  return items.map(item => {
    const reward = mostCommon([...item.active.values()].map(hit => hit.reward)) ?? 'Reward not listed';
    const icon = /ability/i.test(reward) ? '⚡' : /style/i.test(reward) ? '✨' : '🎁';
    return `${icon} **${reward}**\n\`\`\`\n${item.code}\n\`\`\``;
  }).join('\n');
}

function sourceLines(items) {
  const links = new Map(items.flatMap(item => [...item.active.values()].map(hit => [hit.page.name, hit.page.url])));
  let value = '';
  for (const [name, url] of links) {
    const line = `${value ? ' • ' : ''}[${name}](${url})`;
    if (value.length + line.length > 1024) break;
    value += line;
  }
  return value;
}

async function notify(items, test) {
  const now = new Date();
  const roleId = process.env.DISCORD_ROLE_ID?.trim();
  const ping = /^\d{17,20}$/.test(roleId ?? '');
  if (!ping) console.warn('DISCORD_ROLE_ID is missing or invalid, sending without a ping');
  const count = `${items.length} ${items.length === 1 ? 'code' : 'codes'}`;
  const payload = {
    content: `${ping ? `<@&${roleId}> ` : ''}${test ? '🧪 Test message:' : '🏐'} **${count}** ${test ? 'currently active' : 'just dropped!'}`,
    allowed_mentions: { parse: [], roles: ping ? [roleId] : [] },
    embeds: [{
      title: '🏐 New Volleyball Legends Codes Found',
      color: 0x9B59B6,
      description: codeCards(items),
      fields: [
        { name: '📋 How to redeem', value: 'Shop → Codes → paste → Use Code (Level 15+)' },
        { name: '📅 Update / Event', value: describe(items) },
        { name: '🔗 Sources', value: sourceLines(items) }
      ],
      footer: { text: `Found ${localTime(now)}` },
      timestamp: now.toISOString()
    }]
  };
  if (process.env.DRY_RUN) return console.log(JSON.stringify(payload, null, 2));
  const response = await fetch(process.env.DISCORD_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`Discord webhook returned HTTP ${response.status}`);
}

async function main() {
  if (!process.env.DISCORD_WEBHOOK && !process.env.DRY_RUN) throw new Error('DISCORD_WEBHOOK is not set');
  const seen = new Set(JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')).map(code => code.toUpperCase()));
  const results = await Promise.allSettled(SOURCES.map(scan));
  results.forEach((result, index) => {
    if (result.status === 'rejected') console.error(`${SOURCES[index].name}: ${result.reason.message}`);
  });
  const pages = results.filter(result => result.status === 'fulfilled').map(result => result.value);
  const test = process.env.TEST_MESSAGE === 'true';
  const fresh = collect(pages).filter(item => test || !seen.has(item.code)).slice(0, MAX_CODES);
  if (!fresh.length) return console.log('No new codes.');
  await notify(fresh, test);
  if (process.env.DRY_RUN || test) return;
  fresh.forEach(item => seen.add(item.code));
  fs.writeFileSync(SEEN_FILE, `${JSON.stringify([...seen].sort(), null, 2)}\n`);
  console.log(`Sent ${fresh.length} new code(s).`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
