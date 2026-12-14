// Europe Votes: renders the globe, calendar, election guides and glossary from the JSON files in /data.
(async () => {
const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const [WORLD, cj, gj, kj, E] = await Promise.all(['data/globe.json', 'data/countries.json', 'data/glossary.json', 'data/calendar.json', 'data/elections.json'].map(get));
const C = Object.fromEntries(cj.countries.map(c => [c.id, [c.name, c.leader, c.role, c.party, c.family, c.next, c.guide, c.wikidata]]));
const GL = Object.fromEntries(gj.map(g => [g.id, [g.term, g.text]]));
const cal = kj.map(r => [r.when, r.title, r.stakes, r.text]);
document.getElementById('updated').textContent = cj.meta.updated;
const small = matchMedia('(max-width: 700px)'), touch = matchMedia('(hover: none)');
const useSheet = () => small.matches || touch.matches;
if (touch.matches) document.getElementById('maphint').textContent = 'Swipe to turn the globe, pinch to zoom. Tap a country to see who runs it.';
// Bottom sheet: on phones and touch screens, country details and glossary terms open here instead of in a floating box.
const sheet = document.getElementById('sheet'), sheetB = document.getElementById('sheet-b');
let sheetFrom = null;
function openSheet(html, label) { sheetFrom = document.activeElement; sheetB.innerHTML = html; sheet.setAttribute('aria-label', label); sheet.hidden = false; sheet.scrollTop = 0; }
function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; hi(null); if (sheetFrom && sheetFrom.focus && document.contains(sheetFrom)) sheetFrom.focus({ preventScroll: true }); }
document.getElementById('sheet-x').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
document.addEventListener('click', e => { if (!sheet.hidden && !sheet.contains(e.target) && !e.target.closest('#mapbox,#pick,.term')) closeSheet(); });
sheet.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) closeSheet(); });
const G={EPP:['EPP','var(--epp)','centre-right'],SD:['S&D','var(--sd)','centre-left'],RE:['Renew','var(--renew)','liberal'],ECR:['ECR','var(--ecr)','national conservative'],PFE:['Patriots','var(--pfe)','hard right'],LEFT:['Left','var(--left)','radical left'],GRN:['Greens','var(--green)','green'],NA:['Non-aligned','var(--na)','no European party']};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Where a country's leader comes from, in the spirit of "every number has a source".
const src=c=>`<div class="src">Leader checked daily on ${c[7]?`<a href="https://www.wikidata.org/wiki/${esc(c[7])}" target="_blank" rel="noopener">Wikidata</a>`:'Wikidata'}</div>`;
const box=document.getElementById('mapbox'),tip=document.getElementById('tip'),cv=document.getElementById('globe'),homeBtn=document.getElementById('g-home');
let pinned=null;
function fill(id){const c=C[id],g=G[c[4]];
 tip.innerHTML=`<b>${esc(c[0])}</b>${esc(c[1])}<div class="m">${esc(c[2])} · ${esc(c[3])}</div><div class="m"><span class="dot" style="background:${g[1]}"></span>${esc(g[0])}, ${esc(g[2])}</div>${c[5]?`<div style="margin-top:6px">Next: ${esc(c[5])}</div>`:''}${c[6]?`<a href="#${c[6]}">Election guide</a>`:''}${src(c)}`;}
