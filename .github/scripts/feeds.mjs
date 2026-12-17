// Reads each channel's public feed and writes its two newest posts to out/feeds.json.
// If a feed fails, the last saved posts for that channel are kept.
import fs from 'node:fs';
const channels = JSON.parse(fs.readFileSync(new URL('./channels.json', import.meta.url)));
const previous = await fetch('https://raw.githubusercontent.com/avs6/avs6.github.io/feeds/feeds.json')
  .then(r => (r.ok ? r.json() : null)).catch(() => null);
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();
const pick = (s, re) => decode((s.match(re) || [, ''])[1]);
async function read(c) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(c.feed, { headers: { 'user-agent': 'portfolio-feed-reader' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const xml = await r.text();
      const posts = (xml.match(/<(entry|item)>[\s\S]*?<\/\1>/g) || []).map(e => ({
        title: pick(e, /<title[^>]*>([\s\S]*?)<\/title>/).slice(0, 160),
        url: pick(e, /<link[^>]*href="([^"]+)"/) || pick(e, /<link>([\s\S]*?)<\/link>/),
        date: new Date(pick(e, /<(?:published|pubDate)>([\s\S]*?)<\//)).toISOString().slice(0, 10),
      })).filter(p => p.title && p.url.startsWith('https://')).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
      if (!posts.length) throw Error('no posts');
      return posts;
    } catch (e) {
      if (attempt < 2) { await new Promise(z => setTimeout(z, 4000)); continue; }
      console.log(`${c.id}: ${e.message}`);
      return null;
    }
  }
}
const posts = {}; let fresh = 0;
for (const c of channels) {
  const p = await read(c);
  if (p) fresh++;
  posts[c.id] = p || previous?.posts?.[c.id] || [];
}
console.log(`${fresh} of ${channels.length} feeds read`);
if (!fresh) process.exit(1);
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync('out/feeds.json', JSON.stringify({ updated: new Date().toISOString(), posts }));
