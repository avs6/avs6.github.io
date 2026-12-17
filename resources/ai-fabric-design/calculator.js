/* Explicit uniform-speed Clos constructions. No hardware SKU compatibility implied. */
(function (root) {
  'use strict';
  const need = (ok, message) => { if (!ok) throw new Error(message); };
  const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  function plan({ endpoints: E, k, ratio = 1, tiers = 0, leafGroups = 1, corePolicy = 'compact' }) {
    need(integer(E, 1, 2000000), 'Endpoints per network must be an integer from 1 to 2,000,000.');
    need(integer(k, 4, 1024) && k % 2 === 0, 'Logical radix must be an even integer from 4 to 1,024.');
    need(Number.isFinite(ratio) && ratio >= 1 && ratio <= 100, 'Oversubscription must be between 1 and 100.');
    need([0, 2, 3].includes(tiers), 'Choose auto, two tiers or three tiers.');
    need(['compact', 'canonical'].includes(corePolicy), 'Unknown core construction.');
    need(integer(leafGroups, 1, k) && E % leafGroups === 0, 'Equal rail-aligned groups require endpoints divisible by rail count; rail count must not exceed radix.');
    const h = k / 2, d = Math.floor(k * ratio / (ratio + 1)), u = k - d;
    const perGroup = E / leafGroups;
    const leaves = Math.ceil(perGroup / d) * leafGroups;
    const leafLoads = [];
    if (Math.floor(perGroup / d)) leafLoads.push([d + u, Math.floor(perGroup / d) * leafGroups]);
    if (perGroup % d) leafLoads.push([perGroup % d + u, leafGroups]);
    let q = 0;
    for (let x = Math.min(u, Math.floor(k / leaves)); x >= 1; x--) if (u % x === 0) { q = x; break; }
    if (tiers === 2 || (tiers === 0 && q)) {
      need(q > 0, 'Two tiers fail leaf-to-spine degree constraints. Add radix, change rail partitioning or use three tiers.');
      const spines = u / q;
      return { tiers: 2, d, u, leaves, spines, q, cores: 0, pods: 1,
        hostLinks: E, l1: leaves * u, l2: 0, growth: Math.floor(k / q) * d,
        hops: 3, spinePortsUsed: leaves * q, actualRatio: d / u,
        portLoads: [...leafLoads, [leaves * q, spines]] };
    }
    // Each pod contains <= h leaves and u aggregation switches. Each leaf has
    // one link to each aggregation; each aggregation reserves h ports upward.
    const pods = Math.ceil(leaves / h);
    need(pods <= k, 'Three-tier construction exceeds its maximum pod count.');
    let c = h;
    if (corePolicy === 'compact') {
      c = 0;
      for (let x = 1; x <= h; x++) if (h % x === 0 && pods * (h / x) <= k) { c = x; break; }
    }
    need(c > 0, 'No integer core-group construction fits.');
    const coreQ = h / c, spines = pods * u, cores = u * c;
    const aggLoads = [];
    const fullPods = Math.floor(leaves / h), lastLeaves = leaves % h;
    if (fullPods) aggLoads.push([h + h, fullPods * u]);
    if (lastLeaves) aggLoads.push([lastLeaves + h, u]);
    return { tiers: 3, d, u, leaves, spines, q: 1, cores, pods,
      hostLinks: E, l1: leaves * u, l2: pods * u * h,
      growth: Math.floor(k / coreQ) * h * d, hops: 5, actualRatio: d / u,
      coreGroups: u, coresPerGroup: c, coreQ, corePortsUsed: pods * coreQ,
      portLoads: [...leafLoads, ...aggLoads, [pods * coreQ, cores]] };
  }
  function totals(p, copies = 1) {
    need(integer(copies, 1, 1024), 'Network copies must be a positive integer no greater than 1,024.');
    return { switches: (p.leaves + p.spines + p.cores) * copies,
      links: (p.hostLinks + p.l1 + p.l2) * copies,
      switchPorts: (p.hostLinks + 2 * p.l1 + 2 * p.l2) * copies,
      opticalEnds: 2 * (p.hostLinks + p.l1 + p.l2) * copies };
  }
  const api = { plan, totals };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIFabricMath = api;
})(typeof window === 'undefined' ? {} : window);