function place(x,y){const bw=box.clientWidth,tw=tip.offsetWidth,th=tip.offsetHeight;let l=x+16,t=y+16;if(l+tw>bw)l=x-tw-16;if(l<0)l=Math.max(0,bw-tw);if(t+th>box.clientHeight)t=y-th-16;tip.style.left=l+'px';tip.style.top=Math.max(0,t)+'px';}
// Canvas coordinates to coordinates inside the map box
const off=()=>{const c=cv.getBoundingClientRect(),b=box.getBoundingClientRect();return[c.left-b.left,c.top-b.top];};
function at(id){const p=globe.at(id);if(!p)return null;const o=off();return[p[0]+o[0],p[1]+o[1]];}
function hi(id){globe.highlight(id);}
function show(id,x,y){fill(id);hi(id);tip.classList.add('show');place(x,y);}
function hide(){if(pinned)return;tip.classList.remove('show','pin');hi(null);}
function pin(id){const p=at(id);if(!p)return;pinned=id;show(id,p[0],p[1]);tip.classList.add('pin');}
function countrySheet(id){const c=C[id],g=G[c[4]];hi(id);
 openSheet(`<h3>${esc(c[0])}</h3><p><b>${esc(c[1])}</b></p><p class="m">${esc(c[2])} · ${esc(c[3])}</p><p class="m"><span class="dot" style="background:${g[1]}"></span>${term(`[[${GK[c[4]]}|${esc(g[0])}]]`)}, ${esc(g[2])}</p>${c[5]?`<p>Next: ${esc(c[5])}</p>`:''}${c[6]?`<a class="go" href="#${c[6]}">Election guide</a>`:''}${src(c)}`, c[0]);}
const globe=makeGlobe(cv,WORLD,{
 starred:Object.keys(C).filter(id=>C[id][5]),
 onHover(id,x,y){if(pinned)return;if(!id)return hide();const o=off();show(id,x+o[0],y+o[1]);},
 onPick(id,x,y){if(id&&useSheet())return countrySheet(id);if(!id){pinned=null;return hide();}pinned=id;const o=off();show(id,x+o[0],y+o[1]);tip.classList.add('pin');},
 // Keep a pinned card next to its country while the globe turns; drop it once the country goes round the back.
 onView(){if(!pinned)return;const p=at(pinned);if(p)place(p[0],p[1]);else{pinned=null;hide();}},
 onMoved(home){homeBtn.hidden=home;}
});
document.getElementById('g-in').addEventListener('click',()=>globe.zoomBy(1.5));
document.getElementById('g-out').addEventListener('click',()=>globe.zoomBy(1/1.5));
homeBtn.addEventListener('click',()=>{pinned=null;hide();globe.home();});
cv.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=null;hide();}});
document.addEventListener('click',e=>{if(pinned&&!box.contains(e.target)&&!e.target.closest('#pick')){pinned=null;hide();}});
const pick=document.getElementById('pick');
pick.insertAdjacentHTML('beforeend',Object.entries(C).sort((a,b)=>a[1][0].localeCompare(b[1][0])).map(([id,c])=>`<option value="${id}">${esc(c[0])}</option>`).join(''));
// Picking a country turns the globe to it.
pick.addEventListener('change',()=>{const id=pick.value;if(!id)return;if(useSheet()){countrySheet(id);globe.flyTo(id);return;}pinned=null;hide();globe.flyTo(id,()=>pin(id));});

const lv=n=>`<span class="lvl" aria-label="${['','Low','Medium','High'][n]} stakes for Europe">${[1,2,3].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</span>`;
const GK={EPP:'epp',SD:'sd',RE:'renew',ECR:'ecr',PFE:'pfe',LEFT:'left',GRN:'greens',NA:'na'};
const term=s=>s.replace(/\[\[(\w+)\|([^\]]+)\]\]/g,(m,k,t)=>GL[k]?`<button type="button" class="term" data-g="${k}">${t}</button>`:t);
const T=s=>term(esc(s));
document.getElementById('cal').innerHTML=cal.map(r=>`<details class="r"><summary><span class="d">${esc(r[0])}</span><span class="t">${esc(r[1])}</span>${lv(r[2])}</summary><p>${T(r[3])}</p></details>`).join('');

