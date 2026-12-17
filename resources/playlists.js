(()=>{const K='ai-infra-watched',q=document.getElementById('vq'),c=document.getElementById('vcount'),items=[...document.querySelectorAll('.vid')],n=items.length;
let seen=new Set;try{seen=new Set(JSON.parse(localStorage.getItem(K)||'[]'))}catch{}
const boxes=items.map(i=>i.querySelector('input')),text=items.map(i=>(i.textContent+' '+i.closest('.vgroup').querySelector('h2').textContent).toLowerCase());
function draw(){const s=q.value.trim().toLowerCase();let shown=0;items.forEach((i,k)=>{const ok=text[k].includes(s);i.hidden=!ok;shown+=ok});
document.querySelectorAll('.vgroup').forEach(g=>g.hidden=!g.querySelector('.vid:not([hidden])'));
const w=boxes.filter(b=>b.checked).length;c.textContent=s?(shown?shown+' of '+n+' videos match':'No videos match. Try a shorter word.'):n+' videos, '+w+' watched'}
boxes.forEach(b=>{b.checked=seen.has(b.dataset.v);b.addEventListener('change',()=>{b.checked?seen.add(b.dataset.v):seen.delete(b.dataset.v);try{localStorage.setItem(K,JSON.stringify([...seen]))}catch{}draw()})});
q.addEventListener('input',draw);draw()})();