/* Constructive workbook UI, shared by both editions. */
(() => {
  'use strict';
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=x=>x.toLocaleString('en-US',{maximumFractionDigits:3});
  const fields=[['gpus','GPUs',576],['ports','Endpoint links / GPU / plane',1],['planes','Replicated planes',2],['cages','Physical switch cages',64],['breakout','Logical links per cage',2],['cageSpeed','Cage rate (Gb/s)',800],['speed','Logical port rate (Gb/s)',400],['ratio','Target leaf oversubscription',1],['rails','Equal rails per plane',4],['railMode','Rail construction',0,[[0,'Flat attachment; shared leaves'],[1,'Rail-aligned leaves; shared upper tiers'],[2,'Independent rail fabrics']]],['tiers','Tier construction',0,[[0,'Auto'],[2,'Two tiers'],[3,'Three tiers']]],['corePolicy','Three-tier core policy','compact',[['compact','Compact integer bundles'],['canonical','Canonical fixed groups']]]];
  document.querySelectorAll('[data-calc="fabric-reviewed"]').forEach(el=>{
    el.innerHTML='<p class="hint">Uniform-speed switches; equally sized rails; explicit endpoint attachment in every plane. Enter only hardware modes confirmed in the SKU documentation.</p><div class="filter-row">'+[['flat','576 · flat / two planes'],['aligned','576 · aligned rails'],['isolated','576 · independent rails'],['partial','3,072 · partial three-tier'],['large','32,768 · three-tier']].map(([v,t])=>`<button type="button" data-case="${v}">${t}</button>`).join('')+'</div><div class="calc-grid">'+fields.map(([key,label,value,options])=>`<label>${esc(label)}${options?`<select data-f="${key}">${options.map(([v,t])=>`<option value="${v}"${v===value?' selected':''}>${esc(t)}</option>`).join('')}</select>`:`<input data-f="${key}" type="number" step="any" value="${value}">`}</label>`).join('')+'</div><button type="button" data-reviewed-run class="run">Calculate</button><div class="out" aria-live="polite"></div>';
    function run(){
      const out=el.querySelector('.out');
      try{
        const v=Object.fromEntries([...el.querySelectorAll('[data-f]')].map(x=>[x.dataset.f,x.dataset.f==='corePolicy'?x.value:Number(x.value)]));
        const valid=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
        if(!valid(v.gpus,1,2000000)||!valid(v.ports,1,32)||!valid(v.planes,1,64)||!valid(v.rails,1,1024)||!valid(v.cages,1,1024)||!valid(v.breakout,1,16))throw Error('GPU, link, plane, rail, cage and breakout counts must be positive integers within the supported range.');
        if(!Number.isFinite(v.speed)||!Number.isFinite(v.cageSpeed)||v.speed<=0||v.cageSpeed<=0||v.breakout*v.speed>v.cageSpeed)throw Error('Positive port rates must conserve cage bandwidth: breakout × logical rate ≤ cage rate.');
        const E=v.gpus*v.ports,k=v.cages*v.breakout;
        if(v.railMode!==0&&E%v.rails!==0)throw Error('Equal rails require endpoint links per plane divisible by rail count.');
        const rails=v.railMode===2?v.rails:1,copies=v.planes*rails;
        const p=window.AIFabricMath.plan({endpoints:E/rails,k,ratio:v.ratio,tiers:v.tiers,leafGroups:v.railMode===1?v.rails:1,corePolicy:v.corePolicy});
        const t=window.AIFabricMath.totals(p,copies),available=(p.leaves+p.spines+p.cores)*k*copies;
        const rows=[['Logical radix / port speed',`${k} / ${fmt(v.speed)} Gb/s`],['Endpoint links in each complete plane',fmt(E)],['Independent network copies (rails × planes when isolated)',copies],['One network: endpoints',p.hostLinks],['Leaf down / up; actual ratio',`${p.d} / ${p.u}; ${fmt(p.actualRatio)}:1`],['One network: leaves / spines or aggregations / cores',`${p.leaves} / ${p.spines} / ${p.cores}`],...(p.tiers===2?[['Leaf–spine pair multiplicity q',p.q],['Each spine: ports used / radix',`${p.spinePortsUsed} / ${k}`]]:[['Pods / core groups / cores per group',`${p.pods} / ${p.coreGroups} / ${p.coresPerGroup}`],['Aggregation–core pair multiplicity q_c',p.coreQ],['Each core: ports used / radix',`${p.corePortsUsed} / ${k}`]]),['All networks: host / leaf–spine / spine–core links',`${fmt(p.hostLinks*copies)} / ${fmt(p.l1*copies)} / ${fmt(p.l2*copies)}`],['All networks: switch logical ports used / available',`${fmt(t.switchPorts)} / ${fmt(available)}`],['Switch-port occupancy (not workload efficiency)',fmt(100*t.switchPorts/available)+'%'],['Leaf endpoint-slot fill',fmt(100*p.hostLinks/(p.leaves*p.d))+'%'],['One network: raw endpoint ceiling at fixed bundles',fmt(p.growth)],['Half-endpoint injection rate (not measured bisection)',fmt(E/2*v.speed*v.planes/1000)+' Tb/s'],['Nominal attachment retained after one plane fails',v.planes>1?fmt(100*(v.planes-1)/v.planes)+'% (conditional on recovery support)':'0% for affected attachment']];
        out.innerHTML='<div class="kpis">'+[[fmt(t.switches),'switches across all networks'],[p.tiers+' tiers','per independent network'],[fmt(t.links),'links counted once'],[fmt(t.opticalEnds),'ends if all links are optical']].map(([v,l])=>`<div class="kpi"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')+'</div><div class="table-wrap" tabindex="0"><table><tr><th>Audit item</th><th>Constructed result</th></tr>'+rows.map(([a,b])=>`<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')+'</table></div><p class="hint">Logical degree checks passed for this uniform construction. SKU breakout, optics, cabling, routing, transport, workload behavior and failure recovery require separate validation. Partial pods reserve aggregation uplinks; growth figures precede rail/rack packing constraints.</p>';
      }catch(e){out.innerHTML=`<p class="err">${esc(e.message)}</p>`;}
    }
    el.querySelector('[data-reviewed-run]').addEventListener('click',run);el.addEventListener('change',run);
    el.addEventListener('click',e=>{
      const b=e.target.closest('[data-case]');if(!b)return;
      const v={gpus:576,ports:1,planes:2,cages:64,breakout:2,cageSpeed:800,speed:400,ratio:1,rails:4,railMode:0,tiers:2,corePolicy:'compact'};
      if(b.dataset.case==='aligned')v.railMode=1;if(b.dataset.case==='isolated')v.railMode=2;
      if(['partial','large'].includes(b.dataset.case))Object.assign(v,{gpus:b.dataset.case==='partial'?3072:32768,planes:1,cages:64,breakout:1,cageSpeed:400,tiers:3});
      Object.entries(v).forEach(([k,value])=>{el.querySelector(`[data-f="${k}"]`).value=value;});run();
    });run();
  });
})();