const tabs=document.getElementById('tabs'),guide=document.getElementById('guide'),keys=Object.keys(E);
tabs.innerHTML=keys.map(k=>`<button role="tab" id="tab-${k}" aria-selected="false" data-k="${k}">${E[k].name}</button>`).join('');
function open(k){const e=E[k];if(!e)return;
 tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',b.dataset.k===k));
 const max=e.polls[0][1];
 guide.innerHTML=`<div class="el"><div>
  <h3 style="font-size:30px">${esc(e.title)}</h3><p class="lead">${T(e.lead)}</p>
  <div class="facts">${e.facts.map(f=>`<div><span>${esc(f[0])}</span> ${T(f[1])}</div>`).join('')}</div>
  <div class="bars">${e.polls.map((p,i)=>`<div class="bar${i?'':' top'}"><div class="n" title="${esc(p[0])}">${esc(p[0])}</div><div class="tr"><i style="width:${p[1]/max*100}%"></i></div><div class="v">${e.seats?p[1]:p[1].toFixed(1)+'%'}</div></div>`).join('')}</div>
  <p class="src">${term(e.src)}</p>
 </div><div>
  <h3>What’s at stake for Europe</h3>
  ${e.stakes.map(s=>`<details class="s"><summary>${esc(s[0])} ${lv(s[1])}</summary><p>${T(s[2])}</p></details>`).join('')}
  <details class="more"><summary>What could happen</summary>${e.scen.map(s=>`<p><b>${esc(s[0])}.</b> <span style="color:var(--soft)">${T(s[1])}</span></p>`).join('')}</details>
  <p class="src">Draft editorial assessment; ratings are a judgement, not data.</p>
 </div></div>`;}
tabs.addEventListener('click',e=>{const b=e.target.closest('button');if(b){history.replaceState(null,'','#'+b.dataset.k);open(b.dataset.k);}});
tabs.addEventListener('keydown',e=>{if(!/Arrow(Left|Right)/.test(e.key))return;const i=keys.indexOf(document.activeElement.dataset.k);if(i<0)return;const n=keys.at((i+(e.key==='ArrowRight'?1:-1))%keys.length);document.getElementById('tab-'+n).focus();open(n);});

// Europe's table: families sorted from left to right, as they sit in the European Parliament.
// Non-aligned leaders have no place on that scale, so they stand apart at the end.
const order=['LEFT','SD','GRN','RE','EPP','ECR','PFE'],cnt={};Object.values(C).forEach(c=>cnt[c[4]]=(cnt[c[4]]||0)+1);
const lr=order.filter(k=>cnt[k]),onScale=lr.reduce((s,k)=>s+cnt[k],0);
const seg=k=>`<button type="button" class="term seg${k==='RE'?' dk':''}" data-g="${GK[k]}" style="flex:${cnt[k]};background:${G[k][1]}" aria-label="${esc(G[k][0])}, ${esc(G[k][2])}: ${cnt[k]}">${cnt[k]}</button>`;
document.getElementById('seats').innerHTML=`<div style="flex:${onScale}"><div class="seats">${lr.map(seg).join('')}</div><div class="axis"><span>← ${term('[[leftwing|Left]]')}</span><i></i><span>${term('[[rightwing|Right]]')} →</span></div></div>`
 +(cnt.NA?`<div style="flex:${cnt.NA}"><div class="seats">${seg('NA')}</div><div class="axis na">${term('[[na|No family]]')}</div></div>`:'');
document.getElementById('legend').innerHTML=[...lr,...(cnt.NA?['NA']:[])].map(k=>`<span><span class="dot" style="background:${G[k][1]}"></span>${term(`[[${GK[k]}|${esc(G[k][0])}]]`)}, ${esc(G[k][2])}</span>`).join('');
document.querySelector('#council tbody').innerHTML=Object.values(C).sort((a,b)=>a[0].localeCompare(b[0])).map(c=>`<tr><td>${esc(c[0])}</td><td>${esc(c[1])}</td><td>${esc(c[3])}</td><td><span class="dot" style="background:${G[c[4]][1]}"></span>${esc(G[c[4]][0])}</td></tr>`).join('');

