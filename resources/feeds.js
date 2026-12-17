(async()=>{const get=async u=>{const r=await fetch(u);if(!r.ok)throw Error(r.status);return r.json()};let d;
try{d=await get('https://raw.githubusercontent.com/avs6/avs6.github.io/feeds/feeds.json')}catch{try{d=await get('feeds.json')}catch{return}}
const day=s=>new Date(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
document.querySelectorAll('[data-ch]').forEach(el=>{const l=el.querySelector('.latest');for(const p of (d.posts&&d.posts[el.dataset.ch])||[]){if(!/^https:/.test(p.url))continue;l.querySelector('.none')?.remove();const li=document.createElement('li'),a=document.createElement('a'),t=document.createElement('span');a.href=p.url;a.rel='noopener';a.textContent=p.title;t.textContent=day(p.date);li.append(a,t);l.append(li)}});
const u=document.getElementById('feed-date');if(d.updated&&u)u.textContent=' Last checked '+day(d.updated)+'.'})();