const gl=document.getElementById('gl');let glPin=null;
function glShow(b){const g=GL[b.dataset.g];if(!g)return;document.querySelectorAll('.term.on').forEach(x=>x.classList.remove('on'));b.classList.add('on');
 gl.innerHTML=`<b>${esc(g[0])}</b>${esc(g[1])}`;gl.classList.add('show');
 const r=b.getBoundingClientRect(),w=gl.offsetWidth,h=gl.offsetHeight;let l=r.left+scrollX;l=Math.max(scrollX+16,Math.min(l,scrollX+document.documentElement.clientWidth-w-16));
 let t=r.bottom+scrollY+8;if(r.bottom+h+16>innerHeight&&r.top>h+16)t=r.top+scrollY-h-8;gl.style.left=l+'px';gl.style.top=t+'px';}
function glHide(){gl.classList.remove('show');document.querySelectorAll('.term.on').forEach(x=>x.classList.remove('on'));glPin=null;}
document.addEventListener('mouseover',e=>{if(useSheet())return;const b=e.target.closest?.('.term');if(b&&!glPin)glShow(b);});
document.addEventListener('mouseout',e=>{const b=e.target.closest?.('.term');if(b&&!glPin&&!b.contains(e.relatedTarget))glHide();});
document.addEventListener('click',e=>{const b=e.target.closest?.('.term');if(b){e.preventDefault();e.stopPropagation();if(useSheet()){glHide();const g=GL[b.dataset.g];if(g)openSheet(`<h3>${esc(g[0])}</h3><p>${esc(g[1])}</p>`,g[0]);return;}if(glPin===b)return glHide();glShow(b);glPin=b;}else if(glPin)glHide();},true);
document.addEventListener('focusin',e=>{const b=e.target.closest?.('.term');if(b&&!useSheet()&&!sheet.contains(b))glShow(b);});
document.addEventListener('focusout',e=>{if(e.target.closest?.('.term')&&!glPin)glHide();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')glHide();});
addEventListener('scroll',()=>{if(gl.classList.contains('show')&&!glPin)glHide();},{passive:true});
document.getElementById('gloss').innerHTML=Object.values(GL).sort((a,b)=>a[0].localeCompare(b[0])).map(g=>`<dt>${esc(g[0])}</dt><dd>${esc(g[1])}</dd>`).join('');
// Tabs: one view at a time instead of one long page. The address (#coming-up, #france …) says which view
// is open, so links, the back button and bookmarks all work.
const top=document.getElementById('top'),views=[...document.querySelectorAll('.view')];
const navH=()=>document.documentElement.style.setProperty('--nav-h',top.offsetHeight+'px');
new ResizeObserver(navH).observe(top);navH();
const viewOf=h=>E[h]?'elections':h==='how'?'table':views.some(v=>v.id===h)?h:'europe';
const names={europe:'',['coming-up']:'Coming up',elections:'Election guides',table:'Europe’s table',glossary:'Glossary'};
function route(e){const h=location.hash.slice(1),v=viewOf(h);
 views.forEach(x=>x.hidden=x.id!==v);document.body.dataset.view=v;
 document.querySelectorAll('nav a[href^="#"]').forEach(a=>a.setAttribute('aria-current',a.getAttribute('href')==='#'+v));
 document.title=(names[v]?names[v]+' · ':'')+'Europe Votes';
 glHide();if(v!=='europe'){pinned=null;hide();}
 if(E[h])open(h);
 if(h==='how')document.getElementById('how').scrollIntoView();else scrollTo(0,0);
 // After a click on a tab, move keyboard and screen-reader focus to the new view's heading.
 if(e&&v!=='europe')document.querySelector('#'+v+' h2')?.focus({preventScroll:true});}
open('france');window.addEventListener('hashchange',route);route();
})().catch(err => {
  console.error(err);
  const p = document.createElement('p');
  p.className = 'band';
  p.textContent = 'The election data could not be loaded. Please reload the page.';
  document.body.prepend(p);
});
