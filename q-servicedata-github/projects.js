/* Home, Projects, Customers and Documents tabs: search, project dashboard, add/edit form, Machine List import, documents.
   Storage: db projects/<KEY> {project,customer,created,machines:{<SERIALKEY>:{serial,alias,model,bp,location,plant,resin,delivery,labor,warranty (parts),weight,cycle,
                                 pstart,pend (Proact),astart,aend (Advantage Plus),removed?}}}
            db customers/<CKEY> {name,bp,address,country,phone,email,website,tax,aka,notes,contacts:[{name,role,phone,email}],plants:[{name,also,bp,address,contact,phone,email,notes}]}
                              A plant's equipment is found by the machine's own plant name, or by one of the other names in `also` (comma between them).
            db files/<id>     {project:<KEY>|'',customer:<CKEY>|'',serial,section,name,at,drive,url,folder,thumb?,asset?}; the file is in Google Drive, or in assets until
                              the admin's app moves it. thumb is a small preview in assets, because the page cannot show pictures from Drive.
   A project belongs to the customer whose key matches ckey(project.customer), so a customer exists as soon as a project names it. */
{
const app=document.getElementById('app'),$=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/Đ/g,'D').replace(/[^A-Z0-9]/g,'');
const p2=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const ahead=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const day=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?new Date(+m[1],m[2]-1,+m[3]):null};
const show=s=>{const d=day(s);return d?d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'NA'};
const SOON=90,plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const ST={active:['Under warranty','var(--ok)'],soon:[`Ending within ${SOON} days`,'#f2a600'],expired:['Expired','var(--bad)'],none:['No warranty date','var(--mute)']};
function status(s){const d=day(s);if(!d)return'none';const n=Math.round((d-day(ahead(0)))/864e5);return n<0?'expired':n<=SOON?'soon':'active'}
/* Service contracts, each with a start and an expiry date */
const SVC=[['proact','Proact','pstart','pend'],['adv','Advantage Plus','astart','aend']],SCT={active:['Active','var(--ok)'],soon:[`Ending within ${SOON} days`,'#f2a600'],expired:['Expired','var(--bad)'],later:['Not started','var(--mute)'],none:['No contract','var(--mute)']};
const svcStatus=(s,e)=>!day(s)&&!day(e)?'none':day(e)&&status(e)==='expired'?'expired':day(s)&&day(s)>day(ahead(0))?'later':day(e)?status(e):'active';
/* Every document type; a file can belong to a project or a customer */
const DSEC=[['report','Service reports'],['quote','Quotations'],['contract','Contracts and templates'],['picture','Pictures'],['nameplate','Nameplate'],['general','General documents'],['other','Other documents'],['logo','Customer logo']];
const CSEC=[['contract','Contracts and templates'],['general','General documents']];
/* Names in other scripts (Thai, Chinese) keep a usable id */
const rawKey=n=>{n=String(n??'').trim();return clean(n).slice(0,120)||(n?'U_'+[...n].slice(0,24).map(c=>c.codePointAt(0).toString(16)).join('_'):'')};
/* Other names of a customer lead to the same record, so a merged customer does not come back from an import, the master file or a folder */
let aka=new Map();const ckey=n=>{const k=rawKey(n);return aka.get(k)||k};
const akaList=c=>String(c?.aka||'').split(/[;\n]/).map(x=>x.trim()).filter(Boolean);
const setAka=()=>{const m=new Map();for(const[k,c]of customers)for(const n of akaList(c)){const a=rawKey(n);if(a&&a!==k&&!customers.has(a)&&!m.has(a))m.set(a,k)}aka=m};
const SEC=[['report','Service reports'],['quote','Quotations'],['picture','Pictures'],['other','Other documents']];

/* ---------- layout ---------- */

app.querySelector('.top').insertAdjacentHTML('afterend','<main id="q-out"></main>');const side=$('q-side');
const out=$('q-out');
const group=v=>['main','docs','report'].includes(v)?v:['chome','customer','cform'].includes(v)?'customers':'projects',START={main:'main',projects:'home',customers:'chome',docs:'docs',report:'report'},mem={};
const keep=()=>{const{view,key,hit,q,miss,hk}=V;mem[group(view)]={view,key,hit,q,miss,hk}};
function mark(t){app.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));slide()}
const unsel=()=>{V.sel.eq.clear();V.sel.doc.clear();V.askdel=false};
function tab(t){mark(t);if(group(V.view)!==t){keep();unsel();Object.assign(V,{note:'',bad:false,q:'',miss:'',hit:'',key:'',view:START[t]},mem[t]);if(['project','customer'].includes(V.view))Object.assign(V,{view:START[t],key:'',hit:''});t0=Date.now();draw()}scrollTo(0,0)}
app.querySelector('.q-tabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset.tab;if(V.sn){V.sn=null;box.close()}/* the open tab again: back from a project or customer to the list */if(group(V.view)===t&&['project','customer'].includes(V.view))go(START[t],{q:V.q});else tab(t)};
for(const t of['dragover','drop'])addEventListener(t,e=>e.preventDefault());

/* ---------- state ---------- */
const V={view:'main',hk:'p',m:{},dt:'',rows:0,flt:{},pf:{},cf:{},df:{},fopen:false,sort:{},sel:{eq:new Set(),doc:new Set()},askdel:false,sn:null,psec:'report',dir:null,key:'',hit:'',q:'',miss:'',note:'',bad:false,sec:'report',csec:'contract',serial:''};
let db=null,assets=null,saver=null,admin=false,lap={text:'',bad:false,gone:null,keep:false,seen:'',halt:false},projects=new Map(),customers=new Map(),files=[],ready=false,cready=false,fready=false,down='',form=null,cform=null,imp=null,busy=false;
const sample={key:'SAMPLE',project:'P-20115',customer:'Sample Packaging Ltd.',sample:true,machines:[['SN-61220','Preform system, 72 cavity',-520,-155,210],['SN-61221','Preform system, 72 cavity',-505,-140,60],['SN-61304','Closure system, 48 cavity',-190,175,540],['SN-55102','Closure system, 48 cavity',-1400,-1035,-670]].map(([serial,model,a,b,c],i)=>({serial,model,alias:'PET '+(i+1),bp:'100200',resin:i<2?'PET':'HDPE',plant:i<2?'Plant 1':'Plant 2',location:'Sample City',weight:i<2?'24.5':'2.1',cycle:i<2?'8.2':'3.4',delivery:ahead(a),labor:ahead(b),warranty:ahead(c),...(i<2?{pstart:ahead(-200),pend:ahead(165)}:{}),...(i%2?{}:{astart:ahead(-300),aend:ahead(65)})}))};
const sampleFiles=[['report','SN-61220 service visit.pdf'],['report','SN-61221 preventive maintenance.pdf'],['quote','SN-61220 spare parts quotation.pdf'],['picture','SN-61220 mold face before cleaning.jpg'],['picture','SN-61220 mold face after cleaning.jpg'],['nameplate','SN-61220 nameplate.jpg']].map(([section,name])=>({section,name,serial:name.slice(0,8),at:ahead(-40)}));
const sampleCust={key:'_',name:sample.customer,sample:true,address:'1 Example Road, Sample Industrial Park',phone:'',email:'office@example.com',website:'',tax:'',notes:'',contacts:[{name:'Sample contact A',role:'Plant manager',phone:'',email:'a@example.com'},{name:'Sample contact B',role:'Purchasing',phone:'',email:'b@example.com'}],plants:[{name:'Plant 1',also:'',bp:'',address:'1 Example Road, Sample Industrial Park',contact:'Sample contact A',phone:'',email:'a@example.com',notes:''}],projects:[sample]};
const sampleCFiles=[['contract','Service contract template.pdf'],['picture','Factory layout.jpg'],['general','Site safety rules.pdf']].map(([section,name])=>({section,name,at:ahead(-60)}));
const CF=['name','bp','address','country','phone','email','website','tax','aka','notes'],KF=['name','role','phone','email'],PF=['name','also','bp','address','contact','phone','email','notes'];
const plantRows=a=>(Array.isArray(a)?a:[]).slice(0,40).map(x=>Object.fromEntries(PF.map(k=>[k,String(x?.[k]??'').trim().slice(0,k==='notes'?1000:k==='address'?400:120)]))).filter(x=>clean(x.name));
const cshape=(key,d)=>({key,...Object.fromEntries(CF.map(k=>[k,String(d[k]||'')])),contacts:(Array.isArray(d.contacts)?d.contacts:[]).map(c=>Object.fromEntries(KF.map(k=>[k,String(c?.[k]||'')]))),plants:plantRows(d.plants),projects:[]});
function allCust(){setAka();const m=new Map([...customers].map(([k,c])=>[k,{...c,saved:true,projects:[]}]));for(const p of projects.values()){const k=ckey(p.customer);if(!k)continue;if(!m.has(k))m.set(k,cshape(k,{name:p.customer}));m.get(k).projects.push(p)}return m}
const bpOf=c=>c.bp||[...new Set(c.projects.flatMap(p=>p.machines.map(m=>String(m.bp||'').trim())).filter(Boolean))].sort().join(', ');
/* One entry for each plant: the saved details and the machines there. The last one, without a name, holds what has no plant yet */
function plantsOf(c){const m=new Map(),alt=new Map();for(const x of c.plants||[]){const k=clean(x.name);if(m.has(k))continue;m.set(k,{...x,key:k,saved:true,own:false,rows:[]})}
 for(const x of m.values())for(const n of x.also.split(',')){const k=clean(n);if(k&&!m.has(k)&&!alt.has(k))alt.set(k,x.key)}
 /* A project without equipment that has the company name of a plant belongs to that plant */
 const firm=p=>{const k=rawKey(p.project);return k.length>9&&[...m.values()].find(x=>x.address&&rawKey(x.address).startsWith(k))?.name||''};
 const rest={key:'',name:'',rows:[]};for(const p of c.projects)for(const e of p.machines.length?p.machines:[null]){const n=String(e?e.plant||'':firm(p)).trim(),k0=clean(n),k=alt.get(k0)||k0;if(!k){rest.rows.push([p,e]);continue}if(!m.has(k))m.set(k,{...Object.fromEntries(PF.map(f=>[f,''])),name:n,key:k,rows:[]});const o=m.get(k);if(k0===k)o.own=true;o.rows.push([p,e])}
 const l=[...m.values()].sort((a,b)=>b.rows.length-a.rows.length||a.name.localeCompare(b.name));l.rest=rest;return l}
const plantBp=x=>x.bp||[...new Set(x.rows.map(r=>String(r[1]?.bp||'').trim()).filter(Boolean))].sort().join(', ');
const customer=k=>k==='_'?sampleCust:allCust().get(k);
const cdocs=k=>k==='_'?sampleCFiles:files.filter(f=>f.customer===k);
const custLink=p=>p.customer?`<button type="button" class="q-link" data-cust="${p.sample?'_':esc(ckey(p.customer))}">${esc(p.sample?p.customer:customers.get(ckey(p.customer))?.name||p.customer)}</button>`:'NA';
const project=k=>k==='SAMPLE'?sample:projects.get(k);
/* Thousands of files can be linked, so they are grouped once per change */
let idxFor=null,idx=new Map();
const docsOf=k=>{if(k==='SAMPLE')return sampleFiles;if(idxFor!==files){idx=new Map();for(const f of files)if(f.project){if(!idx.has(f.project))idx.set(f.project,[]);idx.get(f.project).push(f)}idxFor=files}return idx.get(k)||[]};
const ownerOf=s=>{const c=clean(s);for(const p of projects.values())if(p.machines.some(m=>clean(m.serial)===c))return p};
const say=(t,bad)=>{V.note=t;V.bad=!!bad};
function go(view,o={}){if(view!==V.view)unsel();if(group(view)!==group(V.view)){keep();V.q=mem[group(view)]?.q||''}const cu=view==='customer'?tapEl?.dataset.cust&&tapEl.closest('.q-cu'):null,a=cu?[spot(cu.querySelector('.q-logo')),spot(tapEl)]:view==='chome'&&V.view==='customer'?[spot(out.querySelector('.q-chero .q-logo')),spot(out.querySelector('.q-chero h2')),V.key]:0;Object.assign(V,{nf:'',ren:'',note:'',bad:false,miss:'',hit:'',clr:false,rows:0,pf:{}},o,{view});t0=Date.now();draw();mark(group(view));scrollTo(0,0);if(cu){fly(a[0],out.querySelector('.q-chero .q-logo'));fly(a[1],out.querySelector('.q-chero h2'))}else if(a){const b=[...out.querySelectorAll('.q-cu [data-cust]')].find(x=>x.dataset.cust===a[2])?.closest('.q-cu');if(b){b.scrollIntoView({block:'nearest'});b.classList.remove('q-it');fly(a[0],b.querySelector('.q-logo'));glow(b)}}}

/* ---------- animation ----------
   Plays when a page or the dashboard opens. A redraw in the middle (new data arriving) continues from the same moment instead of starting again. */
let t0=0,b0=0,shown=false;const LAST=1700,ORD=['main','projects','customers','docs','report'];let from='main';moving=()=>document.documentElement.dataset.motion!=='off';
function play(el,at){
 const e=Date.now()-at;clearTimeout(el.tm);if(!moving()||e>=LAST)return el.classList.remove('enter');
 el.style.setProperty('--e',-e+'ms');const step=(s,a,b,max)=>el.querySelectorAll(s).forEach((x,i)=>i<=max&&x.style.setProperty('--d',a+i*b+'ms'));
 step('.q-top,.q-find,.q-card,.q-kpis>*,.q-tile,.q-msg,.q-plp,.q-cta',0,60,12);el.querySelectorAll('tbody,.q-list,.q-pics,.q-cus,.q-bxs').forEach(t=>[...t.children].slice(0,18).forEach((x,i)=>{x.classList.add('q-it');x.style.setProperty('--d',180+i*40+'ms')}));
 el.classList.add('enter');el.tm=setTimeout(()=>el.classList.remove('enter'),LAST-e);
 const ns=[...el.querySelectorAll('.q-kpis b')].filter(x=>/^\d+$/.test(x.textContent)).map(x=>[x,+x.textContent]);
 if(ns.length){const f=()=>{const k=Math.min(1,(Date.now()-at)/800),v=1-(1-k)**3;ns.forEach(([x,n])=>x.textContent=Math.round(n*v));if(k<1&&ns[0][0].isConnected)requestAnimationFrame(f)};requestAnimationFrame(f)}}
addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.id==='q-bxn'){e.stopPropagation();out.querySelector('[data-bxrenx]')?.click()}if(e.key==='Escape'&&e.target.id==='q-ren'){e.stopPropagation();out.querySelector('[data-renx]')?.click()}},true);
addEventListener('q-open',()=>{t0=Date.now();draw()});
addEventListener('q-display',e=>{if(e.detail==='motion'||!e.detail){t0=Date.now();if(V.sn)b0=t0;if(!['form','cform','import','report'].includes(V.view))draw()}});
/* The dark marker behind the open tab slides to the next one */
const bar=app.querySelector('.q-tabs'),pill=document.createElement('i');pill.className='q-pill';bar.prepend(pill);
const slide=()=>{const b=bar.querySelector('[aria-selected=true]');if(b?.offsetWidth){pill.style.cssText=`transform:translateY(${b.offsetTop}px);height:${b.offsetHeight}px`}};
/* What you clicked moves to its place on the next screen: a serial number to its dashboard, a customer logo to its page */
const EZ='cubic-bezier(.22,.9,.24,1)',seen=r=>r&&r.width&&r.bottom>0&&r.top<innerHeight;let tapEl=null;document.addEventListener('click',e=>{tapEl=e.target.closest?.('[data-pop],[data-cust]')||null},true);
const spot=el=>{const x=el?.getBoundingClientRect();return seen(x)?x:null};
function fly(from,el){if(!moving()||!from||!el)return;for(let p=el;p&&p!==out&&p!==box;p=p.parentElement)p.style.animation='none';const to=el.getBoundingClientRect();if(!seen(to))return;const k=from.height/to.height;el.style.position='relative';el.style.zIndex=3;
 el.animate([{transformOrigin:'0 0',transform:`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${k})`},{transformOrigin:'0 0',transform:'none'}],{duration:620,easing:EZ})}
/* Rows and boxes glide to their new place after sorting, filtering or typing; new ones fade in */
const KEYS='#q-live .q-cu,#q-live tbody tr,.q-bxs>.q-bx',keyOf=e=>{if(e.matches('.q-bx')){const x=e.querySelector('.q-bxo');return x?.id||''}const b=e.querySelector('[data-cust],[data-pick]');return e.matches('.q-cu')?b?.dataset.cust:e.querySelector('[data-pick]')?.value||e.querySelector('[data-pop]')?.dataset.pop||''};
function glide(fn){if(!moving())return fn();const was=new Map(),look=f=>{let n=0;for(const e of out.querySelectorAll(KEYS)){const r=e.getBoundingClientRect();if(r.top>innerHeight||++n>60)break;const k=keyOf(e);if(k&&r.bottom>0)f(k,r,e)}};look((k,r)=>was.set(k,r));fn();if(!was.size)return;
 const todo=[];look((k,r,e)=>{const w=was.get(k);if(!w)return todo.push([e,[{opacity:0,transform:'scale(.86)'},{opacity:1,transform:'none'}],420]);const x=w.left-r.left,y=w.top-r.top;if(Math.abs(x)+Math.abs(y)>1)todo.push([e,[{transform:`translate(${x}px,${y}px)`},{transform:'none'}],560])});for(const[e,f,d]of todo)e.animate(f,{duration:d,easing:EZ})}
/* A part that opens grows to its full height and its rows come in one after the other; a part that closes folds up */
const KIDS=':scope>.q-dd,:scope>.q-bxs>.q-bx,:scope>.q-fl>li,:scope>.q-pics>*,:scope>.q-ddb>.q-dd,:scope>.q-ddb>.q-fl>li,:scope>.q-bxf>div';
function unfold(x){if(!moving()||!x)return;const h=x.offsetHeight,cs=getComputedStyle(x);x.style.overflow='clip';x.animate([{height:0,paddingTop:0,paddingBottom:0,opacity:0},{height:h+'px',paddingTop:cs.paddingTop,paddingBottom:cs.paddingBottom,opacity:1}],{duration:Math.min(620,320+h/6),easing:EZ}).finished.catch(()=>{}).then(()=>{x.style.overflow=''});
 [...x.querySelectorAll(KIDS)].slice(0,20).forEach((e,i)=>e.animate([{opacity:0,transform:'translateY(22px) scale(.96)'},{opacity:1,transform:'none'}],{duration:440,delay:90+i*38,easing:EZ,fill:'backwards'}))}
const fold=(x,then)=>{if(!moving()||!x)return then();x.style.overflow='clip';x.animate([{height:x.offsetHeight+'px',opacity:1},{height:0,paddingTop:0,paddingBottom:0,opacity:0}],{duration:280,easing:'cubic-bezier(.5,0,.75,.4)'}).finished.catch(()=>{}).then(then)};
let tapK=null;document.addEventListener('click',e=>{const s=e.target.closest?.('summary'),x=s?.parentElement;if(x?.dataset.bxg&&!x.open)tapK=x.dataset.bxg;if(!x?.dataset.bxg||!x.open||e.target.closest('button,a,input')||!moving())return;e.preventDefault();if(x.fold)return;x.fold=1;x.classList.add('shut');fold(s.nextElementSibling,()=>{x.fold=0;x.classList.remove('shut');x.open=false;if(s.nextElementSibling)s.nextElementSibling.style.overflow=''})});
/* Back from a dashboard or a customer page: the row that was open lights up for a moment */
const glow=el=>{if(el&&moving()&&spot(el)){const x=el.closest('tr,.q-cu,li')||el;for(const e of x.matches('tr')?x.children:[x])e.animate([{background:'color-mix(in srgb,var(--red) 22%,var(--panel))'},{}],{duration:1100,easing:'ease-out'})}};
/* A thin line at the top while a Drive scan runs */
const prog=document.createElement('div');prog.id='q-prog';prog.hidden=true;prog.setAttribute('aria-hidden','true');document.body.append(prog);let progT=0;const progress=()=>{prog.hidden=!scanning;clearTimeout(progT);if(scanning)progT=setTimeout(progress,600)};
const top0=(t,sub,act='')=>`<header class="q-top"><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:''}</div>${act?`<div class="q-row">${act}</div>`:''}</header>`;
const ro=new ResizeObserver(slide);bar.querySelectorAll('button').forEach(b=>ro.observe(b));

/* ---------- views ---------- */
const skel=t=>`<section class="q-card q-skel" role="status"><p class="q-mute">Loading ${t}…</p>${'<i></i>'.repeat(6)}</section>`;
const note=()=>V.note?`<p class="q-msg${V.bad?' bad':''}" role="status">${esc(V.note)}</p>`:'';
const count=ms=>{const c={active:0,soon:0,expired:0,none:0};ms.forEach(m=>c[status(m.warranty)]++);return c};
const kpis=a=>`<div class="q-kpis">${a.map(([n,l])=>`<div><b>${n}</b>${l}</div>`).join('')}</div>`;
const bars=(rows,total)=>rows.map(([l,n,c])=>`<div class="q-bar"><span>${esc(l)}<b>${n}</b></span><i style="--w:${total?n/total*100:0}%${c?`;--c:${c}`:''}"></i></div>`).join('')||'<p class="q-mute">Nothing recorded yet.</p>';
const tag=s=>{const[l,c]=ST[status(s)];return`<span class="q-tag" style="--c:${c}">${l}</span>`};
const unit=(v,u)=>!v?'':/^\d+([.,]\d+)?$/.test(v)?`${v} ${u}`:v;
const uniq=(p,k)=>[...new Set(p.machines.map(m=>m[k]).filter(Boolean))].join(', ');
/* ---------- table parts: sorting, check boxes, delete bar ----------
   kind is eq (equipment), cu (customers) or doc (documents). V.sort[kind] = [column key, ascending]. Rows without a value come last. */
const coll0=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const shead=(kind,k,l,cls='')=>{const s=V.sort[kind],on=s?.[0]===k;return`<th scope="col"${cls?` class="${cls}"`:''} aria-sort="${on?s[1]?'ascending':'descending':'none'}"><button type="button" class="q-sort" id="q-s-${kind}-${k}" data-sort="${kind}" data-key="${k}">${l}<i aria-hidden="true">${on?s[1]?'↑':'↓':'↕'}</i></button></th>`};
const sortBy=(kind,rows,val)=>{const s=V.sort[kind];if(!s)return rows;const v=rows.map(x=>[val(x,s[0]),x]);return v.sort((a,b)=>{const x=a[0]===''||a[0]==null,y=b[0]===''||b[0]==null;return x||y?x-y:(typeof a[0]==='number'?a[0]-b[0]:coll0.compare(a[0],b[0]))*(s[1]?1:-1)}).map(x=>x[1])};
const cbox=(kind,id,name)=>`<td class="ck"><input type="checkbox" data-pick="${kind}" value="${esc(id)}" aria-label="Select ${esc(name)}"${V.sel[kind].has(id)?' checked':''}></td>`,cball=kind=>`<th scope="col" class="ck"><input type="checkbox" data-pickall="${kind}" aria-label="Select all rows shown"></th>`;
const WHAT={eq:n=>`${n} equipment`,doc:n=>plural(n,'document')};
function bulk(kind){const n=V.sel[kind].size;return`<div class="q-bulk${n?'':' hide'}" id="q-bulk"><span role="status">${n} selected</span><button type="button" class="q-btn del" data-bulk="${kind}">Delete selected</button><button type="button" class="q-btn" data-unsel>Clear</button></div>`}
function askbar(kind){const s=V.sel[kind],n=s.size;if(!V.askdel||!n)return'<div id="q-ask"></div>';const names=[...s].slice(0,5).map(id=>kind==='eq'?ownerOf(id)?.machines.find(m=>clean(m.serial)===id)?.serial||id:files.find(f=>f.id===id)?.name||id);
 return`<div id="q-ask" class="q-ask" role="alert"><div><b>Delete ${WHAT[kind](n)}?</b> ${esc(names.join(', '))}${n>5?` and ${n-5} more`:''}. ${kind==='eq'?'They are also removed from the master file. Their documents stay in the project. This cannot be undone.':'They are removed from the app. Files that the app saved go to the Google Drive trash. Files that you added to Drive yourself stay there.'}</div><div class="q-row"><button type="button" class="q-btn del" data-bulkgo="${kind}">Delete ${WHAT[kind](n)}</button><button type="button" class="q-btn" data-bulkno>Cancel</button></div></div>`}
/* After a box is ticked only the bar and the row colours change, so the table keeps its place */
function paintSel(kind){const b=$('q-bulk'),a=$('q-ask');if(b)b.outerHTML=bulk(kind);if(a)a.outerHTML=askbar(kind);
 const all=[...out.querySelectorAll(`[data-pick=${kind}]`)];all.forEach(x=>{x.checked=V.sel[kind].has(x.value);x.closest('tr').classList.toggle('sel',x.checked)});const h=out.querySelector(`[data-pickall=${kind}]`),n=all.filter(x=>x.checked).length;if(h){h.checked=n>0&&n===all.length;h.indeterminate=n>0&&n<all.length}}
async function bulkDelete(kind){const ids=[...V.sel[kind]];if(!admin||busy||!ids.length)return;const b=out.querySelector('[data-bulkgo]');if(b){b.disabled=true;b.textContent='Deleting…'}
 act(async()=>{let kept=0;if(kind==='eq'){const by=new Map();for(const id of ids){const p=ownerOf(id);if(p){if(!by.has(p.key))by.set(p.key,{});by.get(p.key)[id]={removed:true}}}
   for(const[k,machines]of by){await put(()=>db.doc('projects/'+k).update({machines}));mergeLocal(k,{machines});for(const id in machines)V.sel.eq.delete(id)}}
  else for(const id of ids){if(await dropFile(id,true))kept++;V.sel.doc.delete(id)}
  V.askdel=false;return kept},kept=>`${WHAT[kind](ids.length)} deleted.${kept?` ${plural(kept,'file')} that you added to Google Drive yourself ${kept===1?'is':'are'} still in your Drive.`:''}`)}
/* Equipment table: one row per serial number. Location, service contracts, documents and pictures are only in the details of the serial number. rows is a list of [project, equipment]; equipment is null for a project without any */
const TH=['Project number','Serial number','Alias','Model','BP','Customer','Plant','Delivery date','Labor warranty','Part warranty','Part weight','Cycle time','Resin'];
const ctag=(s,e)=>{const[l,c]=SCT[svcStatus(s,e)];return`<span class="q-tag" style="--c:${c}">${l}</span>`};
const EKEY=['project','serial','alias','model','bp','customer','plant','delivery','labor','warranty','weight','cycle','resin'];
const eqVal=([p,m],k)=>k==='project'?p.project:k==='customer'?p.customer:!m?.serial?'':String(m[k]||'');
function eqTable(rows,isHit,links,o={}){
 const t=v=>v?esc(v):'<span class="q-mute">NA</span>',dt=(v,w)=>day(v)?w?`<span class="q-dt">${show(v)}${tag(v)}</span>`:show(v):t(''),cls=i=>i===1?'k':'',c=(l,v,w='')=>`<td data-l="${l}"${w||v.includes('q-mute">NA')?` class="${w}${v.includes('q-mute">NA')?' na':''}"`:''}>${v}</td>`;
 return`${o.sort&&links?'':tkey()}<div class="q-tw" tabindex="0" role="region" aria-label="Equipment table"><table class="q-t"><thead><tr>${o.sel?cball('eq'):''}${TH.map((h,i)=>o.sort?shead('eq',EKEY[i],h,cls(i)):`<th scope="col"${i===1?' class="k"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([p,m])=>{const e=m||{};const id=clean(e.serial),on=o.sel&&V.sel.eq.has(id);return`<tr${isHit(p,e)||on?` class="${isHit(p,e)?'hit ':''}${on?'sel':''}"`:''}>${o.sel?e.serial?cbox('eq',id,'serial number '+e.serial):'<td class="ck"></td>':''}<td data-l="Project number">${links?`<button type="button" class="q-link" data-open="${p.key}" data-serial-q>${esc(p.project)}</button>`:esc(p.project)}</td><th scope="row" class="k">${e.serial?`<button type="button" class="q-link" data-pop="${esc(e.serial)}" data-pk="${p.key}">${esc(e.serial)}</button>`:t('')}</th>${c('Alias',t(e.alias),'w')}${c('Model',t(e.model),'w m')}${c('BP',t(e.bp))}${c('Customer',custLink(p),(customers.get(ckey(p.customer||''))?.name||p.customer||'').length>28?'w':'n1')}${c('Plant',t(e.plant),(e.plant||'').length>24?'w':'n1')}${c('Delivery date',dt(e.delivery))}${c('Labor warranty',dt(e.labor,1))}${c('Part warranty',dt(e.warranty,1))}${c('Part weight',t(unit(e.weight,'g')))}${c('Cycle time',t(unit(e.cycle,'s')))}${c('Resin',t(e.resin),'w')}</tr>`}).join('')}</tbody></table></div>`}
/* What the coloured dots mean, when the tags are too wide for the screen */
const tkey=()=>`<div class="q-key" aria-hidden="true">${Object.entries(ST).filter(([k])=>k!=='none').map(([,[l,c]])=>`<span style="--c:${c}"><i></i>${l}</span>`).join('')}</div>`;
const equip=(p,hit)=>eqTable([...p.machines].sort((a,b)=>(clean(b.serial)===hit)-(clean(a.serial)===hit)||a.serial.localeCompare(b.serial,undefined,{numeric:true})).map(m=>[p,m]),(p,m)=>hit&&clean(m.serial)===hit);
const PAGE=200,FL=[['customer','Customer'],['model','Model'],['location','Location'],['plant','Plant'],['bp','BP'],['resin','Resin'],['wstatus','Part warranty'],...SVC.map(([k,l])=>[k,l])];
const fval=(p,m,k)=>k==='customer'?p.customer:k==='wstatus'?ST[status(m.warranty)][0]:k==='proact'?SCT[svcStatus(m.pstart,m.pend)][0]:k==='adv'?SCT[svcStatus(m.astart,m.aend)][0]:String(m[k]||'');
/* With nothing saved, the table shows the sample project so its layout and filters can be tried */
const allRows=()=>(projects.size?[...projects.values()]:[sample]).sort((a,b)=>a.project.localeCompare(b.project,undefined,{numeric:true})).flatMap(p=>p.machines.length?p.machines.map(m=>[p,m]):[[p,null]]);
const CFL=[['country','Country'],['location','Location'],['plant','Plant'],['model','Equipment model'],['war','Under warranty'],['size','Projects']];
const fset=()=>V.view==='project'?V.pf:V.view==='chome'?V.cf:V.view==='docs'?V.df:V.flt,used=()=>(V.view==='chome'?CFL:FL).filter(([k])=>fset()[k]!=null),pass=([p,m])=>used().every(([k])=>fval(p,m||{},k)===fset()[k]);
/* '' in a filter means the rows without data (NA) */
function masterRows(){const q=clean(V.q);return allRows().filter(([p,m])=>(!q||clean(p.project).includes(q)||clean(p.title).includes(q)||clean(p.customer).includes(q)||m&&inRow(m,q))&&pass([p,m]))}
/* short=true: the filter stands in the toolbar, without a label above it */
const fsel=(rows,k,l,short)=>{const c=new Map();for(const[p,m]of rows){const v=fval(p,m||{},k);c.set(v,(c.get(v)||0)+1)}const o=[...c].sort((a,b)=>!a[0]-!b[0]||a[0].localeCompare(b[0],undefined,{numeric:true}));return`${short?'':`<label>${l}`}<select id="q-f-${k}" data-flt="${k}"${short?` aria-label="${l}"`:''}><option value="*">${short?`${l}: all`:'All'}</option>${o.map(([v,n])=>`<option value="=${esc(v)}"${fset()[k]===v?' selected':''}>${v?esc(v):'NA'} (${n})</option>`).join('')}</select>${short?'':'</label>'}`};
const filters=(rows,...skip)=>`<div class="q-flt" id="q-flt">${FL.filter(([k])=>!skip.includes(k)).map(([k,l])=>fsel(rows,k,l)).join('')}</div>`;
const fbtn=()=>{const n=used().length;return`<button type="button" class="q-btn${n?' dark2':''}" data-fopen aria-expanded="${V.fopen}" aria-controls="q-flt">${V.fopen?'Fewer filters':'More filters'}${n?` (${n})`:''}</button>`};
/* ---------- serial numbers ---------- */
const isPic=f=>f.section==='picture'||!['nameplate','logo'].includes(f.section)&&/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name),picSrc=f=>f.thumb?self.QStore.url(f.thumb):f.asset&&/\.(jpe?g|png|webp|gif)$/i.test(f.name)?self.QStore.url(f.asset):'';
let snFor=null,snIdx=new Map();
const filesOf=(p,m)=>{if(p.sample)return docsOf(p.key).filter(f=>f.serial?clean(f.serial)===clean(m.serial):false);if(snFor!==files){snIdx=new Map();const memo=new Map();for(const f of files)if(f.project){let c=memo.get(f.serial);if(c==null)memo.set(f.serial,c=clean(f.serial));const k=f.project+'|'+(c||f.project),a=snIdx.get(k);a?a.push(f):snIdx.set(k,[f])}snFor=files}return snIdx.get(p.key+'|'+clean(m.serial))||[]};
const tile=f=>{const src=picSrc(f),b=`${src?`<img src="${src}" alt="${esc(f.name)}" loading="lazy">`:'<span class="q-noimg">No preview</span>'}`;return`<figure class="q-pic">${f.id?`<button type="button" class="q-picb" data-pic="${esc(f.id)}" aria-label="Open ${esc(f.name)}">${b}</button>`:b}<figcaption>${esc(f.name)}${f.id&&admin?`<button type="button" class="q-link" data-delfile="${esc(f.id)}">Remove</button>`:''}</figcaption></figure>`};
/* Serial numbers as a list; the whole row opens the dashboard */
const snList=(v,mate)=>ltable('Serial numbers',['Serial number','Model',...(mate?['Alias']:['Customer','Project number']),'Part warranty','Documents','Pictures'],v.map(([p,m])=>{const fs=filesOf(p,m).filter(f=>f.section!=='nameplate'),pics=fs.filter(isPic).length;
 return`<tr class="q-sn">${lcell('Serial number',`<button type="button" class="q-link q-all" data-pop="${esc(m.serial)}" data-pk="${p.key}">${esc(m.serial)}</button>`,'nm')}${lcell('Model',esc(m.model))}${mate?lcell('Alias',esc(m.alias)):lcell('Customer',esc(p.customer))+lcell('Project number',esc(p.project))}${lcell('Part warranty',day(m.warranty)?`<span class="q-wl">${show(m.warranty)}${tag(m.warranty)}</span>`:'')}${lcell('Documents',fs.length-pics,'num')}${lcell('Pictures',pics,'num')}</tr>`}));
const box=document.createElement('dialog');box.id='q-pop';box.setAttribute('aria-labelledby','q-pop-t');app.append(box);
/* Not a modal window: the menu bar beside it can still be used */
{const shut=box.close.bind(box);box.close=()=>{out.inert=false;document.documentElement.classList.remove('q-lock');shut()}}
addEventListener('keydown',e=>{if(e.key==='Escape'&&box.open&&!document.querySelector('dialog:modal'))box.close()});
/* The close event arrives late: ignore it when the pop-up is already open again */
box.addEventListener('close',()=>{if(box.open)return;if(moving()&&backTo){out.animate([{opacity:.35,transform:'scale(.985)'},{opacity:1,transform:'none'}],{duration:260,easing:EZ});glow([...out.querySelectorAll('[data-pop]')].find(x=>x.dataset.pop===backTo));backTo=''}V.sn=null;V.svc=false;V.note='';box.innerHTML='';menuSync();self.QNav?.()});
box.addEventListener('click',e=>{if(e.target===box)box.close()});
box.addEventListener('scroll',()=>box.classList.toggle('down',box.scrollTop>150),{passive:true});
let tapY=50;document.addEventListener('pointerdown',e=>{tapY=Math.round(e.clientY/innerHeight*100)},true);
function openPop(key,serial){box.style.setProperty('--y',tapY+'%');V.sall='';V.svc=false;const f0=$('q-svc');if(f0)f0.remove();const at=tapEl?.dataset.pop===serial?spot(tapEl):null;V.nf='';V.sn={key,serial};V.note='';b0=Date.now();box.classList.toggle('morph',!!at&&moving());pop();menuSync();self.QNav?.();box.scrollTop=0;backTo=serial;fly(at,$('q-pop-t'))}
let backTo='';
/* the nameplate box takes the shape of its picture, so the picture fills it and almost nothing is cut off */
document.addEventListener('load',e=>{const i=e.target;if(i?.tagName!=='IMG'||!i.naturalWidth)return;const u=i.closest('.q-plate')?.parentElement;if(u&&i.closest('.q-pic')===u.querySelector('.q-plate .q-pic'))u.style.setProperty('--ar',Math.max(.7,Math.min(1.8,i.naturalWidth/i.naturalHeight)).toFixed(3))},true);
const upPop=(sec,label,accept='')=>`<label class="q-btn">${label}<input type="file" data-popup="${sec}" multiple${accept?` accept="${accept}"`:''}${busy?' disabled':''}></label>`;
function pop(){const a0=document.activeElement?.id==='q-nfn'?$('q-nfn').selectionStart:-1;pop0();if(a0>=0&&$('q-nfn')&&document.activeElement!==$('q-nfn')){$('q-nfn').focus({preventScroll:true});$('q-nfn').setSelectionRange(a0,a0)}}
function pop0(){
 if(V.sn&&V.svc&&$('q-svc'))return; /* dates are being typed */
 if(!V.sn){if(box.open)box.close();return}
 const p=project(V.sn.key),m=p?.machines.find(m=>clean(m.serial)===clean(V.sn.serial));if(!m){if(ready){V.sn=null;if(box.open)box.close()}return}
 const fs=filesOf(p,m),name=fs.filter(f=>f.section==='nameplate').sort((a,b)=>!!picSrc(b)-!!picSrc(a)||byNew(a,b)),rest=fs.filter(f=>f.section!=='nameplate'),pics=rest.filter(isPic),v=x=>x?esc(x):'<span class="q-mute">NA</span>',up=!p.sample&&canUp(),top=box.scrollTop,mates=p.machines.filter(x=>x!==m),cu=p.sample?sampleCust:allCust().get(ckey(p.customer)),K='N|'+clean(m.serial);
 const war=(l,x,from=m.delivery,st)=>{const e=day(x),a=day(from),t=day(ahead(0));if(st&&!e&&a)return`<div class="q-war" style="--c:${SCT[svcStatus(from,x)][1]}"><small>${l}</small><b>No expiry date</b>${ctag(from,x)}<span>Start ${show(from)}</span></div>`;if(!e)return`<div class="q-war"><small>${l}</small><b>NA</b><span class="q-mute">No date recorded</span></div>`;const c=(st?SCT[svcStatus(from,x)]:ST[status(x)])[1],n=Math.round((e-t)/864e5),pc=a&&e>a?Math.max(0,Math.min(100,(t-a)/(e-a)*100)):n<0?100:0;return`<div class="q-war${n<0?' end':''}" style="--c:${c}"><small>${l}</small><b>${show(x)}</b>${st?ctag(from,x):tag(x)}<div class="q-wbar"><i style="width:${pc}%"></i></div><span>${n<0?`Ended ${plural(-n,'day')} ago`:n?`${plural(n,'day')} left`:'Last day today'}${st&&from?`. Start ${show(from)}`:''}</span></div>`};
 const row=(l,x,k)=>`<div><dt>${ic(k)}${l}</dt><dd>${x}</dd></div>`,fact=(k,l,x)=>`<li class="q-bx pl q-fact"><div class="q-bxo">${ic(k)}<b>${x}</b><small>${l}</small></div></li>`;eager=true;
 box.innerHTML=`<div class="q-ph"><b class="q-phs" aria-hidden="true">${esc(m.serial)}</b><div class="q-row">${p.sample?'':drvBtn()}<button type="button" class="q-btn" data-display>Display</button><button type="button" class="q-btn red" data-popx autofocus>Close</button></div></div><div class="q-pb">
 <div class="q-card q-chero q-ban q-snb"><svg class="q-wm" viewBox="0 0 24 24" aria-hidden="true">${IC.mach}</svg>${cu?logo(cu,'big'):''}<div class="q-cn"><small>Serial number</small><h2 id="q-pop-t">${esc(m.serial)}</h2><p class="q-hm">${esc(m.model||'NA')}</p></div><dl class="q-side3 q-top6">${[['Customer',(cu?flag(cu.country):'')+custLink(p),'plant'],['Project number',`<button type="button" class="q-link" data-open="${p.key}" title="Open project ${esc(p.project)}">${esc(p.project)}</button>`,'id'],['Alias',v(m.alias),'note'],['BP number',v(m.bp),'id'],['Plant',v(m.plant),'pin'],['Location',v(m.location),'globe']].map(([l,x,k])=>`<div><dt>${ic(k)}${l}</dt><dd>${x}</dd></div>`).join('')}</dl></div>
 ${p.sample?'<p class="q-msg">Sample serial number. The data is invented and not saved.</p>':''}${V.note?`<p class="q-msg${V.bad?' bad':''}" role="status">${esc(V.note)}</p>`:''}<p class="q-mute" id="q-popmsg" role="status"></p>
 ${tog(K+'|over',`<section class="q-card q-one"><h3>Dates and warranty</h3>${V.svc?`<form id="q-svc" novalidate><div class="q-sb q-sbe">${[['Delivery date',[['delivery','Date']]],['Labor warranty',[['labor','End date']]],['Part warranty',[['warranty','End date']]],...SVC.map(([,l,a,b])=>[l,[[a,'Start date'],[b,'End date']]])].map(([l,fs])=>`<fieldset class="q-war"><legend>${l}</legend>${fs.map(([k,t])=>`<label>${t}<input type="date" id="q-v-${k}" value="${esc(m[k]||'')}"></label>`).join('')}</fieldset>`).join('')}</div><div class="q-row"><button class="q-btn red">Save dates</button><button type="button" class="q-btn" data-svcx>Cancel</button></div><p id="q-verr" role="alert"></p></form>`:`<div class="q-sb"><div class="q-war"><small>Delivery date</small><b>${day(m.delivery)?show(m.delivery):'NA'}</b>${day(m.delivery)?'':'<span class="q-mute">No date recorded</span>'}</div>${war('Labor warranty',m.labor)}${war('Part warranty',m.warranty)}${SVC.map(([,l,a,b])=>war(l,m[b],m[a]||'',1)).join('')}</div>${p.sample||!db?'':'<div class="q-row q-bact"><button type="button" class="q-btn dark" data-svc>Edit dates</button></div>'}`}</section>`,true)}
 ${sec(K+'|mach',true,'Machine data','',()=>`<ul class="q-bxs q-pls">${fact('gauge','Part weight',v(unit(m.weight,'g')))}${fact('clock','Cycle time',v(unit(m.cycle,'s')))}${fact('drop','Resin',v(m.resin))}<li class="q-bx pl q-fact q-plate">${name.length?`<div class="q-pics one">${name.map(tile).join('')}</div>`:`<div class="q-bxo">${ic('plate')}<b>${v('')}</b></div>`}<small>Nameplate${name.length>1?` (${name.length})`:''}</small>${up?upPop('nameplate',name.length?'Add':'Add nameplate','image/*,application/pdf'):''}</li></ul>`,'q-band')}
 ${menus({key:p.key,serial:m.serial},rest,p.sample)}
 ${mates.length?sec(K+'|mates',false,`Other equipment in project ${esc(p.project)}`,String(mates.length),()=>snList(mates.map(x=>[p,x]),true)):''}</div>`;eager=false;
 if(!box.open){out.inert=true;document.documentElement.classList.add('q-lock');box.show()}box.scrollTop=top;play(box,b0);if(admin)previews([...name.slice(0,2),...pics.slice(0,12)])}
function table(rows){const q=clean(V.q),n=PAGE*(1+(V.rows||0));return eqTable(sortBy('eq',rows,eqVal).slice(0,n),()=>false,true,{sort:true,sel:admin&&projects.size>0})+(rows.length>n?`<div class="q-row q-foot"><button type="button" class="q-btn" data-more>Show more</button><span class="q-mute">Showing ${n} of ${rows.length}</span></div>`:'')}
const facts=p=>`<dl class="q-facts">${[['Customer',custLink(p)],['Plant',esc(uniq(p,'plant'))],['Location',esc(uniq(p,'location'))],['Equipment',p.machines.length],['Documents',p.sample?docsOf(p.key).length:`<button type="button" class="q-link" data-pdocs>${plural(docsOf(p.key).length,'document')}</button>`]].map(([l,v])=>`<div><dt>${l}</dt><dd>${v===''?'<span class="q-mute">NA</span>':v}</dd></div>`).join('')}</dl>`;
/* Home page: the projects linked to the number the person typed */
function lookup(q,kind){const c=clean(q),all=[...projects.values()].sort((a,b)=>a.project.localeCompare(b.project,undefined,{numeric:true}));if(!c)return{c,show:[],part:[]};
 const exact=kind==='s'?ownerOf(q):projects.get(c),part=all.filter(p=>kind==='s'?p.machines.some(m=>clean(m.serial).includes(c)):clean(p.project).includes(c));return{c,show:exact?[exact]:part.length===1?part:[],part}}
const hitOf=(p,c)=>{const m=c?p.machines.filter(m=>clean(m.serial)===c):[],n=m.length||!c||clean(p.project).includes(c)?m:p.machines.filter(m=>clean(m.serial).includes(c));return n.length===1?clean(n[0].serial):''};
function results(){
 const q=V.q,k=V.hk;if(!q||!ready||!cready)return'';
 const wrap=(t,b)=>`<div id="q-res" class="q-res"><div class="q-row sp"><h2 class="q-rh">${t}</h2><button type="button" class="q-btn red" data-clear>New search</button></div>${b}</div>`;
 const none=(what,btn)=>wrap(`${esc(q)} was not found`,`<section class="q-card"><p>No ${what} matches.</p>${btn?`<div class="q-row" style="margin-top:16px">${btn}</div>`:''}</section>`);
 if(k==='c'){const cs=cmatches(q),one=allCust().get(ckey(q))||(cs.length===1?cs[0]:null);
  if(one)return wrap(`Customer: ${esc(one.name)}`,`<section class="q-card"><div class="q-row sp"><h3 style="margin:0">Overview</h3><button type="button" class="q-btn red" data-cust="${esc(one.key)}">Open customer page</button></div><dl class="q-facts">${[['BP number',bpOf(one)],['Address',one.address],['Phone',one.phone],['Email',one.email],['Contact persons',one.contacts.map(x=>x.name).filter(Boolean).join(', ')],['Projects',String(one.projects.length)]].map(([l,v])=>`<div><dt>${l}</dt><dd>${v?esc(v):'<span class="q-mute">NA</span>'}</dd></div>`).join('')}</dl>${one.projects.length?eqTable(one.projects.flatMap(p=>p.machines.length?p.machines.map(m=>[p,m]):[[p,null]]),()=>false,true):'<p class="q-mute">No projects linked yet.</p>'}</section>`);
  return cs.length?wrap(`${cs.length} customers match ${esc(q)}`,`<section class="q-card">${custList(cs)}</section>`):none('customer',`<button type="button" class="q-btn red" data-newcust="${esc(q)}">Add this customer</button>`)}
 if(k==='d')return`<div id="q-res" class="q-res"><div class="q-row sp"><h2 class="q-rh">Troubleshooting guide</h2><button type="button" class="q-btn red" data-trnew>New problem</button></div>${self.QTrouble.html(q)}</div>`;
 const f=lookup(q,k),what=k==='s'?'serial number':'project number';
 if(f.show.length)return wrap(`Result for ${what} ${esc(q)}`,f.show.map(p=>`<section class="q-card"><div class="q-row sp"><div><small class="q-mute">Project number</small><h2>${esc(p.project)}</h2></div><button type="button" class="q-btn red" data-open="${p.key}" data-serial-q>Open project page</button></div>${facts(p).replace('data-pdocs',`data-pdocs="${p.key}"`)}${p.machines.length?equip(p,k==='s'?hitOf(p,f.c):''):'<p class="q-mute">No equipment recorded for this project.</p>'}</section>`).join(''));
 if(f.part.length)return wrap(`${f.part.length} projects match ${what} ${esc(q)}`,`<section class="q-card">${eqTable(f.part.flatMap(p=>{const ms=k==='s'?p.machines.filter(m=>clean(m.serial).includes(f.c)):p.machines;return ms.length?ms.map(m=>[p,m]):[[p,null]]}).slice(0,PAGE),()=>false,true)}</section>`);
 return none(what,`<button type="button" class="q-btn red" data-new="${k==='s'?'':esc(q)}"${k==='s'?` data-sn="${esc(q)}"`:''}>${k==='s'?'Add this serial number in a new project':'Add this project'}</button>`)}
/* all=true also looks in every equipment column, for the Projects tab */
const inRow=(m,q)=>['serial','alias','model','bp','location','plant','resin'].some(k=>clean(m[k]).includes(q));
const matches=(t=V.q,all_)=>{const q=clean(t),all=[...projects.values()].sort((a,b)=>a.project.localeCompare(b.project,undefined,{numeric:true}));return q?all.filter(p=>clean(p.project).includes(q)||clean(p.customer).includes(q)||p.machines.some(m=>all_?inRow(m,q):clean(m.serial).includes(q))):all};
const why1=p=>{const q=clean(V.q);if(!q)return'';const ss=p.machines.filter(m=>clean(m.serial).includes(q)).map(m=>m.serial);return[clean(p.project).includes(q)?'Project number matches':'',ss.length?`Serial number matches: ${esc(ss.slice(0,3).join(', '))}${ss.length>3?` and ${ss.length-3} more`:''}`:''].filter(Boolean).join('. ')};
const importBtn=`<label class="q-btn">Import Machine List<input type="file" id="q-import" accept=".xlsx,.xls,.xlsm,.csv"></label>`;
const viewSample='<button type="button" class="q-btn" data-open="SAMPLE">View sample project</button>';
/* Home: the four numbers open the matching list; below them what ends soon, the largest customers and the newest documents */
const hkpi=(ms,c)=>`<div class="q-kpis hub">${[[projects.size,'Projects','all','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>'],[ms.length,'Equipment','all','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18.500v-7l5 3v-3l5 3v-8h6v12zM4 18.500h16"/></svg>'],[c.active+c.soon,'Under warranty','war','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.500 5 6v5.500c0 4.300 2.900 7.500 7 9 4.100-1.500 7-4.700 7-9V6zM9 12l2.200 2.200L15.200 10"/></svg>'],[c.soon,`Ending within ${SOON} days`,'soon','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 7.500V12l3 2"/></svg>']].map(([v,l,g,i])=>`<button type="button" data-goto="${g}"><i>${i}</i><b>${v}</b><span>${l}</span></button>`).join('')}</div>`;
function insight(){const now=day(ahead(0)),soon=[...projects.values()].flatMap(p=>p.machines.map(m=>[p,m,day(m.warranty)])).filter(x=>x[2]&&x[2]>=now).sort((a,b)=>a[2]-b[2]).slice(0,5),cu=[...allCust().values()].map(c=>[c,neq(c)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,6),max=cu[0]?.[1]||1,docs=dAll().slice(0,5);
 return`<div class="q-three"><section class="q-card"><h3>Next part warranties to end</h3>${soon.length?`<ul class="q-list q-mini">${soon.map(([p,m,d])=>{const n=Math.round((d-now)/864e5);return`<li><div><button type="button" class="q-link" data-pop="${esc(m.serial)}" data-pk="${p.key}">${esc(m.serial)}</button><small>${esc(p.customer||'NA')}</small></div><div class="r"><b>${n?plural(n,'day'):'Today'}</b><small>${show(m.warranty)}</small></div></li>`}).join('')}</ul>`:'<p class="q-mute">No equipment is under warranty.</p>'}</section>
 <section class="q-card"><h3>Equipment by customer</h3>${cu.length?`<ul class="q-list q-rank">${cu.map(([c,n])=>`<li><button type="button" data-cust="${esc(c.key)}"><span>${esc(c.name)}</span><b>${n}</b><i><u style="width:${n/max*100}%"></u></i></button></li>`).join('')}</ul>`:'<p class="q-mute">No customers yet.</p>'}</section>
 <section class="q-card"><h3>Newest documents</h3>${docs.length?`<ul class="q-list q-mini doc">${docs.map(({f,o})=>`<li>${ext(f)}<div>${fileLink(f)}<small>${esc([o.c,show(f.at)].filter(Boolean).join(', '))}</small></div></li>`).join('')}</ul>`:'<p class="q-mute">No documents yet.</p>'}</section></div>`}
function main(){
 const ms=[...projects.values()].flatMap(p=>p.machines),c=count(ms),res=results();
 const side0=note()+(down?`<p class="q-msg bad">${esc(down)}</p>`:!ready?skel('saved data'):'')+(res||(ready?hkpi(ms,c):'')+(ready&&ms.length?insight():'')+`<div class="q-half"><section class="q-card"><h3>Add data</h3><p>${projects.size?'Add one project, or import more from an Excel or CSV list.':'No projects saved yet. Scan your Google Drive folder, import your Machine List (Excel or CSV), or add a project by hand.'}</p><div class="q-row" style="margin-top:16px"><button type="button" class="q-btn red" data-new="">Add project</button>${importBtn}</div></section>${admin?lapCard():''}</div>`+clearCard(ms));
 if(res)return note()+res;
 return`<h2 class="q-sr">Home</h2><button type="button" class="q-ask0" data-search>Search project, serial number or customer</button>${side0}`}
function clearCard(ms){return`${ready&&cready&&fready&&admin&&(projects.size||customers.size||files.length)?V.clr?`<section class="q-card" id="q-clr"><h3>Clear all data?</h3><p>This permanently deletes ${plural(projects.size,'project')} with ${ms.length} equipment, ${plural(allCust().size,'customer')} and ${plural(files.length,'document')} from the app. It cannot be undone. The master file in Google Drive is emptied too, and its last version stays in the Drive trash for 30 days. Documents in Google Drive stay there.</p><label style="margin-top:16px;max-width:320px">Type DELETE to confirm<input id="q-sure" autocomplete="off" spellcheck="false"></label><div class="q-row" style="margin-top:12px"><button type="button" class="q-btn del" data-wipe>Delete everything</button><button type="button" class="q-btn" data-unclear>Cancel</button><button type="button" class="q-btn" data-xlsx>Download Excel copy first</button></div></section>`:'<div class="q-danger"><button type="button" class="q-link" data-askclear>Clear all data</button></div>':''}`}
const dname=f=>DSEC.find(x=>x[0]===f.section)?.[1]||'Document';
function downer(f,ac){if(f.project){const p=projects.get(f.project);return{p,c:p?.customer||'',text:`Project ${p?.project||f.project}${f.serial?', serial number '+f.serial:''}`}}const n=(ac||allCust()).get(f.customer)?.name||'';return{cust:f.customer,c:n,text:`Customer ${n||f.customer}`}}
let dFor=[],dVal=[];const dAll=()=>{if(dFor[0]!==files||dFor[1]!==projects||dFor[2]!==customers){const ac=allCust();dVal=files.map(f=>({f,o:downer(f,ac)})).sort((a,b)=>a.f.at<b.f.at?1:a.f.at>b.f.at?-1:coll0.compare(a.f.name,b.f.name));dFor=[files,projects,customers]}return dVal.slice()};
const dmatches=t=>{const q=clean(t),all=dAll();return q?all.filter(({f,o})=>[f.name,dname(f),o.text,f.serial,o.c].some(x=>clean(x).includes(q))):all};
const lcell=(l,v,k='')=>`<td data-l="${l}"${k?` class="${k}"`:''}>${v===''||v==null?'<span class="q-mute">NA</span>':v}</td>`;
const ltable=(label,heads,rows)=>`<div class="q-lw"><table class="q-l" aria-label="${label}"><thead><tr>${heads.map(h=>h.startsWith('<th')?h:`<th scope="col">${h||'<span class="q-sr">Action</span>'}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const ext=f=>{const m=/\.([a-z0-9]{1,5})$/i.exec(f.name||'');const x=(m?.[1]||'').toLowerCase(),k=x==='pdf'?'pdf':/^(xls|csv)/.test(x)?'xls':/^(doc|txt|msg|eml)/.test(x)?'doc':/^(png|jpe?g|webp|gif|heic|mp4|mov)$/.test(x)?'pic':'';return`<i class="q-ext ${k}" aria-hidden="true">${m?esc(m[1].toUpperCase()):'FILE'}</i>`};
/* Documents as a list. full adds the columns that say where a document belongs */
const DKEY=[['name','File name'],['section','Type'],['project','Project number'],['serial','Serial number'],['customer','Customer'],['at','Date added']];
const docVal=({f,o},k)=>k==='section'?dname(f):k==='project'?o.p?.project||'':k==='customer'?o.c:String(f[k]||'');
function docList(v,full,srt){const names=full?allNames():0,act=admin&&v.some(f=>f.id),tick=srt&&admin&&files.length;
 return ltable('Documents',[...(tick?[cball('doc')]:[]),...DKEY.filter(([k])=>full||!['project','serial','customer'].includes(k)).map(([k,l])=>srt?shead('doc',k,l):l),...(act?['']:[])],v.map(f=>{const p=full&&f.project?projects.get(f.project):null,cu=full?p?p.customer:names.get(f.customer)||'':'',ck=p?ckey(cu):f.customer;
  return`<tr class="q-doc${tick&&V.sel.doc.has(f.id)?' sel':''}">${tick?cbox('doc',f.id,f.name):''}${lcell('File name',`<span class="q-fn">${ext(f)}${fileLink(f)}</span>`,'nm')}${lcell('Type',dname(f))}${full?lcell('Project number',f.project?`<button type="button" class="q-link" data-open="${esc(f.project)}">${esc(p?.project||f.project)}</button>`:'')+lcell('Serial number',f.serial?p?`<button type="button" class="q-link" data-pop="${esc(f.serial)}" data-pk="${esc(f.project)}">${esc(f.serial)}</button>`:esc(f.serial):'')+lcell('Customer',cu?`<button type="button" class="q-link" data-cust="${esc(ck)}">${esc(cu)}</button>`:''):''}${lcell('Date added',show(f.at),'nw')}${act?`<td class="act">${f.id?`<button type="button" class="q-btn sm" data-delfile="${esc(f.id)}">Remove</button>`:''}</td>`:''}</tr>`}))}
const allNames=()=>new Map([...allCust()].map(([k,c])=>[k,c.name]));
const moreRow=(n,t)=>t>n?`<div class="q-row q-foot"><button type="button" class="q-btn" data-more>Show more</button><span class="q-mute">Showing ${n} of ${t}</span></div>`:'';
const docRows=(v,srt)=>{const n=100*(1+(V.rows||0));return docList((srt?sortBy('doc',v,docVal):v).slice(0,n).map(x=>x.f),true,srt)+moreRow(n,v.length)};
function docsPage(){
 const all=files,sec=V.df.section,v=dmatches(V.q).filter(x=>sec==null||x.f.section===sec),on=V.q.trim()||sec!=null,tool=V.tool??(files.length?'':'up'),tb=(k,l)=>`<button type="button" class="q-btn${tool===k?' dark2':''}" data-tool="${k}" aria-expanded="${tool===k}" aria-controls="q-t${k}">${l}</button>`;
 const by=new Map();for(const f of all)by.set(f.section,(by.get(f.section)||0)+1);
 return`${note()}${down?`<p class="q-msg bad">${esc(down)}</p>`:!ready?skel('documents'):top0('Documents',plural(all.length,'document'),`${admin?tb('dir','Google Drive folder'):''}${tb('up','Upload documents')}`)+(admin?`<div class="${tool==='dir'?'':'hide'}" id="q-tdir">${dirCard()}</div>`:'')+`<div class="${tool==='up'?'':'hide'}" id="q-tup">${docUp()}</div><section class="q-card q-tb"><div class="q-toolbar"><div class="q-ctl"><form data-f="dfind" role="search"><input type="search" id="q-search" value="${esc(V.q)}" placeholder="Search file name, project, serial or customer…" aria-label="File name, project, serial or customer" autocomplete="off" spellcheck="false"></form><select id="q-f-section" data-flt="section" aria-label="Document type"><option value="*">Document type: all</option>${DSEC.filter(([k])=>by.has(k)).map(([k,l])=>`<option value="=${k}"${sec===k?' selected':''}>${l} (${by.get(k)})</option>`).join('')}</select></div>${bulk('doc')}</div>${askbar('doc')}${admin&&mcp?`<p class="q-mute q-in${lap.dbad?' bad':''}" id="q-dirmsg" role="status">${esc(lap.dir||(cfg.scanAt?`${files.filter(f=>f.drive).length} files linked. Last checked ${clock(Date.parse(cfg.scanAt))}.`:'Not scanned yet.'))}</p>`:''}<div id="q-live"><div class="q-count"><span role="status">${on?`${v.length} of ${plural(all.length,'document')}`:plural(all.length,'document')}</span>${on?'<button type="button" class="q-link" data-clear>Clear search and filters</button>':''}</div>${v.length?docRows(v,true):`<div class="q-empty"><p>${on?'No matching records found.':'No documents yet.'}</p></div>`}</div></section>`}`}
function home(){
 let body;
 if(down)body=`<p class="q-msg bad">${esc(down)}</p><div>${viewSample}</div>`;
 else if(!ready)body=skel('master data');
 else{const rows=masterRows(),every=allRows(),n=used().length,on=V.q||n,q=V.q.trim();
  body=top0('Master data',`${plural(projects.size,'project')}, ${every.filter(x=>x[1]?.serial).length} equipment`,`${importBtn}<button type="button" class="q-btn red" data-new="">Add project</button>`)+`<section class="q-card q-tb"><div class="q-toolbar"><div class="q-ctl"><form data-f="find" role="search"><input type="search" id="q-search" value="${esc(V.q)}" placeholder="Search serial number, project, customer…" aria-label="Search the master data" autocomplete="off" spellcheck="false" enterkeyhint="search"></form>${fsel(every,'customer','Customer',1)}${fsel(every,'wstatus','Part warranty',1)}${fbtn()}</div>${bulk('eq')}</div>${V.fopen?filters(every,'customer','wstatus'):''}${askbar('eq')}
  <div id="q-live">${projects.size?'':'<p class="q-msg q-in">No equipment saved yet. The rows below are a sample and are not saved. Import your Machine List or add a project to replace them.</p>'}<div class="q-count"><span role="status">${on?`${rows.length} of ${every.length}`:every.length} ${every.some(x=>!x[1]?.serial)?'rows':'equipment'}</span>${on?'<button type="button" class="q-link" data-clear>Clear search and filters</button>':''}${tkey()}</div>
  ${rows.length?table(rows):`<div class="q-empty"><p>${q&&!n?`${esc(q)} was not found in the master data.`:'No matching records found.'}</p>${q&&!n&&projects.size?`<div class="q-row"><button type="button" class="q-btn red" data-new="${esc(q)}">Add as a new project</button><button type="button" class="q-btn" data-new="" data-sn="${esc(q)}">Add as a serial number in a new project</button></div>`:''}</div>`}</div></section>`}
 return note()+body}
const canUp=()=>!!(mcp||assets),hrefOf=f=>!admin&&/^https:\/\//.test(f.curl||'')?f.curl:/^https:\/\//.test(f.url||'')?f.url:f.asset?self.QStore.link(f.asset):'',fileLink=f=>f.id&&(f.drive||f.asset)&&/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name)?`<button type="button" class="q-link" data-pic="${esc(f.id)}">${esc(f.name)}</button>`:hrefOf(f)?`<a href="${esc(hrefOf(f))}" target="_blank" rel="noopener">${esc(f.name)}</a>`:esc(f.name);
const upNote=()=>`<p class="q-mute" id="q-upmsg" role="status">${mcp?'Saved to your Google Drive. '+(cfg.noAttach?'Files up to about 0.7 MB can be sent. Larger photos are made smaller, and larger PDF files are kept in the app. Put other large files in the Google Drive folder yourself.':'PDF, Word, Excel, pictures and other files, up to 16 MB each.'):'PDF, Word, Excel, pictures and other files, up to 16 MB each.'}</p>`,noUp='<p class="q-mute">Uploading is not available yet. Please reload the page.</p>';
const upBtn=()=>`<label class="q-btn red">Upload files<input type="file" id="q-upload" multiple${mcp?'':''}${busy?' disabled':''}></label>`;
const secSel=(secs,cur)=>`<label>Document type<select id="q-sec">${secs.map(([k,l])=>`<option value="${k}"${cur===k?' selected':''}>${l}</option>`).join('')}</select></label>`;
function docCard(c,fs,more){return`<section class="q-card"><h3>General documents</h3>${c.sample?'':canUp()?`<div class="q-up two">${secSel(CSEC,V.csec)}${upBtn()}</div>${upNote()}`:noUp}
 ${DSEC.map(([k,l])=>{const v=fs.filter(f=>f.section===k);return v.length?`<h3 style="margin:20px 0 0;font-size:1rem">${l}</h3><ul class="q-list">${v.map(f=>`<li class="q-file">${picSrc(f)?`<img src="${picSrc(f)}" alt="" loading="lazy">`:''}<span>${fileLink(f)}<br><span class="q-mute">Added ${show(f.at)}</span></span>${f.id&&admin?`<button type="button" class="q-btn" data-delfile="${esc(f.id)}">Remove</button>`:''}</li>`).join('')}</ul>`:''}).join('')||`<p class="q-mute" style="margin-top:12px">${more?'The documents are in the boxes above.':'No documents yet.'}</p>`}</section>`}
/* Who a new document belongs to: a project, one serial number in a project, or a customer */
function target(t){const c=clean(t),k=ckey(t);if(!k)return null;const p=projects.get(c);if(p)return{project:p.key,customer:'',serial:'',text:'project '+p.project};
 const o=c&&ownerOf(t);if(o){const m=o.machines.find(m=>clean(m.serial)===c);return{project:o.key,customer:'',serial:m.serial,text:`serial number ${m.serial}, project ${o.project}`}}
 const u=allCust().get(k);return u?{project:'',customer:k,serial:'',text:'customer '+u.name}:null}
const dirName=()=>cfg.rootName||'My Drive/Q-Servicedata';
const dirCard=()=>!admin?'':`<section class="q-card"><h3>Google Drive folder</h3>${mcp?`<p>Files that you add to this folder in Google Drive appear in the app, and files that you add in the app are saved to this folder.</p><p style="margin-top:10px"><b>${esc(dirName())}</b></p><div class="q-row" style="margin-top:12px"><button type="button" class="q-btn red" data-chdir>Change folder</button><button type="button" class="q-btn" data-scan>Scan the whole folder</button>${projects.size?`<button type="button" class="q-btn" data-mkdirs>Create project folders</button>`:''}${cfg.root?`<a class="q-btn" href="https://drive.google.com/drive/folders/${encodeURIComponent(cfg.root)}" target="_blank" rel="noopener">Open folder</a>`:''}</div><h4 class="q-lh">How the app reads your folders</h4><ol class="q-lv"><li><b>Customer</b></li><li><b>Customer name</b>ABC Plastics</li><li><b>Project number</b>System#4 PJ123456</li><li><b>Model and serial number</b>HPP300 SN1234567</li><li><b>Documents</b>Any files and folders</li></ol><p class="q-mute">A country folder, for example Vietnam, can be between Customer and the customer names. New folders are added to the app. Data that you typed or imported is never replaced.</p>${tree.odd?.length?`<details class="q-odd"><summary>${plural(tree.odd.length,'folder')} could not be added</summary><p>Add the missing number to the folder name in Google Drive, then scan again.</p><ul>${tree.odd.slice(0,100).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}`:'<p>The database is not connected yet. Click “Connect to database” at the bottom right.</p>'}</section>`;
const docUp=()=>`<section class="q-card"><h3>Upload documents</h3>${canUp()?`<div class="q-up"><label>Project number, serial number or customer<input id="q-dt" list="q-dts" value="${esc(V.dt)}" autocomplete="off"><datalist id="q-dts">${[...projects.values()].map(p=>`<option value="${esc(p.project)}">`).join('')}${[...allCust().values()].map(c=>`<option value="${esc(c.name)}">`).join('')}</datalist></label>${secSel(DSEC.filter(([k])=>k!=='logo'),V.sec)}${upBtn()}</div>${upNote()}`:noUp}</section>`;
const warrantyBars=(c,n)=>bars(Object.keys(ST).filter(k=>c[k]||k!=='none').map(k=>[k==='active'?`More than ${SOON} days left`:ST[k][0],c[k],ST[k][1]]),n);
/* ---------- customers: logo and national flag ----------
   flags.json holds {code:[country name, picture]}; the picture is SVG text, or WebP in base64 for very detailed flags. The country is saved by name. */
let flags=null,byName=new Map();const uris=new Map(),ALIAS={'viet nam':'vn',usa:'us','united states':'us',uk:'gb',england:'gb','great britain':'gb',korea:'kr',turkey:'tr','czech republic':'cz',brunei:'bn',uae:'ae',burma:'mm','ivory coast':'ci'};
const flagsIn=fetch('flags.json').then(x=>x.ok?x.json():null).then(x=>{if(!x)return;flags=x;byName=new Map(Object.entries(x).map(([k,v])=>[plain(v[0]),k]));refresh()}).catch(()=>{});
const codeOf=n=>{const t=plain(n).trim();return byName.get(t)||ALIAS[t]||(flags?.[t]?t:'')};
function flag(n,cls=''){const k=n&&codeOf(n);if(!k)return'';if(!uris.has(k)){const p=flags[k][1];uris.set(k,p[0]==='<'?'data:image/svg+xml,'+encodeURIComponent(p):'data:image/webp;base64,'+p)}return`<img class="q-flag ${cls}" src="${uris.get(k)}" alt="Flag of ${esc(flags[k][0])}">`}
const logosOf=k=>files.filter(f=>f.customer===k&&f.section==='logo').sort((a,b)=>(b.ts||0)-(a.ts||0)||String(b.at).localeCompare(String(a.at)));
const initials=n=>String(n||'').split(/[\s(),.]+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'?';
const logo=(c,cls='')=>{const f=logosOf(c.key).find(picSrc);return`<span class="q-logo ${cls}">${f?`<img src="${picSrc(f)}" alt="Logo of ${esc(c.name)}">`:`<b aria-hidden="true">${esc(initials(c.name))}</b>`}</span>`};
const ctryOpts=cur=>{const k=codeOf(cur||''),all=flags?Object.entries(flags).map(([c,v])=>[c,v[0]]).sort((a,b)=>a[1].localeCompare(b[1])):[];return`<option value="">Choose country</option>${cur&&!k?`<option selected>${esc(cur)}</option>`:''}${all.map(([c,n])=>`<option${c===k?' selected':''}>${esc(n)}</option>`).join('')}`};
async function setCountry(v){const c=customer(V.key);if(!c||c.sample||busy)return;if(!db||!cready){say('Storage is still loading. Please try again in a moment.',true);return draw()}
 const d={...Object.fromEntries(CF.map(k=>[k,c[k]||''])),country:v,contacts:c.contacts,plants:c.plants||[]};busy=true;
 try{await put(()=>c.saved?store('customers/'+c.key).update({name:c.name,country:v}):store('customers/'+c.key).set(d));customers.set(c.key,cshape(c.key,d));busy=false;touch();say(v?`Country saved: ${v}.`:'Country removed.')}catch(e){busy=false;say('Country not saved. '+why(e),true)}draw()}
function chero(c){const up=!c.sample&&canUp(),ls=logosOf(c.key),f=flag(c.country,'big');
 return`<section class="q-card q-chero q-ban"><svg class="q-wm" viewBox="0 0 24 24" aria-hidden="true">${IC.plant}</svg>${logo(c,'big')}<div class="q-cn"><small>Customer</small><h2>${esc(c.name)}</h2><p><b>BP number ${esc(bpOf(c)||'NA')}</b></p>${c.address?`<p>${esc(c.address)}</p>`:''}<div class="q-row">${up&&(admin||!ls.length)?`<label class="q-btn">${ls.length?'Change logo':'Add logo'}<input type="file" data-cup="logo" accept="image/png,image/jpeg,image/webp,image/gif"${busy?' disabled':''}></label>${ls.length&&admin?`<button type="button" class="q-btn" data-delfile="${esc(ls[0].id)}">Remove logo</button>`:''}`:''}</div></div><div class="q-cf">${f||'<span class="q-flag big none">No flag</span>'}${c.sample?'':`<label>Country<select id="q-ctry"${!admin&&c.country?' disabled':''}>${ctryOpts(c.country)}</select></label>`}</div><p class="q-mute" id="q-cmsg" role="status"></p></section>`}
function clib(c,pics){const n=V.call===c.key?1e4:24;
 return`<section class="q-card"><div class="q-row sp" style="margin-bottom:14px"><h3 style="margin:0">Picture library (${pics.length})</h3>${!c.sample&&canUp()?`<label class="q-btn red">Add pictures<input type="file" data-cup="picture" accept="image/*" multiple${busy?' disabled':''}></label>`:''}</div>${pics.length?`<div class="q-pics">${pics.slice(0,n).map(tile).join('')}</div>${pics.length>24?`<div class="q-row" style="margin-top:14px"><button type="button" class="q-btn" data-call>${n>24?'Show fewer':`Show all ${pics.length}`}</button></div>`:''}`:'<div class="q-none">No pictures yet. Add photos of the factory, the machines or the team.</div>'}</section>`}
/* ---------- customers ---------- */
const cmatches=(t=V.q)=>{const q=clean(t),all=[...allCust().values()].sort((a,b)=>a.name.localeCompare(b.name));return t.trim()?all.filter(c=>q?[c.name,bpOf(c),c.address,c.tax,c.aka,...(c.plants||[]).flatMap(x=>[x.name,x.also,x.address,x.contact]),...c.contacts.flatMap(x=>[x.name,x.email,x.phone]),...c.projects.flatMap(p=>[p.project,uniq(p,'plant'),uniq(p,'location')])].some(t=>clean(t).includes(q)):c.name.includes(t.trim())):all};
const under=c=>c.projects.flatMap(p=>p.machines).filter(m=>['active','soon'].includes(status(m.warranty))).length,neq=c=>c.projects.reduce((n,p)=>n+p.machines.length,0);
const cuVal=(c,k)=>k==='name'?c.name:k==='bp'?bpOf(c):k==='country'?c.country:k==='projects'?c.projects.length:k==='eq'?neq(c):under(c);
const bdg=(t,c)=>`<span class="q-tag" style="--c:${c}">${t}</span>`;
const custList=(cs,srt)=>{const n=60*(1+(V.rows||0));return`<ul class="q-cus">${(srt?sortBy('cu',cs,cuVal):cs).slice(0,n).map(c=>{const w=under(c),e=neq(c),b=bpOf(c);const mk=V.mg&&admin;return`<li class="q-cu${mk&&V.mg.keys.includes(c.key)?' sel':''}"><div class="q-cuh">${logo(c)}${mk?`<label class="q-mgc"><span><b>${esc(c.name)}</b><span class="q-cc">${esc(c.country||'No country')}</span></span><input type="checkbox" data-mgk="${esc(c.key)}"${V.mg.keys.includes(c.key)?' checked':''} aria-label="Select ${esc(c.name)}"></label>`:V.ren===c.key?`<form class="q-ren" data-f="ren" novalidate><label class="q-sr" for="q-ren">Customer name</label><input id="q-ren" value="${esc(V.renv)}" maxlength="120" autocomplete="off" aria-describedby="q-renerr"><span class="q-row"><button class="q-btn red sm">Save</button><button type="button" class="q-btn sm" data-renx>Cancel</button></span><small id="q-renerr" role="alert"></small></form>`:`<div><button type="button" class="q-all" data-cust="${esc(c.key)}">${esc(c.name)}</button><span class="q-cc">${c.country?flag(c.country)+esc(c.country):'No country'}</span></div>${admin&&db?`<button type="button" class="q-pen" data-ren="${esc(c.key)}" aria-label="Edit name of ${esc(c.name)}" title="Edit name"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500a1.800 1.800 0 0 1 2.600 0l.900.900a1.800 1.800 0 0 1 0 2.600L8.500 19zM14 6.500l3.500 3.500"/></svg></button>`:''}`}</div>${c.address?`<p title="${esc(c.address)}">${esc(c.address)}</p>`:'<p class="none">No address recorded</p>'}<dl><div><dt>Projects</dt><dd>${c.projects.length}</dd></div><div><dt>Equipment</dt><dd>${e}</dd></div><div><dt>BP number</dt><dd class="bp">${esc(b||'NA')}</dd></div></dl><div class="q-cuw"><span>Under warranty</span>${bdg(`${w} of ${e}`,w?'var(--ok)':'var(--mute)')}<i><u style="width:${e?w/e*100:0}%"></u></i></div></li>`}).join('')}</ul>${moreRow(n,cs.length)}`};
const CSORT=[['name','Name'],['country','Country'],['bp','BP number'],['projects','Most projects'],['eq','Most equipment'],['war','Most under warranty']];
/* Customer filters: one customer can have several values, for example two locations */
const cvals=(c,k)=>k==='country'?[c.country||'']:k==='war'?[c.projects.some(p=>p.machines.some(m=>['active','soon'].includes(status(m.warranty))))?'Yes':'No']:k==='size'?[c.projects.length>4?'5 or more':c.projects.length>1?'2 to 4':c.projects.length?'1':'None']:[...new Set(c.projects.flatMap(p=>p.machines.map(m=>m[k]||'')))];
const cpass=c=>CFL.every(([k])=>V.cf[k]==null||cvals(c,k).includes(V.cf[k]));
const csel=(all,k,l,short)=>{const n=new Map();for(const c of all)for(const v of cvals(c,k))n.set(v,(n.get(v)||0)+1);const o=[...n].sort((a,b)=>!a[0]-!b[0]||a[0].localeCompare(b[0],undefined,{numeric:true}));return`${short?'':`<label>${l}`}<select id="q-f-${k}" data-flt="${k}"${short?` aria-label="${l}"`:''}><option value="*">${short?`${l}: all`:'All'}</option>${o.map(([v,x])=>`<option value="=${esc(v)}"${V.cf[k]===v?' selected':''}>${v?esc(v):'NA'} (${x})</option>`).join('')}</select>${short?'':'</label>'}`};
const cfilters=all=>`<div class="q-flt" id="q-flt">${CFL.filter(([k])=>!['country','war'].includes(k)).map(([k,l])=>csel(all,k,l)).join('')}</div>`;
function chome(){
 const all=allCust(),list=[...all.values()],n=used().length,on=V.q.trim()||n,cs=cmatches().filter(cpass),q=V.q.trim(),btn='<button type="button" class="q-btn red" data-newcust="">Add customer</button>',vs='<button type="button" class="q-btn" data-cust="_">View sample customer</button>';let body;
 if(down)body=`<p class="q-msg bad">${esc(down)}</p><div>${vs}</div>`;
 else if(!ready||!cready)body=skel('customers');
 else if(!all.size)body=`<section class="q-card"><h3>No customers saved yet</h3><p>Add a customer here. Customers also appear by themselves when you add or import a project with a customer name.</p><div class="q-row" style="margin-top:16px">${btn}${vs}</div></section>`;
 else body=top0('Customers',plural(all.size,'customer'),`${admin&&db?`<button type="button" class="q-btn${V.mg?' dark2':''}" data-mgon aria-pressed="${!!V.mg}">Merge customers</button>`:''}${btn}`)+frBar()+twinBar()+(V.mg?`<section class="q-card q-mgbar" id="q-mgbar">${mgBar()}</section>`:'')+`<section class="q-card q-tb"><div class="q-toolbar"><div class="q-ctl"><form data-f="cfind" role="search"><input type="search" id="q-search" value="${esc(V.q)}" placeholder="Search name, BP number, contact or project…" aria-label="Customer name, BP number, contact person, address or project number" autocomplete="off" spellcheck="false"></form>${csel(list,'country','Country',1)}${csel(list,'war','Under warranty',1)}<select id="q-sortcu" aria-label="Sort customers">${CSORT.map(([k,l])=>`<option value="${k}"${(V.sort.cu?.[0]||'name')===k?' selected':''}>Sort: ${l}</option>`).join('')}</select>${fbtn()}</div></div>${V.fopen?cfilters(list):''}<div id="q-live"><div class="q-count"><span role="status">${on?`${cs.length} of ${plural(all.size,'customer')}`:plural(all.size,'customer')}</span>${on?'<button type="button" class="q-link" data-clear>Clear search and filters</button>':''}</div>${cs.length?custList(cs,true):`<div class="q-empty"><p>${q&&!n?`Customer ${esc(q)} does not exist yet.`:'No matching records found.'}</p>${q&&!n?`<div class="q-row"><button type="button" class="q-btn red" data-newcust="${esc(q)}">Add this customer</button></div>`:''}</div>`}</div></section>`;
 return note()+body}
/* ---------- projects of a customer as boxes ----------
   A box shows the project in short. Open it to see its equipment, documents and pictures. Everyone can give a box a name. */
V.bxo=new Set();V.bxa=new Set();V.bxr='';
const PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500a1.800 1.800 0 0 1 2.600 0l.900.900a1.800 1.800 0 0 1 0 2.600L8.500 19zM14 6.500l3.500 3.500"/></svg>';
/* Each box is one folder in Google Drive. A document knows its folder path, for example Vietnam/93987 THP/Hau Giang/PJ231961/Start-up.
   Project boxes: the folder of the project, with its subfolders. The other folders of the customer get a box each.
   settings/boxes {n:{<customer>/<folder>: name}} keeps the names given to those other boxes. */
let boxNames={};V.bxg=new Map();
const relOf=(f,c)=>{const a=String(f.folder||'').split('/').map(x=>x.trim()).filter(Boolean),t=c&&tree.t?.[tree.c[c.key]],i=t?a.indexOf(t):-1;return a.slice(i>=0?i+1:2)};
const numsIn=t=>String(t).match(/\d{5,8}/g)||[];
function custBoxes(c){const by=new Map(c.projects.map(p=>[clean(p.project),p])),own=new Map(),other=new Map(),loose=[];
 for(const f of cdocs(c.key)){if(f.section==='logo')continue;const a=relOf(f,c);let p=null;for(let i=a.length-1;i>=0&&!p;i--)for(const n of numsIn(a[i]))if(by.has(n)){p=by.get(n);break}
  if(p){if(!own.has(p.key))own.set(p.key,[]);own.get(p.key).push(f)}else if(a.length){if(!other.has(a[0]))other.set(a[0],[]);other.get(a[0]).push(f)}else loose.push(f)}
 for(const x of dirsIn(x=>x.c===c.key&&!x.p)){const a=relOf({folder:x.f},c);if(a.length&&!a.some(t=>numsIn(t).some(n=>by.has(n)))&&!other.has(a[0]))other.set(a[0],[])}
 return{own,other,loose}}
const byNew=(a,b)=>String(b.at).localeCompare(String(a.at)),foldOf=p=>tree.t?.[tree.p[p.key]]||'';
/* A project whose folder is not linked yet: its name is read from the folder path of its documents */
const foldIn=(fs,c,p)=>{for(const f of fs)for(const t of relOf(f,c))if(numsIn(t).includes(p.project)&&/[^\d\s]/.test(t.replace(p.project,'')))return t;return''};
const boxFiles=(p,more=[])=>[...docsOf(p.key),...more].filter(f=>!['nameplate','logo'].includes(f.section)).sort(byNew);
/* One drop-down line. Its content is only built when it is open. V.bxg keeps what a person opened or closed */
const drop=(key,def,cls,head,body)=>{const on=V.bxg.get(key)??def,mk=on||eager;return`<details class="q-dd ${cls}" data-bxg="${esc(key)}"${on?' open':''}><summary><i class="q-ch" aria-hidden="true"></i>${head}</summary>${mk?`<div class="q-ddb">${body()}</div>`:''}</details>`};
/* ---------- the three menus of a serial number and of a project ----------
   Each menu is a folder in Google Drive, inside the folder of the serial number or project: Service issue, Documents, AMS projects.
   files/<id>: menu = which of the three, issue = the folder inside Service issue or AMS projects, pid = the picture of a report, pics = the pictures a report uses,
   copy and curl = the second copy of a report in the shared Service report folder. Older files have no menu: their folder path or document type decides. */
const MENUS=[['issue','Service issue',/^(\d+[.)_\s-]*)?service issues?$/i],['doc','Documents',/^(\d+[.)_\s-]*)?documents?$/i],['ams','AMS projects',/^(\d+[.)_\s-]*)?ams( projects?)?$/i]],menuName=k=>MENUS.find(m=>m[0]===k)?.[1]||'Documents';
const menuFor=f=>f.menu||(f.section==='report'?'issue':'doc');
function placeIn(f){const a=String(f.folder||'').split('/').map(x=>x.trim()).filter(Boolean);for(const k of['issue','ams','doc']){const re=MENUS.find(m=>m[0]===k)[2],i=a.findIndex(x=>re.test(x));if(i>=0&&(k!=='doc'||!f.menu||f.menu==='doc'))return[k,a.slice(i+1)]}
 if(f.menu)return[f.menu,f.issue?f.issue.split('/'):f.menu==='doc'?[dname(f)]:[]];if(f.section==='report'&&f.rep)return['issue',[f.name.replace(/\.pdf$/i,'')]];
 const ks=[clean(f.serial),f.project].filter(x=>x&&x.length>3);let j=-1;a.forEach((x,n)=>{if(ks.some(k=>clean(x).includes(k)))j=n});const rest=j>=0?a.slice(j+1):[];return[f.section==='report'?'issue':'doc',rest.length?rest:f.section==='report'?[]:[dname(f)]]}
/* Folders that people make in a menu, also empty ones. settings/menus {n:{<project>|<serial>|<menu>|<folder>/<folder>: id of the folder in Google Drive, or 1 until it is made there}} */
/* Folders in Google Drive that hold no file yet: settings/dirs {n:{<id of the folder>:{p project, s serial number, c customer, f path}}}. Folders with files are known from the files */
let dirs={};const dirsIn=fn=>Object.values(dirs).filter(fn);let menuDirs={};const pathOf=t=>String(t||'').split('/').map(x=>x.trim()?safe(x):'').filter(Boolean).slice(0,6).join('/');
const dirKey=(at,k,path)=>[at.key,clean(at.serial),k,path].join('|'),dirList=()=>[...Object.keys(menuDirs),...pend.filter(x=>Array.isArray(x.data?.fold)).map(x=>x.data.fold.join('|'))].map(x=>{const a=x.split('|');return{key:a[0],serial:a[1],k:a[2],path:a.slice(3).join('|')}});
const setFold=async(key,v)=>{const x=await db.doc('settings/menus').get(),n={...(x.exists?x.data().n:{})};if(v)n[key]=n[key]&&v===1?n[key]:v;else delete n[key];await put(()=>db.doc('settings/menus').set({n}));menuDirs=n};
const leaf=()=>({fs:[],sub:new Map(),n:0});
/* The file lists of the three menus. In a project, files of one serial number are in a folder with that number */
function menuTrees(fs,at){const o=Object.fromEntries(MENUS.map(([k])=>[k,leaf()])),own=clean(at.serial),walk=(k,sn,a,f)=>{let t=o[k];if(f)t.n++;for(const[i,x]of[...(sn?['Serial number '+sn]:[]),...a].entries()){if(!t.sub.has(x))t.sub.set(x,leaf());t=t.sub.get(x);if(sn&&!i)t.sn=sn;if(f)t.n++}if(f)t.fs.push(f)};
 for(const f of fs){const[k,a]=placeIn(f);walk(k,!own&&f.serial&&clean(f.serial)!==f.project?f.serial:'',a,f)}
 for(const x of dirsIn(x=>x.p===at.key&&(!own||clean(x.s)===own))){const[k,a]=placeIn({folder:x.f,serial:x.s,project:x.p,section:'general',name:''}),z=x.f.split('/').pop().trim();if(a.length&&a[a.length-1]===z)walk(k,!own&&x.s&&clean(x.s)!==x.p?x.s:'',a,null)}
 const ms=projects.get(at.key)?.machines||[];for(const x of dirList())if(x.key===at.key&&o[x.k]&&x.path&&(!own||x.serial===own))walk(x.k,own||!x.serial?'':ms.find(m=>clean(m.serial)===x.serial)?.serial||x.serial,x.path.split('/'));return o}
const tailOf=(at,k)=>(at.serial?'Serial '+safe(at.serial):'Project '+safe(projects.get(at.key)?.project||at.key))+'/'+menuName(k),menuDir=(at,k)=>{const f=cfg?.folders||{},t='/'+tailOf(at,k),x=Object.keys(f).find(y=>y.endsWith(t)&&y.split('/').length<7);return x?f[x]:''};
let eager=false;/* in the serial number window every part is built at once */
const upIn=(k,fold,label,cls='',sn='')=>`<label class="q-btn ${cls}">${label}<input type="file" data-popup="auto" data-pmenu="${k}" data-pfold="${esc(fold)}" data-psn="${esc(sn)}" multiple${busy?' disabled':''}></label>`;
function menus(at,fs,sample){const id='M|'+at.key+'|'+at.serial,t=menuTrees(fs.slice().sort(byNew),at),up=!sample&&canUp(),link=k=>{if(sample||!admin||!mcp)return'';const x=menuDir(at,k);return x?`<a class="q-btn" href="https://drive.google.com/drive/folders/${encodeURIComponent(x)}" target="_blank" rel="noopener">Open folder in Google Drive</a>`:`<button type="button" class="q-btn" data-mkmenu="${k}">Create folder in Google Drive</button>`};
 /* a button that turns into a box for the name */
 const nf=(k,sn,path,cls='')=>{const w=JSON.stringify([k,sn,path]);return!up||!db||path.split('/').length>5?'':V.nf===w?`<form class="q-nf" data-nform novalidate><label class="q-sr" for="q-nfn">Name of the new folder</label><input id="q-nfn" value="${esc(V.nfv||'')}" maxlength="70" placeholder="${k==='ams'&&!path?'Name of the AMS project':'Name of the new folder'}" autocomplete="off"><button class="q-btn red ${cls}">Create</button><button type="button" class="q-btn ${cls}" data-nfx>Cancel</button><small id="q-nferr" role="alert"></small></form>`:`<button type="button" class="q-btn ${cls}" data-nf="${esc(w)}">${FPLUS}${k==='ams'&&!path?'New AMS project':'New folder'}</button>`};
 const part=(k,x,sn,path,key)=>{const names=[...x.sub].sort((a,b)=>k==='issue'&&!path?coll.compare(b[0],a[0]):coll.compare(a[0],b[0])),top=!path&&!(sn&&!at.serial);
  return names.map(([n,y],i)=>{const q=y.sn?'':(path?path+'/':'')+n,sn2=y.sn||sn,kk=key+'|'+n;return drop(kk,top&&k!=='doc'&&i===0&&names.length<4,top?'se':'fo',`${FICON}<b>${esc(n)}</b><span>${y.n?plural(y.n,'file'):'Empty'}</span>`,()=>`${part(k,y,sn2,q,kk)}${y.n||y.sub.size?'':'<p class="q-mute">This folder is empty.</p>'}${up?`<div class="q-row q-ftool">${q?upIn(k,q,'Add files or pictures','sm',sn2):''}${nf(k,sn2,q,'sm')}${q&&admin&&!y.n&&!y.sub.size?`<button type="button" class="q-btn sm" data-rmdir="${esc(JSON.stringify([k,sn2,q]))}">Remove folder</button>`:''}</div>`:''}`)}).join('')+(x.fs.length?top?`<div class="q-dd se q-loose">${foldHtml({...x,sub:new Map()},key)}</div>`:foldHtml({...x,sub:new Map()},key):'')};
 const empty={issue:'No service issue yet. When you create a service report, its folder appears here with the report and its pictures.',doc:'No documents yet.',ams:'No AMS project yet.'},sn=at.serial||'';
 const tools={issue:up?`<button type="button" class="q-btn red" data-mkrep>Create service report</button>`:'',doc:up?`<select id="q-psec" aria-label="Document type">${DSEC.filter(([x])=>!['report','logo'].includes(x)).map(([x,l])=>`<option value="${x}"${V.psec===x?' selected':''}>${l}</option>`).join('')}</select>${upIn('doc','','Add files','red',sn)}`:'',ams:''};
 return`<div class="q-menus">${MENUS.map(([k,l],i)=>sec(id+'|'+k,i===0,`<i class="q-num" aria-hidden="true">${i+1}</i>${l}`,t[k].n?plural(t[k].n,'file'):'',()=>`<div class="q-row q-mtool">${tools[k]}${nf(k,sn,'')}${k==='ams'&&up?upIn('ams','','Add files','',sn):''}${link(k)}</div>${t[k].n||t[k].sub.size?`<div class="q-mlist">${part(k,t[k],sn,'',id+'|'+k)}</div>`:`<p class="q-mute">${empty[k]}</p>`}`,'q-menu')).join('')}</div>`}
const FPLUS='<svg class="q-fp" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 6.500h6l2 2.500h9v9.500h-17zM12 11.500v4.500M9.750 13.750h4.500"/></svg>';
const reMenu=()=>V.sn?pop():draw(),nfBox=()=>V.sn?box:out;
function nfOpen(w){V.nf=w;V.nfv='';reMenu();$('q-nfn')?.focus()}
/* Makes one folder: first in the app, then in Google Drive */
async function nfSave(){const err=t=>{const e=$('q-nferr');if(e)e.textContent=t},i=$('q-nfn'),raw=i?.value.trim()||'';if(!raw)return err('Type a name.');if(blocked())return err(blocked());if(busy)return err('Please try again in a moment.');
 const[k,sn,up]=JSON.parse(V.nf),key=V.sn?V.sn.key:V.key,at={key,serial:sn},name=safe(raw),path=(up?up+'/':'')+name,same=x=>clean(x)===clean(name)&&x.toLowerCase()===name.toLowerCase();if(!sn&&/^serial number /i.test(name))return err('Please use another name.');
 let t=menuTrees(docsOf(key).filter(f=>!sn||clean(f.serial)===clean(sn)||!f.serial&&clean(sn)===key),at)[k];for(const x of up?up.split('/'):[])t=t?.sub.get(x);if([...(t?.sub.keys()||[])].some(same))return err('This folder exists already.');
 const b=nfBox().querySelector('[data-nform] .red');b.disabled=true;b.textContent='Creating…';busy=true;try{if(admin)await rush(()=>setFold(dirKey(at,k,path),1));else await rush(()=>inbox('update','projects/'+key,{fold:[key,clean(sn),k,path]}));busy=false}catch(e){busy=false;b.disabled=false;b.textContent='Create';return err('Not saved. '+why(e))}
 V.nf='';V.nfv='';const top='M|'+key+'|'+(V.sn?V.sn.serial:'')+'|'+k+(!V.sn&&sn?'|Serial number '+sn:''),id=[top,...path.split('/')].join('|');for(let x=top;;){V.bxg.set(x,true);if(x===id)break;x=id.slice(0,id.indexOf('|',x.length+1)<0?id.length:id.indexOf('|',x.length+1))}
 reMenu();const el=nfBox().querySelector(`[data-bxg="${CSS.escape(id)}"]`);if(el){el.scrollIntoView({block:'nearest',behavior:moving()?'smooth':'auto'});unfold(el.querySelector('.q-ddb'));el.querySelector('summary').focus({preventScroll:true})}
 toast(admin&&mcp?`Folder ${name} created.`:`Folder ${name} created. It goes to Google Drive when the admin opens the app.`);if(admin&&mcp)drivDirs().catch(()=>touch())}
/* Makes the folders in Google Drive that are only in the app so far */
let dirBusy=false;async function drivDirs(){if(!admin||!mcp||!cfgReady||dirBusy)return;dirBusy=true;try{for(const[key,v]of Object.entries(menuDirs)){if(typeof v==='string')continue;const[pk,sn,k,...a]=key.split('|'),p=projects.get(pk);if(!p||!MENUS.some(m=>m[0]===k))continue;const serial=sn?p.machines.find(m=>clean(m.serial)===sn)?.serial||sn:'';
  const id=await inLine(()=>folderId(partsOf({project:pk,serial,section:'other',menu:k,issue:a.join('|')}),{c:ckey(p.customer),p:pk,s:sn}));if(menuDirs[key])await setFold(key,id)}}finally{dirBusy=false}}
setInterval(()=>{if(!busy&&!scanning&&!syncing&&Object.values(menuDirs).includes(1))drivDirs().catch(()=>{})},60000);
/* Only an empty folder can be removed. In Google Drive it goes to the trash, if it is empty there too */
async function rmDir(w,b){if(!admin||busy||!sure(b,'Click again to remove'))return;const[k,sn,path]=JSON.parse(w),key=V.sn?V.sn.key:V.key,at={key,serial:sn},dk=dirKey(at,k,path),id=menuDirs[dk];busy=true;let kept=false;try{await rush(()=>setFold(dk,''));if(mcp&&typeof id==='string'){const x=(await gd('search_files',{query:`parentId = ${quote(id)}`,excludeContentSnippets:true,pageSize:1})).files||[];if(x.length)kept=true;else{await gd('trash_file',{fileId:id});checked.delete(id);const f={...(cfg.folders||{})};for(const q in f)if(f[q]===id)delete f[q];cfg={...cfg,folders:f};await db.doc('settings/drive').set(cfg)}}toast(kept?'Removed from the app. The folder in Google Drive has files, so it stays there.':'Folder removed.')}catch(e){toast('The folder was not removed completely. '+(NEED[e?.code]||e?.message||''))}busy=false;reMenu()}
/* Makes the three folders in Google Drive */
async function mkMenus(at,b){b.disabled=true;b.textContent='Creating the folders…';try{const p=projects.get(at.key),f={project:at.key,serial:at.serial,section:'other'};await inLine(async()=>{for(const[k]of MENUS){const a=partsOf({...f,menu:k});await folderId(a.slice(0,at.serial?4:3),{c:ckey(p.customer),p:at.key,s:clean(at.serial)})}});say('The three folders are ready in Google Drive.')}catch(e){say('The folders were not created. '+(NEED[e?.code]||e?.message||''),true)}V.sn?pop():draw()}
const FICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 6.500h6l2 2.500h9v9.500h-17z"/></svg>';
/* The files of a box as folders in folders, like in Google Drive. start gives the place of the box's own folder in the path */
function tree0(fs,c,start,more=[]){const root={fs:[],sub:new Map(),n:0};for(const f of fs){const a=relOf(f,c);let t=root;t.n++;for(const x of a.slice(start(a)+1)){if(!t.sub.has(x))t.sub.set(x,{fs:[],sub:new Map(),n:0});t=t.sub.get(x);t.n++}t.fs.push(f)}for(const x of more){const a=relOf({folder:x.f},c);let t=root;for(const y of a.slice(start(a)+1)){if(!t.sub.has(y))t.sub.set(y,{fs:[],sub:new Map(),n:0});t=t.sub.get(y)}}return root}
function foldHtml(t,id,path=''){const key=id+'|f'+path,all=V.bxa.has(key),ds=t.fs.filter(f=>!isPic(f)),ps=t.fs.filter(isPic),N=all?1e4:10,M=all?1e4:6,few=t.n<=6;
 return[...t.sub].sort((a,b)=>coll.compare(a[0],b[0])).map(([k,x])=>{let name=k,q=path+'/'+k;/* folders that only hold one other folder are shown in one line */while(!x.fs.length&&x.sub.size===1){const[k2,y]=[...x.sub][0];name+=' / '+k2;q+='/'+k2;x=y}return drop(id+'|f'+q,few,'fo',`${FICON}<b>${esc(name)}</b><span>${x.n?plural(x.n,'file'):'Empty'}</span>`,()=>foldHtml(x,id,q)||'<p class="q-mute">This folder is empty.</p>')}).join('')
 +(ds.length?`<ul class="q-fl">${ds.slice(0,N).map(f=>`<li>${ext(f)}<span class="nm">${fileLink(f)}</span><span class="q-mute">${dname(f)}, ${show(f.at)}</span>${f.id&&admin?`<button type="button" class="q-btn sm" data-delfile="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">Remove</button>`:''}</li>`).join('')}</ul>`:'')
 +(ps.length?`<div class="q-pics">${ps.slice(0,M).map(tile).join('')}</div>`:'')
 +(ds.length>10||ps.length>6?`<button type="button" class="q-btn sm" data-bxall="${esc(key)}">${all?'Show fewer':`Show all ${t.fs.length} files`}</button>`:'')}
/* The main machine of a project comes first: a system or mold before its chiller, dryer and so on */
const mainM=m=>/hy\s?pet|hy\s?cap|hylectric|next\s?pet|g-?pet|hpp|index/i.test(m.model)&&!/dry|chill|dehumid|load|handling|dos/i.test(m.model)?0:/mold|mould|conversion|hot runner|cold half/i.test(m.model)?1:2;
const byMain=(a,b)=>mainM(a)-mainM(b)||String(a.alias||'~').localeCompare(String(b.alias||'~'),undefined,{numeric:true})||coll.compare(a.serial,b.serial);
/* A readable name: the name a person gave, or the words of the folder name without the project number, or the main machine */
function boxName(p,ms,fold){if(p.title)return p.title;const w=String(fold||'').replace(new RegExp(`(?:\\b(?:PJ|project|pj\\.?)\\s*#?\\s*[-:]?\\s*)?${p.project.replace(/[^\w]/g,'\\$&')}`,'ig'),' ').replace(/\b(?:PJ|project)\s*$/i,'').replace(/\s+/g,' ').replace(/^[\s,._–-]+|[\s,._–-]+$/g,'');const m=[...ms].sort(byMain).map(m=>String(m.model||'').trim()).find(x=>/[a-z]/i.test(x)&&x.length>1)||'',v=w.replace(/^(and|of|for|&)\s+/i,'');
 /* Words such as Mold, 21g or SN4101408 say little alone, so the machine is put before them */
 if(v.length<2||m.toLowerCase().includes(v.toLowerCase()))return m;return/[^\W\d_]{4,}/u.test(v.replace(/\b(mold|mould)\b/ig,''))||!m?v:`${m}, ${v}`}
function boxIn(p,ms,fs,id,c,fold){const fid=tree.p[p.key],na='<span class="q-mute">NA</span>',wl=(e,t)=>day(e)?`${show(e)} ${t}`:na,f=(l,v)=>`<div><dt>${l}</dt><dd>${v||na}</dd></div>`;
 /* One row for each serial number. Everything else is in the details of the serial number */
 const eq=m=>`<tr data-eqrow><td data-l="Model" class="nm"><b>${esc(String(m.model||'').trim().length>1?m.model:'Model not recorded')}</b>${m.alias?`<small>${esc(m.alias)}</small>`:''}</td><td data-l="Serial number"><button type="button" class="q-link" data-pop="${esc(m.serial)}" data-pk="${p.key}" aria-label="Open details of serial number ${esc(m.serial)}">${esc(m.serial)}</button></td><td data-l="Delivery date">${day(m.delivery)?show(m.delivery):na}</td><td data-l="Labor warranty"><span class="q-eqw">${wl(m.labor,tag(m.labor))}</span></td><td data-l="Part warranty"><span class="q-eqw">${wl(m.warranty,tag(m.warranty))}</span></td></tr>`;
 const t=tree0(fs,c,a=>{for(let i=a.length-1;i>=0;i--)if(fold&&a[i]===fold||numsIn(a[i]).includes(p.project))return i;return-1},dirsIn(x=>x.p===p.key));
 return`<div class="q-bxin">${drop(id+'|E',true,'se',`<b>Equipment</b><span>${ms.length}</span>`,()=>ms.length?`<table class="q-l q-eqt"><thead><tr>${['Model','Serial number','Delivery date','Labor warranty','Part warranty'].map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${[...ms].sort(byMain).map(eq).join('')}</tbody></table>`:'<p class="q-mute">No equipment yet.</p>')}
 ${drop(id+'|D',true,'se',`<b>Documents</b><span>${fs.length}</span>`,()=>fs.length||t.sub.size?foldHtml(t,id):`<p class="q-mute">${fid?'No documents in this folder yet.':'This project has no folder in Google Drive yet.'}</p>`)}
 <div class="q-row"><button type="button" class="q-btn" data-open="${p.key}">Open project page</button>${admin&&fid?`<a class="q-btn" href="https://drive.google.com/drive/folders/${encodeURIComponent(fid)}" target="_blank" rel="noopener">Open folder in Google Drive</a>`:''}</div></div>`}
/* One box. name = the name given by a person, fold = the name in Google Drive */
const boxLi=({id,name,own,over,fold,line,stats,inner,edit,hint})=>{const on=V.bxo.has(id),ren=V.bxr===id;return`<li class="q-bx${on?' on':''}"><div class="q-bxh">${ren?`<form class="q-ren" data-f="bxren" novalidate><label class="q-sr" for="q-bxn">Name of ${esc(over||fold)}</label><input id="q-bxn" value="${esc(own)}" maxlength="80" placeholder="${esc(hint||fold||'')}" autocomplete="off"><span class="q-row"><button class="q-btn red sm">Save</button><button type="button" class="q-btn sm" data-bxrenx>Cancel</button></span><small id="q-bxerr" role="alert"></small></form>`
   :`<button type="button" class="q-bxo" id="q-bx-${esc(id)}" data-bxo="${esc(id)}" aria-expanded="${on}"><i class="q-ch" aria-hidden="true"></i><span>${over?`<span class="q-sr">Project </span><b class="n">${esc(over)}</b>`:''}${name?`<b title="${esc([name,line].filter(Boolean).join(', '))}">${esc(name)}</b>`:`<small>${esc(line||'No name yet')}</small>`}</span></button>${edit?`<button type="button" class="q-pen" data-bxren="${esc(id)}" aria-label="Change the name of ${esc(over||name)}" title="Change name">${PEN}</button>`:''}`}</div>
  ${on&&fold&&fold!==name?`<p class="q-bxp">Folder in Google Drive: ${esc(fold)}</p>`:''}<div class="q-bxt">${stats(on)}</div>${on?inner():''}</li>`};
/* Sorting of the boxes, kept in this browser. by: n = project number, t = name. A second press turns the order around */
let bxSort={by:'n',up:true};try{const o=JSON.parse(localStorage.getItem('q-bxsort'));if(['n','t'].includes(o?.by))bxSort={by:o.by,up:o.up!==false}}catch{}
const bxSorter=()=>`<div class="q-bxsort" role="group" aria-label="Sort projects"><span>Sort by</span>${[['n','Project number'],['t','Name']].map(([k,l])=>{const on=bxSort.by===k;return`<button type="button" data-bxsort="${k}" id="q-bxs-${k}" aria-pressed="${on}"${on?` title="${bxSort.up?(k==='n'?'Smallest first':'A to Z'):k==='n'?'Largest first':'Z to A'}. Press again to turn around."`:''}>${l}${on?`<i aria-hidden="true">${bxSort.up?'↑':'↓'}</i><span class="q-sr">, ${bxSort.up?'ascending':'descending'}</span>`:''}</button>`}).join('')}</div>`;
function projBoxes(c,only,at='',bx=custBoxes(c)){const dir=bxSort.up?1:-1,num=(a,b)=>coll.compare(a.p.project,b.p.project),ps=[...(only?new Set(only.map(r=>r[0])):c.projects)].map(p=>{const ms=only?only.filter(r=>r[0]===p&&r[1]).map(r=>r[1]):p.machines,id=p.key+'|'+at,fs=boxFiles(p,bx.own.get(p.key)),n=count(ms),w=n.active+n.soon,fold=foldOf(p)||foldIn(fs,c,p),nm=boxName(p,ms,fold);return{p,ms,id,fs,w,fold,nm}}).sort((a,b)=>bxSort.by==='n'?num(a,b)*dir:!a.nm-!b.nm||coll.compare(a.nm,b.nm)*dir||num(a,b));
 return`<ul class="q-bxs">${ps.map(({p,ms,id,fs,w,fold,nm})=>{const md=[...new Set([...ms].sort(byMain).map(m=>String(m.model||'').trim()).filter(x=>x.length>1&&!nm.toLowerCase().startsWith(x.toLowerCase())))];
  return boxLi({id,own:p.title,name:nm,over:p.project,fold,hint:'e.g. Line 3, 500 ml water',edit:!p.sample&&db,line:md.length?md.slice(0,2).join(', ')+(md.length>2?` and ${md.length-2} more`:''):!ms.length?'No equipment yet':nm?'':'Model not recorded',stats:on=>`<span><b>${ms.length}</b> equipment</span><span><b>${fs.length}</b> ${fs.length===1?'doc':'docs'}</span>${w||on&&ms.length?bdg(w?`${w} under warranty`:'No warranty',w?'var(--ok)':'var(--mute)'):''}`,inner:()=>boxIn(p,ms,fs,id,c,fold)})}).join('')}</ul>`}
/* Folders of the customer that belong to no project, for example Contracts or Meeting note */
function otherBoxes(c,bx){const nmO=k=>boxNames[c.key+'/'+k]||k,l=[...bx.other].sort((a,b)=>coll.compare(nmO(a[0]),nmO(b[0]))*(bxSort.by==='t'&&!bxSort.up?-1:1));if(!l.length)return'';
 return`<section class="q-card"><h3>Other folders</h3><p class="q-mute" style="margin-bottom:14px">Folders in Google Drive that do not belong to one project.</p><ul class="q-bxs">${l.map(([k,a])=>{const id='@'+c.key+'/'+k,fs=[...a].sort(byNew),t=tree0(fs,c,()=>0,dirsIn(x=>x.c===c.key&&!x.p&&relOf({folder:x.f},c)[0]===k)),names=[...t.sub.keys()].sort(coll.compare),own=boxNames[c.key+'/'+k]||'';return boxLi({id,own,name:own||k,over:'',fold:k,edit:!!db,line:names.length?names.join(', '):'',stats:()=>`<span><b>${fs.length}</b> ${fs.length===1?'doc':'docs'}</span>${names.length?`<span><b>${names.length}</b> ${names.length===1?'subfolder':'subfolders'}</span>`:''}`,inner:()=>`<div class="q-bxin">${foldHtml(t,id)}</div>`})}).join('')}</ul></section>`}
/* Feedback on causes in the troubleshooting guide: settings/votes, one entry for each cause. The admin's window writes it; what another person says comes through the inbox */
let votes={},voting=Promise.resolve();const cleanVote=d=>{const t=(x,n)=>String(x||'').replace(/\s+/g,' ').trim().slice(0,n);return/^v[a-z0-9]{4,16}$/.test(d?.id||'')&&['a','m','n',''].includes(d.v)&&t(d.c,1)?{id:d.id,v:d.v,q:t(d.q,300),t:t(d.t,80),c:t(d.c,300),sn:t(d.sn,40),f:(Array.isArray(d.f)?d.f:[]).slice(0,6).map(x=>t(x,300)).filter(Boolean)}:null};
const withVote=(all,uid,d)=>{const{id,v,...x}=d,o=all[id],u={...(o?.u||{})};if(v)u[uid]=v;else delete u[uid];const n={...all};if(Object.keys(u).length)n[id]={...(o||x),u,at:Date.now()};else delete n[id];return n};
const setVote=(uid,d)=>voting=voting.catch(()=>{}).then(async()=>{const s=await db.doc('settings/votes').get();let n=withVote(s.exists?structuredClone(s.data().v||{}):{},uid,d);const l=Object.entries(n);if(l.length>500)n=Object.fromEntries(l.sort((a,b)=>b[1].at-a[1].at).slice(0,500));await put(()=>db.doc('settings/votes').set({v:n}));votes=n});
/* Solutions that people saved after they fixed a problem: settings/solutions {v:{id:{q,t,c,f,sn,m,by,at,files,dr}}}. files: n name, y type, s size, a kept in the app, d in Google Drive.
   The admin's window also puts each one in its own folder in Google Drive, in "Troubleshooting solutions" inside the folder that the troubleshooting guide searches */
const SOLROOT='1P0B26V_Cm5YBNzeEiwjVnLTSdeyc63lu';let sols={},solq=Promise.resolve(),solBusy=false;const solTry=new Map();
const cleanSol=d=>{const t=(x,n)=>String(x||'').trim().slice(0,n);return/^s[a-z0-9]{6,24}$/.test(d?.id||'')&&t(d.q,1)&&t(d.f,1)?{q:t(d.q,300),t:t(d.t,80),c:t(d.c,300),f:t(d.f,1500),sn:t(d.sn,40),m:t(d.m,80),files:(Array.isArray(d.files)?d.files:[]).slice(0,10).map(x=>({n:safe(x?.n).slice(0,90),y:/^[\w.+-]+\/[\w.+-]+$/.test(x?.y||'')?x.y.slice(0,90):'application/octet-stream',s:+x?.s||0,a:/^[\w-]{1,100}$/.test(x?.a||'')?x.a:''})).filter(x=>x.a)}:null};
const editSols=fn=>solq=solq.catch(()=>{}).then(async()=>{const s=await db.doc('settings/solutions').get(),n=s.exists?structuredClone(s.data().v||{}):{};fn(n);const l=Object.entries(n);const v=l.length>250?Object.fromEntries(l.sort((a,b)=>b[1].at-a[1].at).slice(0,250)):n;await put(()=>db.doc('settings/solutions').set({v}));sols=v});
const keptBlob=async id=>{const r=await fetch(await self.QStore.load(id));if(!r.ok)throw Error('not found');return r.blob()};
const solText=e=>[`Solved problem: ${e.q}`,'',...(e.sn?['Serial number: '+e.sn+(e.m?` (${e.m})`:'')]:[]),`Date: ${new Date(e.at).toISOString().slice(0,10)}`,...(e.t?['Subject: '+e.t]:[]),'','Root cause:',e.c||'Not recorded','','Solution:',e.f,'',...(e.files.length?['Files in this folder:',...e.files.map(x=>'- '+x.n)]:[])].join('\r\n');
/* Sends one solution to Google Drive. have: files that are still in this window */
const pushSol=(id,have={})=>inLine(async()=>{const e=sols[id];if(!e||!mcp)return 0;const now=async fn=>{fn(e);await editSols(n=>{if(n[id])fn(n[id])})};
 if(!e.dr){const base=await alive(SOLROOT)?SOLROOT:await rootId(),root=await findOrMake('Troubleshooting solutions',base),d=await gd('create_file',{title:safe([new Date(e.at).toISOString().slice(0,10),e.sn,e.q].filter(Boolean).join(' ')),contentMimeType:FOLDER,parentId:root});if(!d.id)throw Error('Google Drive did not return the folder.');await now(x=>x.dr=d.id)}
 if(!e.tx){const x=await sendFile(safe('Solution '+e.q).slice(0,80)+'.txt',e.dr,'text/plain',new Blob([solText(e)],{type:'text/plain'}));if(!x.id)throw Error('Google Drive did not confirm the file.');await now(y=>y.tx=x.id)}
 let miss=0;for(const[i,f]of e.files.entries()){if(f.d)continue;try{let b=have[i]||await keptBlob(f.a);if(b.type!==f.y)b=new Blob([b],{type:f.y});let x;try{x=await sendFile(f.n,e.dr,f.y,b)}catch(er){if(!er?.tooBig||!/^image\//.test(f.y))throw er;x=await sendFile(f.n,e.dr,'image/jpeg',await shrink(b))}if(!x.id)throw Error('x');await now(y=>{if(y.files[i])y.files[i].d=x.id})}catch(er){if(NEED[er?.code])throw er;miss++}}return miss});
/* What came from other people, or was saved while Google Drive was not connected */
async function pushSols(){if(!admin||!mcp||!cfgReady||solBusy)return;const l=Object.entries(sols).filter(([id,e])=>(solTry.get(id)||0)<3&&(!e.dr||!e.tx||e.files.some(f=>!f.d&&f.a)));if(!l.length)return;solBusy=true;
 try{const k=await Promise.resolve(db.doc('settings/sollock').acquire?.({holder:TAB,ttlMs:60000})).catch(()=>null);if(k&&k.acquired===false)return;for(const[id]of l){solTry.set(id,(solTry.get(id)||0)+1);await pushSol(id)}}catch{}finally{solBusy=false}}
setInterval(()=>pushSols(),45000);
const setBox=async(k,v)=>{const s=await db.doc('settings/boxes').get(),n={...(s.exists?s.data().n:{})};if(v)n[k]=v;else delete n[k];await put(()=>db.doc('settings/boxes').set({n}));boxNames=n};
document.addEventListener('toggle',e=>{const k=e.target.dataset?.bxg;if(k==null||!e.target.isConnected)return;const o=e.target.open,hit=tapK===k;if(hit)tapK=null;if(V.bxg.get(k)!==o){V.bxg.set(k,o);if(o&&!e.target.querySelector('summary~*')){draw();out.querySelector(`[data-bxg="${CSS.escape(k)}"] summary`)?.focus({preventScroll:true})}}if(o&&hit)unfold((box.contains(e.target)?box:out).querySelector(`[data-bxg="${CSS.escape(k)}"]>summary+*`))},true);
async function bxSave(){const id=V.bxr,k=id.split('|')[0],ok=id[0]==='@'?id.slice(1):'',p=ok?{title:boxNames[ok]||''}:projects.get(k),i=$('q-bxn');if(!p||!i)return;const v=i.value.trim().replace(/\s+/g,' ').slice(0,80),bs=[...i.form.querySelectorAll('button')];if(v===p.title){V.bxr='';return bxBack(id)}bs.forEach(b=>b.disabled=true);
 try{if(blocked())throw Error(blocked());if(ok){if(admin)await rush(()=>setBox(ok,v));else{await rush(()=>inbox('update','customers/'+ok.split('/')[0],{box:[ok,v]}));boxNames={...boxNames,[ok]:v}}}else{await rush(()=>store('projects/'+k).update({title:v}));projects.set(k,{...projects.get(k),title:v})}V.bxr='';bxBack(id);touch();toast(v?'Name saved.':'Name removed. The box shows the folder name again.')}catch(e){bs.forEach(b=>b.disabled=false);$('q-bxerr').textContent='Not saved. '+why(e)}}
const bxBack=id=>{draw();$('q-bx-'+id)?.focus({preventScroll:true})};
function bxClick(d){if('bxsort'in d){const k=d.bxsort;bxSort=bxSort.by===k?{by:k,up:!bxSort.up}:{by:k,up:true};try{localStorage.setItem('q-bxsort',JSON.stringify(bxSort))}catch{}glide(draw);$('q-bxs-'+k)?.focus({preventScroll:true});return true}
 if('bxo'in d){const on=!V.bxo.has(d.bxo);on?V.bxo.add(d.bxo):V.bxo.delete(d.bxo);V.bxr='';const go1=()=>{glide(()=>bxBack(d.bxo));if(on)unfold($('q-bx-'+d.bxo)?.closest('li').querySelector('.q-bxin'))};if(!on){const x=$('q-bx-'+d.bxo)?.closest('li').querySelector('.q-bxin');if(x){fold(x,go1);return true}}go1();if(on){const p=d.bxo[0]!=='@'&&project(d.bxo.split('|')[0]);if(admin&&p)previews(boxFiles(p).filter(isPic).slice(0,6));$('q-bx-'+d.bxo)?.closest('li').scrollIntoView({block:'nearest',behavior:moving()?'smooth':'auto'})}return true}
 if('bxall'in d){V.bxa.has(d.bxall)?V.bxa.delete(d.bxall):V.bxa.add(d.bxall);draw();return true}
 if('bxren'in d){V.bxr=d.bxren;draw();$('q-bxn')?.focus();$('q-bxn')?.select();return true}
 if('bxrenx'in d){const id=V.bxr;V.bxr='';bxBack(id);return true}}
/* ---------- plants of a customer ---------- */
const pid=k=>'q-pl-'+(k||'none');
/* Every part of the customer page opens and closes like a menu. What a person opened stays as it is while the app is open */
const sec=(key,def,title,sub,body,cls='',attr='')=>{const on=V.bxg.get(key)??def,mk=on||eager;return`<details class="q-card q-sec ${cls}" data-bxg="${esc(key)}"${attr}${on?' open':''}><summary><i class="q-ch" aria-hidden="true"></i><h3>${title}</h3>${sub?`<span>${sub}</span>`:''}</summary>${mk?`<div class="q-secb">${body()}</div>`:''}</details>`};
/* The same for a part that is already built as <section><h3>…</h3>…</section> */
const tog=(key,html,def=false,sub='')=>{const m=/^\s*<section class="([^"]*)"([^>]*)>\s*<h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*)<\/section>\s*$/.exec(html||'');if(m)return sec(key,def,m[3],sub,()=>m[4],m[1].replace('q-card','').trim(),m[2]);
 const w=/^\s*<section class="([^"]*)"([^>]*)>\s*(<div class="q-row sp"[^>]*>)<h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*)<\/section>\s*$/.exec(html||'');return w?sec(key,def,w[4],sub,()=>w[3]+'<span></span>'+w[5],w[1].replace('q-card','').trim(),w[2]):html||''};
/* The plant that is shown under the plant boxes: undefined = the first one, null = none */
V.plb=new Map();const plSel=(c,all)=>{const k=V.plb.get(c.key);return k===null?null:all.find(x=>x.key===k)||all[0]};
function plantCards(c,pl,bx){
 const ed=(k,l)=>c.sample?'':`<button type="button" class="q-btn" data-editplant="${esc(k)}">${l}</button>`,projs=x=>new Set(x.rows.map(r=>r[0])).size,eqs=x=>x.rows.filter(r=>r[1]).length;
 const card=x=>{const ms=x.rows.map(r=>r[1]).filter(Boolean),n=count(ms),bp=plantBp(x),f=(l,v)=>v?`<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`:'',who=[x.contact,x.phone,x.email].filter(Boolean).join(', ');
  return`<div class="q-plant q-plp" id="${pid(x.key)}" tabindex="-1" role="region" aria-label="Plant ${esc(x.key?x.name:'not recorded')}"><div class="q-row sp"><h3>${x.key?esc(x.name):'Plant not recorded'}</h3>${x.rows.length>1?bxSorter():''}</div>${`${x.key?`<div class="q-plh"><dl class="q-dl"><div><dt>Address</dt><dd>${x.address?esc(x.address):'<span class="q-mute">No address recorded</span>'}</dd></div><div><dt>BP number</dt><dd>${bp?esc(bp):'<span class="q-mute">NA</span>'}</dd></div>${f('Contact',who)}${f('Also called',x.also)}${f('Notes',x.notes)}</dl>${ed(x.key,'Edit plant')}</div>`:'<p>These projects have no equipment yet, or their equipment has no plant name. Open a project to fill in the plant.</p>'}
  ${x.rows.length?projBoxes(c,x.rows,x.key||'-',bx):'<p class="q-mute">No equipment is linked to this plant yet.</p>'}`}</div>`};
 const all=[...pl,...pl.rest.rows.length?[pl.rest]:[]];
 const on=plSel(c,all);
 const pbox=x=>{const ms=x.rows.map(r=>r[1]).filter(Boolean),n=count(ms),w=n.active+n.soon,o=x===on;return`<li class="q-bx pl${o?' sel':''}"><button type="button" class="q-bxo" id="q-plb-${esc(pid(x.key))}" data-toplant="${esc(x.key)}" aria-expanded="${o}">${ic(x.key?'plant':'ask')}<b>${x.key?esc(x.name):'Plant not recorded'}</b><small>${plural(projs(x),'project')}, ${ms.length} equipment</small>${w?bdg(`${w} under warranty`,'var(--ok)'):''}</button></li>`};
 return sec('S|'+c.key+'|plants',true,`Plants (${pl.length})`,'',()=>`<ul class="q-bxs q-pls">${all.map(pbox).join('')}</ul>${on?'':'<p class="q-say">Choose a plant to see its projects.</p>'}<div class="q-row q-bact">${ed('+','Add plant')}</div>`,'q-band')+(on?card(on):'')}
/* Small line icons of the customer page */
const IC={plant:'<path d="M3 21V10l6 4v-4l6 4V5h4l2 16z"/><path d="M8 18h2M14 18h2"/>',ask:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',id:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h4M7 14h10"/>',pin:'<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.500"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',tel:'<path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',gauge:'<path d="M4 17a8 8 0 1 1 16 0z"/><path d="M12 17l4-5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',drop:'<path d="M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3z"/>',plate:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h10M7 14h6"/>',mach:'<path d="M4 18.500v-7l5 3v-3l5 3v-8h6v12z"/>',date:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',who:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>',note:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/>'},ic=k=>`<i class="q-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${IC[k]}</svg></i>`;
/* A mold is found by its model text: mold, number of cavities or cold half. Not counted: a hot runner alone, conversions, and machines that only dry or cool a mold */
const isMold=m=>{const t=String(m.model||'');return/\bmou?ld\b|\d\s*-?\s*cav|cold\s*half|(?:\b|\de?|SCM)CH\b/i.test(t)&&!/dehumid|conver|cnv|heat config|core plate|\bkit\b|chiller|dryer|drying|core change/i.test(t)&&(!/hot\s*runner|\bHR\b/i.test(t)||/\bmou?ld\b|cold\s*half|(?:\b|\de?|SCM)CH\b/i.test(t))};
function cdash(c){
 const pl=plantsOf(c),bx=custBoxes(c),many=pl.length>1||pl.some(x=>x.saved);
 const ms=c.projects.flatMap(p=>p.machines),n=count(ms),all=cdocs(c.key),pics=all.filter(isPic),fs=all.filter(f=>f.section!=='logo'&&!isPic(f)),empty=[],row=(l,v,k)=>!v&&(empty.push(l),1)?'':`<div>${'<dt>'+ic(k)+l}</dt><dd>${v?/^https:\/\/[^\s"<>]+$/.test(v)?`<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>`:esc(v):'<span class="q-mute">NA</span>'}</dd></div>`;
 return`<div class="q-row sp"><button type="button" class="q-btn" data-chome>Back to customers</button>${c.sample?'':`<div class="q-row">${drvBtn()}<button type="button" class="q-btn red" data-editcust>Edit customer</button></div>`}</div>${frBar()}${chero(c)}${c.sample?'<p class="q-msg">Sample customer. The data is invented and nothing here is saved.</p>':''}${note()}
 <div class="q-ctop">${tog('S|'+c.key+'|over',`<section class="q-card q-cov"><h3>Overview</h3><dl>${row('BP number',bpOf(c),'id')}${row(pl.length>1?'Head office address':'Address',c.address,'pin')}${row('Country',c.country,'globe')}${row('Phone',c.phone,'tel')}${row('Email',c.email,'mail')}${row('Website',c.website,'globe')}${row('Tax code',c.tax,'id')}${c.aka?row('Also called',akaList(c).join(', '),'note'):''}${row('Notes',c.notes,'note')}<div><dt>${ic('who')}Contact person${c.contacts.length>1?'s':''}</dt>${c.contacts.length?c.contacts.map(x=>`<dd class="q-who"><b>${esc(x.name||'No name')}</b>${x.role?`, ${esc(x.role)}`:''}${x.phone?`<br>${esc(x.phone)}`:''}${x.email?`<br>${esc(x.email)}`:''}</dd>`).join(''):'<dd class="q-mute">No contact person recorded</dd>'}</div></dl>${empty.length?`<p class="q-mute">Not recorded yet: ${empty.join(', ')}</p>`:''}${c.sample?'':`<div class="q-row q-bact"><button type="button" class="q-btn dark" data-editcust>${c.contacts.length?'Edit contacts':'Add contact'}</button></div>`}</section>`,true)}
 ${tog('S|'+c.key+'|sum',`<section class="q-card q-ccp"><h3>Summary</h3>${kpis([[c.projects.length,'Number of projects'],[ms.filter(isMold).length,'Number of molds'],[n.active+n.soon,'Under parts warranty'],[ms.filter(m=>/active|soon/.test(svcStatus(m.astart,m.aend))).length,'Under Advantage Plus contract']])}</section>`,true)}</div>
 ${many?plantCards(c,pl,bx):sec('S|'+c.key+'|proj',true,`Projects (${c.projects.length})`,'',()=>`${c.projects.length>1?`<div class="q-row" style="margin-bottom:16px">${bxSorter()}</div>`:''}${c.projects.length?projBoxes(c,null,'',bx):'<p class="q-say">No projects linked yet.</p>'}${c.sample?'':'<div class="q-row q-bact"><button type="button" class="q-btn" data-editplant="+">Add plant</button></div>'}`,'q-band')}
 ${c.sample?'':'<button type="button" class="q-cta" data-newfor><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add project for this customer</button>'}
 ${tog('S|'+c.key+'|other',otherBoxes(c,bx),false,bx.other.size)}
 ${ms.length?tog('S|'+c.key+'|war',`<section class="q-card"><h3>Part warranty status, all projects</h3>${warrantyBars(n,ms.length)}</section>`,false,n.active+n.soon?`${n.active+n.soon} under warranty`:''):''}
 ${tog('S|'+c.key+'|pics',clib(c,pics))}
 ${tog('S|'+c.key+'|docs',docCard(c,bx.loose.filter(f=>!isPic(f)),bx.other.size+bx.own.size),false,fs.length)}
 ${tog('S|'+c.key+'|merge',mergeCard(c),!!V.into)}${c.sample||!admin||!c.saved||c.projects.length?'':'<div><button type="button" class="q-btn" data-delcust>Remove this customer</button></div>'}`}
const CL=[['bp','BP number (Business Partner number)',60],['address','Address',400],['phone','Phone',60],['email','Email',120],['website','Website',200],['tax','Tax code',60],['aka','Other names for this company (use ; between names)',600],['notes','Notes',1000]],KL=[['name','Name'],['role','Position'],['phone','Phone'],['email','Email']];
const PL=[['name','Plant name',120],['address','Address',400],['bp','BP number',60],['contact','Contact person',120],['phone','Phone',60],['email','Email',120],['also','Other names for this plant',120],['notes','Notes',1000]];
const noPlant=()=>Object.fromEntries(PF.map(k=>[k,'']));
/* The name of a plant that has equipment comes from the equipment, so it is not changed here */
const plantForm=()=>`<h3 style="margin:30px 0 4px">Plants</h3><p class="q-mute" style="margin-bottom:12px">Give each plant its own address and contact. If the equipment list uses two names for one plant, write the second name under Other names, with a comma between names.</p>${cform.plants.map((x,i)=>`<fieldset class="q-plf"><legend>${esc(x.name||'New plant')}</legend><div class="q-two">${PL.map(([k,l,n])=>`<label${k==='address'?' class="wide"':''}>${l}<input id="q-p-${k}-${i}" data-pi="${i}" data-pfk="${k}" value="${esc(x[k])}"${k==='name'&&x.own||!admin&&x.was?.[k]?' readonly':''} maxlength="${n}" autocomplete="off"></label>`).join('')}</div>${x.own||!admin&&x.was?'':`<button type="button" class="q-btn" data-prm="${i}" aria-label="Remove plant ${esc(x.name||i+1)}">Remove plant</button>`}</fieldset>`).join('')}<div class="q-row" style="margin-top:12px"><button type="button" class="q-btn" data-addplant>Add plant</button></div>`;
const ceditor=()=>`<div><button type="button" class="q-btn" data-ccancel>Cancel</button></div><form class="q-card" data-f="csave" novalidate><h2 style="font-size:2rem;margin-bottom:18px">${cform.edit?'Edit customer':'Add customer'}</h2><div class="q-two"><label>Customer name<input id="q-c-name" data-c="name" value="${esc(cform.name)}"${cform.edit&&!admin?' readonly':''} maxlength="120" autocomplete="off"></label>${CL.map(([k,l,n])=>`<label>${l}<input id="q-c-${k}" data-c="${k}" value="${esc(cform[k])}"${cform.edit&&!admin&&cform.was?.[k]?' readonly':''} maxlength="${n}" autocomplete="off"></label>`).join('')}<label>Country<select id="q-c-country" data-c="country"${cform.edit&&!admin&&cform.was?.country?' disabled':''}>${ctryOpts(cform.country)}</select></label></div>
 <h3 style="margin:26px 0 12px">Contact persons</h3>${cform.contacts.map((x,i)=>`<div class="q-mrow c">${KL.map(([k,l])=>`<label>${l}<input id="q-k-${k}-${i}" data-ci="${i}" data-ck="${k}" value="${esc(x[k])}"${x.old&&!admin?' readonly':''} maxlength="120" autocomplete="off"></label>`).join('')}${cform.edit&&!admin?'<span></span>':`<button type="button" class="q-btn" data-crm="${i}" aria-label="Remove contact ${i+1}">Remove</button>`}</div>`).join('')}
 <div class="q-row" style="margin-top:12px"><button type="button" class="q-btn" data-addcontact>Add another contact</button></div>${plantForm()}
 <div class="q-row" style="margin-top:26px"><button class="q-btn red" id="q-csave">Save customer</button></div><p id="q-err" role="alert" style="margin-top:14px;color:var(--redink);font-weight:500"></p></form>`;
const noContact=()=>({name:'',role:'',phone:'',email:''});
function openCform(c,name=''){cform=c?{edit:true,from:c.key,was:{...c},...Object.fromEntries(CF.map(k=>[k,c[k]])),contacts:c.contacts.length?c.contacts.map(x=>({...x,old:true})):[noContact()],plants:plantsOf(c).map(x=>{const d=Object.fromEntries(PF.map(k=>[k,x[k]]));return{...d,own:x.own,was:x.saved?{...d}:null}})}:{edit:false,...Object.fromEntries(CF.map(k=>[k,''])),name,contacts:[noContact()],plants:[]};go('cform',{key:c?c.key:V.key})}
function cfind(q){
 if(!q)return go('chome',{q:''});const k=ckey(q);
 if(!ready||!cready)return go('chome',{q,note:down||'Customers are still loading. Please try again in a moment.',bad:!!down});
 if(allCust().has(k))return go('customer',{key:k,q:''});const m=cmatches(q);if(m.length===1)return go('customer',{key:m[0].key,q:''});
 go('chome',{q})}
const dfind=q=>go('docs',{q});
/* Changes a customer's name everywhere: the customer record, its projects, its documents and logo, and the link to its Drive folder.
   The record is stored under a key made from the name, so a new record is written first and the old one is removed last. */
let renFail='';
/* Gives the customer's folder in Google Drive the same name. A BP number in front of the old folder name stays.
   Google lets an app rename only what it may edit, so for other folders the person gets the new name to paste. */
async function renameFolder(key,from,name){
 V.fr=null;if(!mcp||!cfg.root)return'';const tail=safe(from),paths=Object.keys(cfg.folders||{}),own=paths.find(x=>cfg.folders[x]&&x.split('/').pop()===tail&&!/(^|\/)(Project |General$)/.test(x)),id=tree.c[key]||(own?cfg.folders[own]:'');if(!id)return'';
 let f;try{f=await answer(gd('get_file_metadata',{fileId:id,excludeContentSnippets:true}))}catch(e){if(e?.code==='tool_error')return'';V.fr={id,title:safe(name),was:from};return'by hand'}
 if(!f.id||f.trashed)return'';const title=(/^\d{4,7}[\s_-]+(?=\D)/.exec(f.title)?.[0]||'')+safe(name),done=()=>{if(nodes.has(id))nodes.get(id).title=title;lvl.clear();if(tree.t){tree.t[id]=title;keepTree().catch(()=>{})}};
 if(f.title!==title){try{if(f.capabilities?.canEdit===false)throw 0;const x=await answer(gd('update_file',{fileId:id,title}));if(x.title&&x.title!==title)throw 0;done()}catch{V.fr={id,parent:f.parentId||'',title,was:f.title};return'by hand'}}
 if(own){const m={};for(const x of paths)if(x===own||x.startsWith(own+'/')){m[own.slice(0,own.length-tail.length)+safe(name)+x.slice(own.length)]=cfg.folders[x];m[x]=''}await remember({folders:m}).catch(()=>{})}
 return'done'}
const frBar=()=>V.fr&&admin?`<section class="q-card q-fr" role="status"><div><h3>One more step in Google Drive</h3><p>The name is changed in the app. Google does not let the app rename a folder that you made yourself. Change <b>${esc(V.fr.was)}</b> to:</p><p class="q-frn">${esc(V.fr.title)}</p></div><div class="q-row"><button type="button" class="q-btn red" data-frcopy>Copy name and open Google Drive</button><button type="button" class="q-btn" data-frx>Done</button></div></section>`:'';
async function rename(k,name,tell=()=>{},drive=false){
 name=String(name||'').trim().replace(/\s+/g,' ').slice(0,120);const c=allCust().get(k),before=c?.name||'',nk=ckey(name),there=allCust().get(nk);
 if(!admin)throw Error('Only the admin can change a customer name.');if(!c||!db||!ready||!cready||!fready)throw Error('Storage is still loading. Please try again in a moment.');if(!nk)throw Error('Enter the customer name.');if(name===c.name)return k;
 if(nk!==k&&there&&renFail!==k+'>'+nk)throw Error(`${there.name} already exists. To make them one customer, open this customer and use Merge.`);if(scanning&&!drive)throw Error('A Google Drive scan is running. Please try again when it is finished.');if(busy)throw Error('Another change is being saved. Please try again in a moment.');
 busy=true;renFail=k+'>'+nk;try{const {key:_,projects:ps,saved,...d}=c;d.name=name;await rush(()=>db.doc('customers/'+nk).set(d));customers.set(nk,cshape(nk,d));
  const fs=nk===k?[]:cdocs(k),all=ps.length+fs.length;let n=0;const each=async(a,fn)=>{for(let i=0;i<a.length;i+=6){await Promise.all(a.slice(i,i+6).map(x=>rush(()=>fn(x))));n+=Math.min(6,a.length-i);if(all>12)tell(`Saving: ${n} of ${all}`)}};
  await each(ps.filter(p=>p.customer!==name),p=>db.doc('projects/'+p.key).update({customer:name}).then(()=>mergeLocal(p.key,{project:p.project,customer:name,machines:{}})));
  await each(fs,f=>db.doc('files/'+f.id).update({customer:nk}));if(fs.length)files=files.map(f=>f.customer===k?{...f,customer:nk}:f);
  if(nk!==k){if(tree.c[k]){const{[k]:id,...o}=tree.c;tree={...tree,c:{...o,[nk]:id}};await rush(keepTree)}if(saved)await rush(()=>db.doc('customers/'+k).delete());customers.delete(k)}
  renFail='';if(drive)return nk;tell('Changing the folder name in Google Drive…');V.frd=await renameFolder(nk,before,name).catch(()=>'');return nk}finally{busy=false;touch()}}
/* Makes two customer records one: projects, documents, contacts and plants move to `to`, empty details are filled, and the old name is kept as another name */
async function mergeCust(k,to,tell=()=>{}){
 if(!admin)throw Error('Only the admin can merge customers.');if(!db||!ready||!cready||!fready)throw Error('Storage is still loading. Please try again in a moment.');if(scanning)throw Error('A Google Drive scan is running. Please try again when it is finished.');if(busy)throw Error('Another change is being saved. Please try again in a moment.');
 const all=allCust(),c=all.get(k),t=all.get(to);if(!c||!t||k===to)throw Error('Choose the customer to keep.');
 busy=true;try{const pick=x=>({...Object.fromEntries(CF.map(f=>[f,x[f]||''])),contacts:x.contacts||[],plants:x.plants||[]}),d={...pick(t),name:t.name},from=pick(c),names=new Map();for(const n of[...akaList(t),c.name,...akaList(c)])if(rawKey(n)!==to&&!names.has(rawKey(n)))names.set(rawKey(n),n);
  Object.assign(d,fillIn(d,{...from,aka:'',notes:''},'customers'),{name:t.name,aka:[...names.values()].join('; ')});d.notes=[d.notes,from.notes!==d.notes&&from.notes,from.bp&&from.bp!==d.bp&&`BP number of ${c.name}: ${from.bp}.`,from.address&&from.address!==d.address&&`Address of ${c.name}: ${from.address}`].filter(Boolean).join(' ').slice(0,1000);
  await rush(()=>db.doc('customers/'+to).set(d));customers.set(to,cshape(to,d));
  const fs=cdocs(k),n0=c.projects.length+fs.length;let n=0;const each=async(a,fn)=>{for(let i=0;i<a.length;i+=6){await Promise.all(a.slice(i,i+6).map(x=>rush(()=>fn(x))));n+=Math.min(6,a.length-i);if(n0>12)tell(`Merging: ${n} of ${n0}`)}};
  await each(c.projects,p=>db.doc('projects/'+p.key).update({customer:t.name}).then(()=>mergeLocal(p.key,{project:p.project,customer:t.name,machines:{}})));
  await each(fs,f=>db.doc('files/'+f.id).update({customer:to}));if(fs.length)files=files.map(f=>f.customer===k?{...f,customer:to}:f);
  if(tree.c[k]){const{[k]:id,...o}=tree.c;tree={...tree,c:{...o,[to]:o[to]||id}};await rush(keepTree)}
  if(c.saved)await rush(()=>db.doc('customers/'+k).delete());customers.delete(k);setAka();return c.projects.length}finally{busy=false;touch()}}
/* Names that differ only in words such as Joint Stock Company, or where one name starts with the other */
const core=n=>rawKey(n).replace(/ONEMEMBER|JOINTSTOCK|JSC|COMPANY|LIMITED|COLTD|LTD|CORPORATION|CORP|GROUP|CONGTY|COPHAN|TNHH/g,'');
/* The BP number that most equipment of a customer has; one wrong machine must not suggest a merge */
const mainBp=c=>{if(c.bp)return c.bp.trim();const n=new Map();for(const p of c.projects)for(const m of p.machines){const b=String(m.bp||'').trim();if(b)n.set(b,(n.get(b)||0)+1)}return[...n].sort((x,y)=>y[1]-x[1])[0]?.[0]||''};
const alike=(a,b)=>{const x=core(a.name),y=core(b.name);if(x.length>4&&y.length>4&&(x.startsWith(y)||y.startsWith(x)))return true;const p=mainBp(a);return!!p&&p===mainBp(b)};
/* Customers that look like one company, in groups */
const twins=()=>{const l=[...allCust().values()].sort((a,b)=>a.name.length-b.name.length),g=new Map(l.map(c=>[c.key,[c]]));l.forEach((a,i)=>l.slice(i+1).forEach(b=>{const x=g.get(a.key),y=g.get(b.key);if(x!==y&&alike(a,b)){x.push(...y);for(const c of y)g.set(c.key,x)}}));return[...new Set(g.values())].filter(x=>x.length>1)};
const twinBar=()=>{if(!admin||!db||V.mg)return'';const l=twins();return l.length?`<section class="q-card q-twin"><h3>Same company, different names?</h3><p>These names or BP numbers look like the same company. Check each group before you merge it.</p><ul class="q-list">${l.slice(0,30).map(g=>`<li><span>${g.map(c=>`<b>${esc(c.name)}</b>`).join(', ')}</span><button type="button" class="q-btn" data-mgset="${esc(JSON.stringify(g.map(c=>c.key)))}">Check and merge</button></li>`).join('')}</ul></section>`:''};
/* ----- merge mode on the customer list: tick the names of one company, choose the name to keep ----- */
const mgList=()=>{const all=allCust();return(V.mg?.keys||[]).map(k=>all.get(k)).filter(Boolean)};
const mgKeep=l=>l.some(c=>c.key===V.mg.into)?V.mg.into:[...l].sort((a,b)=>a.name.length-b.name.length)[0]?.key||'';
function mgBar(){if(!V.mg)return'';const l=mgList(),keep=mgKeep(l),np=l.reduce((n,c)=>n+(c.key===keep?0:c.projects.length),0);
 return`<div><h3>Merge customers</h3>${l.length<2?`<p>Tick every name of the same company in the list below.${l.length?` 1 selected: <b>${esc(l[0].name)}</b>. Tick at least one more.`:''}</p>`:`<p><b>${l.length} selected.</b> ${plural(np,'project')} will move to the name you keep. This cannot be undone.</p>`}</div>
 ${l.length?`<ul class="q-chips">${l.map(c=>`<li><span>${esc(c.name)}</span><button type="button" data-mgoff="${esc(c.key)}" aria-label="Remove ${esc(c.name)} from the selection">×</button></li>`).join('')}</ul>`:''}
 <div class="q-row">${l.length>1?`<label class="q-mg">Name to keep<select id="q-mgkeep">${l.map(c=>`<option value="${esc(c.key)}"${c.key===keep?' selected':''}>${esc(c.name)}</option>`).join('')}</select></label><button type="button" class="q-btn red" data-mggo>${V.mg.ask===l.map(c=>c.key)+'>'+keep?'Click again to merge':`Merge ${l.length} customers`}</button>`:''}<button type="button" class="q-btn" data-mgx>${l.length?'Cancel':'Close'}</button></div><p class="q-mute" id="q-mgsay" role="status"></p>`}
const mgPaint=()=>{const e=$('q-mgbar');if(e)e.innerHTML=mgBar();for(const x of out.querySelectorAll('[data-mgk]')){x.checked=V.mg.keys.includes(x.dataset.mgk);x.closest('.q-cu').classList.toggle('sel',x.checked)}};
async function mgGo(b){const l=mgList(),keep=mgKeep(l),m=t=>{const x=$('q-mgsay');if(x)x.textContent=t};if(l.length<2)return;const sig=l.map(c=>c.key)+'>'+keep;/* the question stays when the page is drawn again by a sync */if(V.mg.ask!==sig){V.mg.ask=sig;mgPaint();return out.querySelector('[data-mggo]')?.focus()}b.disabled=true;const name=l.find(c=>c.key===keep).name,todo=l.filter(c=>c.key!==keep);let n=0;
 try{for(const c of todo){m(`Merging ${c.name} (${n+1} of ${todo.length})…`);await mergeCust(c.key,keep,m);n++}V.mg={keys:[],into:''};V.note='';draw();toast(`${plural(n,'customer')} merged into ${name}.`)}
 catch(e){V.mg.keys=l.slice().filter(c=>allCust().has(c.key)).map(c=>c.key);V.mg.ask='';draw();m(`${n?`${n} merged. `:''}Not finished: ${why(e)}`)}}
const mergeCard=c=>{if(c.sample||!admin||!db)return'';const l=[...allCust().values()].filter(x=>x.key!==c.key).sort((a,b)=>alike(c,b)-alike(c,a)||a.name.localeCompare(b.name));if(!l.length)return'';const pre=V.into&&l.some(x=>x.key===V.into)?V.into:l.find(x=>alike(c,x))?.key||'';
 return`<section class="q-card" id="q-merge"><h3>Merge with another customer</h3><p>Use this when one company is in the list under two names. The projects, documents, contacts and plants of <b>${esc(c.name)}</b> move to the customer you choose. The name ${esc(c.name)} is kept there as another name. This cannot be undone.</p><div class="q-row" style="margin-top:14px"><label class="q-mg">Customer to keep<select id="q-into"><option value="">Choose customer</option>${l.map(x=>`<option value="${esc(x.key)}"${x.key===pre?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label><button type="button" class="q-btn red" data-mergecust>Merge</button></div><p id="q-mgmsg" role="status" class="q-mute" style="margin-top:10px"></p></section>`};
async function renSave(){const k=V.ren,i=$('q-ren'),e=t=>{const x=$('q-renerr');if(x)x.textContent=t},b=[...out.querySelectorAll('.q-ren button')];b.forEach(x=>x.disabled=true);e('');
 try{const nk=await rename(k,i.value,e);V.ren='';glide(draw);const x=[...out.querySelectorAll('.q-cu [data-cust]')].find(x=>x.dataset.cust===nk);x?.closest('.q-cu').scrollIntoView({block:'nearest'});glow(x);toast(V.frd==='done'?'Name saved here and in Google Drive.':'Name saved in the app.')}
 catch(x){const m='Not saved. '+why(x);if($('q-ren')){e(m);b.forEach(x=>x.disabled=false);$('q-ren').focus()}}}
async function csave(){
 const err=t=>$('q-err').textContent=t,name=cform.name.trim(),f=cform;let key=ckey(name);
 if(!ready||!cready||!db)return err(down||'Storage is still loading. Please try again in a moment.');
 if(!key)return err('Enter the customer name.');
 if(f.edit&&admin&&f.from&&name!==allCust().get(f.from)?.name){$('q-csave').disabled=true;err('');try{key=await rename(f.from,name,err);f.from=key}catch(e){$('q-csave').disabled=false;return err('Not saved. '+why(e))}err('')}
 if(!f.edit&&allCust().has(key))return err(`Customer ${allCust().get(key).name} already exists. Search for it and use Edit customer.`);
 const d={...Object.fromEntries(CF.map(k=>[k,f[k].trim()])),contacts:f.contacts.map(x=>Object.fromEntries(KF.map(k=>[k,x[k].trim()]))).filter(x=>KF.some(k=>x[k]))};
 const ps=(f.plants||[]).map(x=>Object.fromEntries(PF.map(k=>[k,x[k].trim()])));{const seen=new Map();for(const[i,x]of ps.entries()){if(!clean(x.name)){if(PF.some(k=>x[k])){$('q-p-name-'+i)?.focus();return err('Enter the name of the plant.')}continue}for(const n of[x.name,...x.also.split(',')]){const k=clean(n);if(!k)continue;if(seen.has(k)&&seen.get(k)!==i&&n===x.name&&!f.plants[i].own)return err(`Plant ${x.name} is in the list twice.`);if(!seen.has(k))seen.set(k,i)}}
  /* A plant known only from the equipment, with nothing typed, or now covered by another plant's other names, is not stored */
  const alt=new Set(ps.flatMap(x=>x.also.split(',').map(clean)).filter(Boolean));d.plants=plantRows(ps.filter((x,i)=>PF.some(k=>k!=='name'&&x[k])||!f.plants[i].own&&!alt.has(clean(x.name))))}
 $('q-csave').disabled=true;err('');busy=true;
 try{await rush(()=>store('customers/'+key).set(d));customers.set(key,cshape(key,d));busy=false;if(!f.edit&&mcp&&cfg.root&&admin)inLine(async()=>{const id=await folderId([safe(name)],{c:key});if(!tree.c[key]){tree.c[key]=id;(tree.t??={})[id]=safe(name);await keepTree()}}).catch(e=>lapSay('The customer folder was not created in Google Drive. '+(NEED[e?.code]||e?.message||''),true));touch();cform=null;go('customer',{key,note:f.edit?V.fr?'Changes saved in the app.':'Changes saved.':'Customer saved. You can add projects and upload documents below.'})}
 catch(e){busy=false;if($('q-csave')){$('q-csave').disabled=false;err('Not saved. '+why(e))}}}
function dash(p){
 const ms=p.machines,all=[...ms].sort((a,b)=>(clean(b.serial)===V.hit)-(clean(a.serial)===V.hit)||a.serial.localeCompare(b.serial,undefined,{numeric:true})).map(m=>[p,m]),rows=all.filter(pass);
 const cu=p.sample?sampleCust:allCust().get(ckey(p.customer)),n=count(ms),nm=boxName(p,ms,foldOf(p)),fs=docsOf(p.key).filter(f=>f.section!=='logo'),K='J|'+p.key,na='<span class="q-mute">NA</span>',hit=!!V.hit;
 const mbox=m=>{const w=day(m.warranty)&&status(m.warranty)!=='expired';return`<li class="q-bx pl${hit&&clean(m.serial)===V.hit?' sel':''}"><button type="button" class="q-bxo" data-pop="${esc(m.serial)}" data-pk="${p.key}">${ic('mach')}<b>${esc(m.serial)}</b><small>${esc(String(m.model||'').trim().length>1?m.model:'Model not recorded')}</small>${m.alias?`<small>${esc(m.alias)}</small>`:''}${w?bdg('Under warranty','var(--ok)'):''}</button></li>`};
 return`<div class="q-row sp"><button type="button" class="q-btn" data-home>Back to master data</button><div class="q-row">${p.sample?'':drvBtn()}<button type="button" class="q-btn" data-new="">Add new project</button>${p.sample?'':'<button type="button" class="q-btn red" data-edit>Edit project</button>'}</div></div>
 <section class="q-card q-chero q-ban q-snb"><svg class="q-wm" viewBox="0 0 24 24" aria-hidden="true">${IC.mach}</svg>${cu?logo(cu,'big'):''}<div class="q-cn"><small>Project</small><h2>${esc(p.project)}</h2>${nm?`<p class="q-hm">${esc(nm)}</p>`:''}</div><dl class="q-side3 q-top6">${[['Customer',(cu?flag(cu.country):'')+custLink(p),'plant'],['Plant',esc(uniq(p,'plant')),'pin'],['Location',esc(uniq(p,'location')),'globe'],['BP number',esc(uniq(p,'bp')),'id'],['Equipment',String(ms.length),'mach'],['Documents',String(fs.length),'note']].map(([l,x,k])=>`<div><dt>${ic(k)}${l}</dt><dd>${x||na}</dd></div>`).join('')}</dl></section>
 ${p.sample?'<p class="q-msg">Sample project. The data is invented and nothing here is saved.</p>':''}${note()}<p class="q-mute" id="q-popmsg" role="status"></p>
 ${tog(K+'|over',`<section class="q-card q-one"><h3>Summary</h3><div class="q-sb q-sbn">${[[ms.length,'Number of equipment'],[ms.filter(isMold).length,'Number of molds'],[n.active+n.soon,'Under parts warranty'],...SVC.map(([,l,a,b])=>[ms.filter(m=>/active|soon/.test(svcStatus(m[a],m[b]))).length,`Under ${l} contract`])].map(([x,l])=>`<div class="q-war"><b>${x}</b><small>${l}</small></div>`).join('')}</div></section>`,true)}
 ${sec(K+'|eq',true,`Equipment (${ms.length})`,'',()=>(ms.length?`<ul class="q-bxs q-pls">${[...ms].sort(byMain).map(mbox).join('')}</ul>`:'<p class="q-say">No equipment yet.</p>')+(p.sample?'':'<div class="q-row q-bact"><button type="button" class="q-btn" data-edit>Add equipment</button></div>'),'q-band')}
 ${menus({key:p.key,serial:''},fs.filter(f=>f.section!=='nameplate'),p.sample)}
 ${ms.length?sec(K+'|tab',V.fopen||used().length>0,'Equipment table',String(ms.length),()=>`<div class="q-bar2">${fbtn()}${used().length?'<button type="button" class="q-btn" data-pclear>Clear filters</button>':''}<span class="q-mute" role="status">${rows.length===ms.length?ms.length:`${rows.length} of ${ms.length}`} equipment</span></div>${V.fopen?filters(all,'customer'):''}${rows.length?eqTable(sortBy('eq',rows,eqVal),(p,m)=>V.hit&&clean(m.serial)===V.hit,false,{sort:true}):'<p class="q-msg">No equipment matches this filter.</p>'}`):''}
 ${p.sample||!admin?'':'<div><button type="button" class="q-btn" data-delproject>Remove this project</button></div>'}`}
const F=[['serial','Serial number','text'],['alias','Alias','text'],['model','Model','text'],['bp','BP','text'],['location','Location','text'],['plant','Plant','text'],['delivery','Delivery date','date'],['labor','Labor warranty until','date'],['warranty','Part warranty until','date'],['weight','Part weight (g)','text'],['cycle','Cycle time (s)','text'],['resin','Resin','text'],['pstart','Proact start','date'],['pend','Proact expiry','date'],['astart','Advantage Plus start','date'],['aend','Advantage Plus expiry','date']];
const blank=()=>Object.fromEntries(F.map(([k])=>[k,'']));
function editor(){
 return`<div><button type="button" class="q-btn" data-cancel>Cancel</button></div><form class="q-card" data-f="save" novalidate><h2 style="font-size:2rem;margin-bottom:18px">${form.edit?'Edit project':'Add project'}</h2><div class="q-two"><label>Project number<input id="q-project" value="${esc(form.project)}"${form.edit?' readonly':''} maxlength="60" autocomplete="off"></label><label>Customer<input id="q-customer" list="q-custs" value="${esc(form.customer)}"${form.edit&&!admin&&form.customer?' readonly':''} maxlength="120" autocomplete="off"><datalist id="q-custs">${[...allCust().values()].map(c=>`<option value="${esc(c.name)}">`).join('')}</datalist></label></div>
 <h3 style="margin:26px 0 12px">Equipment</h3>${form.rows.map((r,i)=>`<div class="q-mrow">${F.map(([k,l,t])=>`<label>${l}<input type="${t}" id="q-${k}-${i}" data-i="${i}" data-k="${k}" value="${esc(r[k]??'')}"${r.old&&(k==='serial'||!admin&&r.was?.[k])?' readonly':''} maxlength="100" autocomplete="off"></label>`).join('')}${r.old&&!admin?'<span></span>':`<button type="button" class="q-btn" data-rm="${i}" aria-label="Remove equipment ${i+1}">Remove</button>`}</div>`).join('')}
 <div class="q-row" style="margin-top:16px"><button type="button" class="q-btn" data-addrow>Add more equipment</button><button class="q-btn red" id="q-save">Save project</button></div><p id="q-err" role="alert" style="margin-top:14px;color:var(--redink);font-weight:500"></p></form>`}
/* Import fields: key, label, header patterns from most to least specific */
const IF=[['project','Project number',[/project.*(no\b|num|#|id\b)|so du an/,/project|du an|\bjob/]],['customer','Customer name',[/customer.*name|ten khach/,/customer|client|khach/]],['serial','Serial number',[/serial|s\/?n\b|so may/]],['alias','Alias',[/alias|nick ?name|ten goi/]],['bp','BP',[/\bbp\b|business partner/]],['model','Model',[/model/,/machine|system|type|loai/]],['plant','Plant',[/plant|factory|nha may/,/\bsite\b/]],['location','Location',[/location|dia diem/,/city|province|address|tinh|thanh pho/]],['delivery','Delivery date',[/(deliver|ship).*date|date.*(deliver|ship)|ngay giao/,/deliver|ship(?!.*to)|dispatch|giao/]],['labor','Labor warranty date',[/labou?r|nhan cong/]],['warranty','Part warranty date',[/part.*warrant|warrant.*part/,/warrant(?!.*status)|bao hanh/]],['weight','Part weight',[/weight|trong luong|khoi luong/,/\bwt\b/]],['cycle','Cycle time',[/cycle|chu ky/,/\bc\/?t\b/]],['resin','Resin',[/resin|nhua/,/^material$|raw material/]],['pstart','Proact start',[/pro ?act.*\b(start|begin|from|bat dau)|\b(start|begin|from|bat dau).*pro ?act/]],['pend','Proact expiry',[/pro ?act.*\b(end|exp|until|valid|ket thuc|het han)|\b(end|exp|until|valid|ket thuc|het han).*pro ?act/]],['astart','Advantage Plus start',[/(?:advantage|adv\b|\ba ?\+|\bap\b).*\b(start|begin|from|bat dau)|\b(start|begin|from|bat dau).*(?:advantage|adv\b|\ba ?\+|\bap\b)/]],['aend','Advantage Plus expiry',[/(?:advantage|adv\b|\ba ?\+|\bap\b).*\b(end|exp|until|valid|ket thuc|het han)|\b(end|exp|until|valid|ket thuc|het han).*(?:advantage|adv\b|\ba ?\+|\bap\b)/]]];
const ORDER=['project','serial','alias','model','bp','customer','location','plant','delivery','labor','warranty','weight','cycle','resin','pstart','pend','astart','aend'];
function example(k){for(const row of imp.rows){const v=DATES.includes(k)?cellOf(row,k):textOf(row,k);if(v==null||v==='')continue;const d=DATES.includes(k)?toDate(v):0;return'Example: '+esc(DATES.includes(k)?d?show(d):v:v)}return'This column is empty'}
function importer(){
 const r=plan();
 return`<div><button type="button" class="q-btn" data-cancel>Cancel</button></div><section class="q-card"><h2 style="font-size:2rem">Import Machine List</h2><p class="q-mute" style="margin:6px 0 18px">${esc(imp.name)}. Found ${ORDER.filter(k=>imp.map[k]>=0).length} of ${ORDER.length} parameters in the file. Check that each one uses the right column. Dates such as 05/01/2026 are read as day first.</p><div class="q-two">${ORDER.map(k=>[k,IF.find(f=>f[0]===k)[1]]).map(([k,l])=>`<label${imp.map[k]<0?' class="q-nf"':''}>${l}<select data-map="${k}" id="q-map-${k}"><option value="-1">Not in this file</option>${imp.head.map((h,i)=>`<option value="${i}"${imp.map[k]===i?' selected':''}>${esc(h||'Column '+(i+1))}</option>`).join('')}</select><span class="q-mute">${imp.map[k]<0?'Not found, will show NA':example(k)}</span></label>`).join('')}</div>
 <div class="q-msg" style="margin:18px 0"><b>${r.machines} new equipment</b> in ${plural(r.groups.size,'project')} will be added. <b>${r.upd} existing equipment</b> will be updated, matched by serial number.${[r.same&&`${r.same} already up to date.`,r.dup&&`${plural(r.dup,'row')} skipped because the serial number is repeated in the file.`,r.blank&&`${plural(r.blank,'row')} skipped because the serial number is blank, or it is new and has no project number.`,r.conf&&`${plural(r.conf,'row')} skipped because the app has that serial number under a different project number.`,r.badDate&&`${plural(r.badDate,'date')} could not be read and will be left blank.`].filter(Boolean).map(t=>'<br>'+t).join('')}${r.diff&&admin?`<label class="q-check"><input type="checkbox" id="q-over"${imp.over?' checked':''}>Replace existing values with the file's values (${r.diff} equipment differ). Leave this off to fill blank fields only.</label>`:''}</div>
 ${r.rowNo?'<p class="q-msg bad" style="margin:0 0 18px">The Project number column looks like a row number (1, 2, 3). Choose the column with the real project number, or choose Not in this file to match by serial number only.</p>':imp.wasRow&&imp.map.project<0?'<p class="q-msg" style="margin:0 0 18px">Project number is set to Not in this file, because that column only counts the rows (1, 2, 3).</p>':''}<button type="button" class="q-btn red" data-runimport${r.machines||r.upd?'':' disabled'}>Import</button><p id="q-err" role="status" style="margin-top:12px"></p></section>`}
const menuSync=()=>{QMenu.sync(!!V.sn||V.view==='main'&&!!V.q&&ready&&cready,!!V.sn,V.view==='main');const n={projects:[...projects.values()].reduce((a,p)=>a+p.machines.length,0),customers:allCust().size,docs:files.length};for(const k in n)side.querySelector(`[data-n=${k}]`).textContent=ready&&n[k]?n[k].toLocaleString('en-US'):''};
const setM=()=>{for(const k of['p','s','c'])$('q-m-'+k).value=V.m[k]||''};
side.addEventListener('submit',e=>{e.preventDefault();const f=e.target.closest('[data-f=hfind]');if(f)hfind(f.querySelector('input').value.trim(),f.dataset.kind)});
let atKey='';
/* Search as you type: only the part below the toolbar is drawn again, so the search field is never touched */
/* Master data: the text size follows the free width, so that all columns fit without scrolling sideways. On a phone each row becomes a card */
let fitF=0,fitW=0,fitAsk=true;const MINF=9.75;
function fit(){const t=V.view==='home'?out.querySelector('#q-live .q-t'):out.querySelector('.q-tw>.q-t'),w=t?.parentElement;if(V.view!=='home')fitAsk=true;if(!t)return;if(innerWidth<=900){t.classList.remove('fit','dots');t.style.removeProperty('--tf');return}
 const base=parseFloat(getComputedStyle(document.documentElement).fontSize),free=w.clientWidth;if(!free)return;t.classList.add('fit');const set=f=>{t.style.setProperty('--tf',f+'px');t.classList.toggle('dots',f<14)};
 const seek=f=>{set(f);for(let i=0;i<5;i++){const need=t.scrollWidth;if(need<=free+1)break;const n=Math.floor(f*free/need*4)/4;f=Math.max(MINF,n<f?n:f-.25);set(f);if(f<=MINF)break}return f};
 let f=fitW===free&&fitF&&V.view==='home'?fitF:0;if(f){set(f);if(t.scrollWidth>free+1)f=0}if(!f){f=seek(Math.max(14,base));if(f<14)f=seek(13.75)}
 /* Too small to read well: the side menu becomes a bar of icons once, when the page opens */
 if(f<12.5&&fitAsk&&V.view==='home'&&app.classList.contains('open')){fitAsk=false;fitF=0;self.QMenu?.collapse('fit');return}fitAsk=false;
 if(V.view==='home'){fitF=f;fitW=free}}
let fitT=0;const refit=()=>{clearTimeout(fitT);fitT=setTimeout(()=>{fitF=0;fit()},140)};addEventListener('resize',refit);addEventListener('q-display',refit);document.fonts?.addEventListener?.('loadingdone',refit);new MutationObserver(refit).observe(app,{attributes:true,attributeFilter:['class']});
function live(){const x=$('q-live');if(!x)return;const l=x.querySelector('.q-tw')?.scrollLeft||0,t=document.createElement('template');glide(()=>{t.innerHTML=V.view==='docs'?docsPage():V.view==='chome'?chome():home();const n=t.content.getElementById('q-live');if(!n)return draw();x.replaceWith(n);const w=n.querySelector('.q-tw');if(w)w.scrollLeft=l;fit()});if(V.view!=='chome')paintSel(V.view==='docs'?'doc':'eq')}
let typing=0;out.addEventListener('input',e=>{if(e.target.id!=='q-search'||!$('q-live'))return;clearTimeout(typing);typing=setTimeout(()=>{const i=$('q-search');if(!i||!$('q-live')||!ready)return;V.q=i.value;V.rows=0;live()},140)});
function draw(){
 const tw0=out.querySelector('.q-tw'),at0=tw0&&[tw0.scrollLeft,tw0.scrollTop];
 const p=V.view==='project'&&project(V.key);
 if(V.view==='project'&&!p&&ready){V.view='home';say('That project is no longer saved.')}
 const c=V.view==='customer'&&customer(V.key);
 if(V.view==='customer'&&!c&&ready&&cready){V.view='chome';say('That customer is no longer saved.')}
 if(V.view==='form'&&!form||V.view==='import'&&!imp)V.view='home';if(V.view==='cform'&&!cform)V.view='chome';
 out.classList.toggle('wide',V.view==='home');out.innerHTML=V.view==='report'?'<div id="q-rep"></div>':V.view==='main'?main():V.view==='docs'?docsPage():group(V.view)==='customers'?V.view==='cform'?ceditor():c?cdash(c):chome():V.view==='form'?editor():V.view==='import'?importer():p?dash(p):home();if(V.view==='report')self.QReport?.mount($('q-rep'));if(ready&&!shown){shown=true;t0=Date.now()}{const g=group(V.view),a=ORD.indexOf(from),b=ORD.indexOf(g);if(a!==b)out.dataset.way=b>a?'next':'back';else if(Date.now()-t0<40)out.dataset.way=['project','customer','form','cform','import'].includes(V.view)?'in':'up';from=g}{const k=V.view+V.key,w=out.querySelector('.q-tw');if(w&&at0&&k===atKey){w.scrollLeft=at0[0];w.scrollTop=at0[1]}atKey=k;if(V.view==='home'||V.view==='docs')paintSel(V.view==='docs'?'doc':'eq')}fit();menuSync();play(out,t0);pop();self.QNav?.();if(admin&&!V.sn&&c&&!c.sample){const a=cdocs(c.key);previews([...logosOf(c.key).slice(0,1),...a.filter(isPic).slice(0,V.call===c.key?1e4:24)])}}
/* A redraw would lose the file being chosen, or close an open list, so it waits */
let hold=0,late=0;const free=()=>{if(hold){hold=0;setTimeout(()=>refresh(),0)}};
document.addEventListener('click',e=>{if(e.target.matches?.('input[type=file]'))hold=Date.now()+18e4},true);
document.addEventListener('focusin',e=>{if(e.target.matches?.('#q-out select,#q-pop select'))hold=Date.now()+15e3});
for(const t of['change','cancel','focusout'])document.addEventListener(t,e=>{if(t==='focusout'?e.target.matches?.('select'):e.target.matches?.('input[type=file],select'))free()});
let press=0;document.addEventListener('pointerdown',()=>{press=Date.now()},true);for(const t of['pointerup','pointercancel'])document.addEventListener(t,()=>setTimeout(()=>{press=0},60),true);
const refresh=()=>{if(press&&Date.now()-press<1500){clearTimeout(late);late=setTimeout(()=>refresh(),250);return}if(hold>Date.now()){clearTimeout(late);late=setTimeout(()=>refresh(),hold-Date.now()+50);return}hold=0;if(scanning){if(Date.now()-drawn<15000)return;drawn=Date.now()}if(busy||['form','import','cform','report'].includes(V.view)||V.bxr&&$('q-bxn')||V.nf&&$('q-nfn')||document.activeElement?.id==='q-trq')return;const a=document.activeElement,s=a&&a.matches('#q-search,#q-ren,#q-dt,#q-dir,#q-sure,[data-m]')?[a.value,a.selectionStart,a.id]:null;draw();if(s){const i=$(s[2]);if(i){i.value=s[0];i.focus();i.setSelectionRange(s[1],s[1])}}};

/* ---------- actions ---------- */
/* the form on the Troubleshooting page starts the same search as the menu */
if(self.QTrouble)self.QTrouble.go=q=>hfind(q,'d');
function hfind(q,k){if(!q)return $('q-m-'+k).focus();if(V.sn){V.sn=null;box.close()}V.m={[k]:q};setM();if(k==='s'&&ready&&q){const x=lookup(q,'s'),p=x.show[0],m=p?.machines.find(m=>clean(m.serial)===x.c)||(p&&p.machines.filter(m=>clean(m.serial).includes(x.c)).length===1?p.machines.find(m=>clean(m.serial).includes(x.c)):null);if(m){go('main',{q:'',hk:k});openPop(p.key,m.serial);return QMenu.collapse('pop')}}go('main',{q,hk:k});QMenu.collapse('res');if(k==='d')self.QTrouble.run(q)}
function find(q){
 if(!ready)return go('home',{q,note:down||'The master data is still loading. Please try again in a moment.',bad:!!down});
 V.q=q;go('home',{q});if(!q)return;
 /* A complete serial number, or the only one that matches, opens its dashboard */
 const c=clean(q),v=c?masterRows():[],x=v.find(([,m])=>m&&clean(m.serial)===c)||(v.length===1&&v[0][1]&&clean(v[0][1].serial).includes(c)?v[0]:null);if(x)openPop(x[0].key,x[1].serial);else $('q-search')?.focus()}
const why=e=>LATER.includes(e?.code)?'The database is busy with other work. Wait one minute, then try again.':e?.code==='quota_exceeded'?'The storage is full.':e?.code==='invalid_argument'?'You may not have permission to change this app.':e?.message||'Please try again.';
const LATER=['resource_exhausted','unavailable','rate_limited'],nap=ms=>new Promise(r=>setTimeout(r,ms));
async function put(fn,tries=8){for(let i=0;;i++)try{return await fn()}catch(e){if(i>=tries||!LATER.includes(e?.code))throw e;await nap(Math.min(6000,700*(i+1))+Math.random()*400)}}
/* The database takes only so many writes a minute. While a person saves something, scans and other long jobs in this window wait */
let urgent=0;const calm=async()=>{while(urgent)await nap(150)};
async function rush(fn){urgent++;try{return await put(fn,12)}finally{urgent--}}
/* Deleting all data takes minutes, so it is shown on every page and can be stopped */
let wiping=null;const wbar=document.createElement('div');wbar.id='q-wbar';wbar.setAttribute('role','status');wbar.hidden=true;document.body.append(wbar);
const showWipe=()=>{wbar.hidden=!wiping;if(wiping){if(!wbar.firstChild)wbar.innerHTML='<b></b><button type="button" class="q-btn del">Stop deleting</button>';wbar.firstChild.textContent=wiping.stop?'Stopping…':`Deleting all data: ${wiping.n} of ${wiping.all}`}};
wbar.addEventListener('click',e=>{if(e.target.closest('button')&&wiping){wiping.stop=true;showWipe()}});
const blocked=()=>wiping?'All data is being deleted now. Press Stop deleting at the bottom of the page first.':'';
/* Shared data can be written by the admin only. What another person adds goes to that person's inbox; until the admin's window has moved it,
   the person sees it from there (mine()). */
let me='',pend=[],base={p:new Map(),c:new Map(),f:[]};
const inbox=(op,path,data)=>db.collection(`inbox/${me}/items`).add({op,path,data,ts:Date.now()});
const store=p=>admin?db.doc(p):{get:()=>db.doc(p).get(),set:d=>inbox('set',p,d),update:d=>inbox('update',p,d)};
const addFile=async row=>{if(admin)return db.collection('files').add(row);const id='u'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);await inbox('set','files/'+id,row);return{id}};
/* Adds without replacing: a value that is already there stays */
function fillIn(now,d,kind){
 if(kind==='projects'){const o=now||{machines:{}},m={};for(const[k,x]of Object.entries(d.machines||{})){if(!x||x.removed||!clean(x.serial)||clean(x.serial)!==k)continue;const cur=o.machines?.[k],n={};for(const[f]of F)if(x[f]&&(!cur||cur.removed||!cur[f]))n[f]=String(x[f]).slice(0,200);if(!cur||cur.removed)n.removed=false;if(Object.keys(n).length)m[k]=n}
  return{...(typeof d.title==='string'?{title:d.title.trim().slice(0,80)}:{}),...(now?{}:{project:String(d.project||'').slice(0,60),customer:'',created:ahead(0)}),...(d.customer&&!o.customer?{customer:String(d.customer).slice(0,120)}:{}),machines:m}}
 const o=now||{},n={};for(const k of CF)if(d[k]&&!o[k])n[k]=String(d[k]).slice(0,1000);const have=new Set((o.contacts||[]).map(x=>JSON.stringify(KF.map(k=>T(x[k])))));const add=(Array.isArray(d.contacts)?d.contacts:[]).slice(0,60).map(x=>Object.fromEntries(KF.map(k=>[k,String(x?.[k]||'').slice(0,120)]))).filter(x=>KF.some(k=>x[k])&&!have.has(JSON.stringify(KF.map(k=>T(x[k])))));if(add.length)n.contacts=[...(o.contacts||[]),...add];
 {const l=plantRows(o.plants),was=JSON.stringify(l);for(const x of plantRows(d.plants)){const h=l.find(y=>clean(y.name)===clean(x.name));if(!h)l.push(x);else for(const k of PF)if(x[k]&&!h[k])h[k]=x[k]}if(JSON.stringify(l)!==was)n.plants=l.slice(0,40)}return n}
const safeFile=d=>({project:String(d.project||'').slice(0,60),customer:String(d.customer||'').slice(0,130),serial:String(d.serial||'').slice(0,100),section:DSEC.some(([k])=>k===d.section)?d.section:'other',name:String(d.name||'File').slice(0,200),asset:/^[\w-]{1,100}$/.test(d.asset||'')?d.asset:'',...(/^r[a-z0-9]{5,24}$/.test(d.rep||'')?{rep:d.rep}:{}),...(MENUS.some(([k])=>k===d.menu)?{menu:d.menu}:{}),...(d.issue?{issue:pathOf(d.issue)}:{}),...(/^[\w-]{1,100}$/.test(d.pid||'')?{pid:d.pid}:{}),...(Array.isArray(d.pics)?{pics:d.pics.filter(x=>/^[\w-]{1,100}$/.test(x)).slice(0,200)}:{}),at:/^\d{4}-\d\d-\d\d$/.test(d.at||'')?d.at:ahead(0),ts:+d.ts||0});
const PATH=/^(projects|customers|files)\/([^\/]{1,200})$/;
/* files/<id>.rep names the report a PDF was made from. When it is saved again, the newest PDF stays and the older ones go to the Drive trash.
   by is written by the admin's app only, so a person's new PDF can replace nothing but that person's own report. */
const repKey=f=>f.section==='report'&&f.rep?(f.by||'')+'/'+f.rep:'';
function oldReports(l){const top=new Map();for(const f of l){const k=repKey(f);if(k&&!(top.get(k)?.ts>=f.ts))top.set(k,f)}/* also the pictures that the newest version of a report no longer uses */return top.size?l.filter(f=>{if(repKey(f))return top.get(repKey(f))!==f;if(!f.pid||!f.rep)return false;const t=top.get((f.by||'')+'/'+f.rep);return!!t&&Array.isArray(t.pics)&&!t.pics.includes(f.pid)&&f.ts<=t.ts}):[]}
let pruning=false,pruneT=0;const tried=new Set();
async function dropOld(){let kept=0;for(const f of oldReports(files)){if(tried.has(f.id)||f.drive&&!mcp||f.asset&&files.some(x=>x!==f&&(x.asset===f.asset||x.thumb===f.asset)))continue;tried.add(f.id);try{if(await dropFile(f.id,true))kept++}catch{kept++}}return kept}
async function prune(){clearTimeout(pruneT);if(!admin||pruning||!oldReports(files).some(f=>!tried.has(f.id)))return;if(busy||scanning||syncing||!cfgReady||!fready){pruneT=setTimeout(prune,5000);return}pruning=true;const n=files.length;try{await dropOld()}finally{pruning=false}if(files.length<n){touch();refresh()}}
function rebuild(){const P=new Map(base.p),C=new Map(base.c),X=[...(scanning?files:base.f)];
 for(const it of pend){const[,kind,k]=PATH.exec(it.path)||[];if(!kind||it.data?.fold)continue;if(Array.isArray(it.data?.dates)){const o=P.get(k),n=String(it.data.dates[0]);if(o?.raw?.[n])P.set(k,shape(k,{title:o.title||'',project:o.project,customer:o.customer,machines:{...o.raw,[n]:{...o.raw[n],...datesOf(it.data.dates[1])}}}));continue}if(kind==='files'){if(!X.some(f=>f.id===k))X.push({...safeFile(it.data),id:k,by:me})}
  else if(kind==='projects'){const o=P.get(k),n=fillIn(o&&{customer:o.customer,machines:o.raw},it.data,kind),m={...(o?.raw||{})};for(const s in n.machines)m[s]={...(m[s]||{}),...n.machines[s]};P.set(k,shape(k,{title:n.title??o?.title??'',project:o?.project||n.project,customer:n.customer||o?.customer||'',machines:m}))}
  else{const o=C.get(k);C.set(k,cshape(k,{...(o||{}),...fillIn(o,it.data,kind)}))}}
 projects=P;customers=C;const old=admin?[]:oldReports(X);files=old.length?X.filter(f=>!old.includes(f)):X}
/* The admin's window: checks what approved people added and moves it into the shared data */
/* Some people may not upload a PDF. Theirs comes in a few pieces through their own inbox, and the admin's window puts it together */
const PART=250000;
async function sendParts(row,f){const t=await b64(f),n=Math.ceil(t.length/PART),id='u'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);if(n>6)throw Error('This report is too large to save. Remove some pictures, or download the PDF instead.');for(let i=0;i<n;i++)await put(()=>db.doc(`inbox/${me}/items/${id}_${i}`).set({op:'part',data:t.slice(i*PART,(i+1)*PART),ts:Date.now()}));await inbox('set','files/'+id,{...row,parts:n});return{id}}
const partIds=(uid,k,n)=>/^u[a-z0-9]{8,30}$/.test(k)&&n>0&&n<=6?Array.from({length:n},(_,i)=>`inbox/${uid}/items/${k}_${i}`):[];
async function joinParts(ids){if(!ids.length||!assets)return'';const t=(await Promise.all(ids.map(async p=>{const s=await db.doc(p).get();return s.exists?String(s.data().data||''):''}))).join('');const ty=/^JVBERi[A-Za-z0-9+/]+={0,2}$/.test(t)?'application/pdf':/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(t)?'image/jpeg':'';if(!ty)return'';return(await assets.upload(new Blob([Uint8Array.from(atob(t),c=>c.charCodeAt(0))],{type:ty}))).id}
let taking=Promise.resolve();const seenIn=new Set();
const take=(uid,id,it)=>{const k0=uid+'/'+id;if(it?.op==='part'||seenIn.has(k0))return;seenIn.add(k0);taking=taking.then(async()=>{if(it?.op==='vote'){const d=cleanVote(it.data);if(d)await setVote(uid,d)}if(it?.op==='sol'){const d=cleanSol(it.data);if(d)await editSols(n=>{if(!n[it.data.id])n[it.data.id]={...d,by:uid,at:Math.min(Date.now(),+it.ts||Date.now())}});setTimeout(pushSols,500)}const[,kind,k]=PATH.exec(it?.path||'')||[];
  if(kind&&it.data){const ref=db.doc(`${kind}/${k}`),s=await ref.get(),now=s.exists?structuredClone(s.data()):null;
   if(kind==='projects'&&Array.isArray(it.data.dates)){const n=String(it.data.dates[0]),x=datesOf(it.data.dates[1]);if(now?.machines?.[n]&&!now.machines[n].removed&&Object.keys(x).length)await put(()=>ref.update({machines:{[n]:x}}))}
   else if(kind==='projects'&&Array.isArray(it.data.fold)){const[a,sn,m,path]=it.data.fold.map(x=>String(x||'')),q=pathOf(path);if(a===k&&now&&MENUS.some(x=>x[0]===m)&&q&&(!sn||now.machines?.[clean(sn)])){await setFold([k,clean(sn),m,q].join('|'),1);drivDirs().catch(()=>touch())}}
   else if(kind==='customers'&&Array.isArray(it.data.box)){const[k1,v]=it.data.box.map(x=>String(x||'').trim());if(k1.startsWith(k+'/')&&k1.length<300)await setBox(k1,v.slice(0,80))}
   else if(kind==='files'){const f=safeFile(it.data),ids=!now&&!f.asset&&f.rep?partIds(uid,k,+it.data.parts||0):[];if(ids.length){if(!assets)throw Error('wait');f.asset=await joinParts(ids);for(const p of ids)await db.doc(p).delete().catch(()=>{})}if(!now&&f.asset&&(f.project||f.customer))await put(()=>ref.set({...f,by:uid}))}
   else if(kind==='projects'?k===clean(it.data.project||now?.project||k)&&k!=='SAMPLE':k===ckey(it.data.name||now?.name||'')||now){
    if(kind==='projects'&&it.data.machines){const own=new Map([...projects.values()].flatMap(p=>p.machines.map(m=>[clean(m.serial),p.key])));for(const s of Object.keys(it.data.machines))if(own.has(s)&&own.get(s)!==k)delete it.data.machines[s]}
    const n=fillIn(now,it.data,kind);if(now){if(Object.keys(n).some(x=>x!=='machines')||Object.keys(n.machines||{}).length)await put(()=>ref.update(n))}else await put(()=>ref.set(kind==='customers'?{...Object.fromEntries(CF.map(x=>[x,''])),contacts:[],plants:[],...n}:n))}}
  await put(()=>db.doc(`inbox/${uid}/items/${id}`).delete())}).catch(()=>{seenIn.delete(k0);setTimeout(()=>take(uid,id,it),20000)})};
const inOpen=new Set();const watchInbox=ids=>{for(const uid of ids)if(!inOpen.has(uid)){inOpen.add(uid);db.collection(`inbox/${uid}/items`).onSnapshot(s=>{if(!admin||!approvedNow.has(uid))return;for(const x of[...s.docs].sort((a,b)=>(a.data().ts||0)-(b.data().ts||0)))take(uid,x.id,structuredClone(x.data()))},()=>inOpen.delete(uid))}};let approvedNow=new Set();
async function save(){
 const err=t=>$('q-err').textContent=t,name=form.project.trim(),key=clean(name);
 if(blocked())return err(blocked());
 if(!ready||!db)return err(down||'Storage is still loading. Please try again in a moment.');
 if(!key){$('q-project')?.focus();return err('Enter a project number.')}
 if(!form.edit&&(projects.has(key)||key==='SAMPLE'))return err(`Project ${projects.get(key)?.project||name} already exists. Open it to add equipment.`);
 const rows=form.rows.filter(r=>F.some(([k])=>String(r[k]??'').trim())),seen=new Set(),machines={};
 for(const r of rows){const s=r.serial.trim(),k=clean(s);
  if(!k)return err('Every equipment needs a serial number.');
  if(seen.has(k))return err(`Serial number ${s} is entered twice.`);seen.add(k);
  const own=ownerOf(s);if(own&&own.key!==key)return err(`Serial number ${s} already belongs to project ${own.project}.`);
  if(r.delivery&&[r.labor,r.warranty].some(d=>d&&d<r.delivery))return err(`For ${s}, a warranty date is before the delivery date.`);
  for(const[,l,a,b]of SVC)if(r[a]&&r[b]&&r[b]<r[a])return err(`For ${s}, the ${l} expiry date is before its start date.`);
  machines[k]={...Object.fromEntries(F.map(([k])=>[k,String(r[k]??'').trim()])),serial:s,removed:false}}
 for(const k of form.gone)if(admin&&!machines[k])machines[k]={removed:true};
 const b=$('q-save');b.disabled=true;b.textContent='Saving…';err('');busy=true;const f=form;
 try{const ref=store('projects/'+key),customer=allCust().get(ckey(f.customer))?.name||f.customer.trim();
  if(f.edit)await rush(()=>ref.update({project:name,customer,machines}));
  else{const s=await rush(()=>ref.get());if(s.exists)throw Error('This project was just added by someone else.');await rush(()=>ref.set({project:name,customer,machines,created:ahead(0)}))}
  const old=projects.get(key),m={...(old?.raw||{}),...machines};projects.set(key,shape(key,{project:old?.project||name,customer,machines:m}));
  busy=false;{const old=new Set(f.rows.filter(x=>x.old).map(x=>clean(x.serial)));makeFor(key,rows.filter(x=>!old.has(clean(x.serial))).map(x=>x.serial.trim()))}touch();form=null;go('project',{key,serial:'',note:f.edit?'Changes saved.':'Project saved. You can upload its documents in the Documents tab.'})}
 catch(e){busy=false;if($('q-err')){b.disabled=false;b.textContent='Save project';err('Not saved. '+why(e))}}}
/* title is the name people give a project box. A local change that does not know it keeps it */
const shape=(key,d)=>({key,title:String(d.title??projects.get(key)?.title??''),project:String(d.project||key),customer:String(d.customer||''),raw:d.machines||{},machines:Object.values(d.machines||{}).filter(m=>m&&!m.removed&&m.serial)});
/* Small preview so the page can show the picture; the full picture is in Google Drive */
async function preview(blob){try{const b=await createImageBitmap(blob),k=Math.min(1,1000/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*k));c.height=Math.max(1,Math.round(b.height*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);const j=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.8));return j&&assets?(await assets.upload(j)).id:''}catch{return''}}
const wantsPreview=(name,type,section)=>/^image\//.test(type||'')||section==='picture'&&!/\.(pdf|docx?|xlsx?)$/i.test(name);
async function upload(list,at,sec){
 const msg=t=>{for(const i of at?['q-popmsg']:sec?['q-cmsg']:['q-upmsg']){const e=$(i);if(e)e.textContent=t}},isC=!at&&V.view==='customer',o=at?{project:at.key,customer:'',serial:at.serial,text:'serial number '+at.serial}:isC?{project:'',customer:V.key,serial:'',text:''}:target(V.dt),fs=[...list],done=[],bad=[],section=sec||(at?at.section:isC?V.csec:V.sec),was=section==='logo'?logosOf(o.customer).map(x=>x.id):[];if(!fs.length||busy)return;
 if(!o){$('q-upload').value='';$('q-upmsg').textContent=V.dt.trim()?`${V.dt} was not found. Enter a saved project number, serial number or customer name.`:'First enter the project number, serial number or customer.';$('q-dt').focus();return}busy=true;(at?box:out).querySelectorAll('input[type=file]').forEach(e=>e.disabled=true);
 for(const[i,f]of fs.entries()){msg(`Uploading ${i+1} of ${fs.length}: ${f.name}`);
  try{if(f.size>MAXF)throw Error('is larger than 16 MB. Add it to your folder in Google Drive yourself, and the app will link it');if(!f.size)throw Error('is empty');const row={project:o.project,customer:o.customer,serial:o.serial,section:section==='auto'?/^image\//.test(f.type)?'picture':'other':section,name:f.name.slice(0,200),asset:'',at:ahead(0),ts:Date.now(),...(at?.menu?{menu:at.menu,...(at.issue?{issue:at.issue}:{})}:{})};if(sec==='logo')try{await createImageBitmap(f)}catch{throw Error('this picture cannot be shown. Use a PNG or JPG file')}let a=null;if(mcp){if(!cfgReady)throw Error('the saved data is still loading, please try again');Object.assign(row,await keepFile(row,f));if(wantsPreview(f.name,f.type,row.section))row.thumb=await preview(f)}else{a=await assets.upload(f);row.asset=a.id}
   try{const r=await put(()=>addFile(row));if(!files.some(x=>x.id===r.id))files=[...files,{...row,id:r.id}]}catch(e){if(row.thumb)assets?.delete(row.thumb).catch(()=>{});if(a)assets.delete(a.id).catch(()=>{});else if(row.asset)assets?.delete(row.asset).catch(()=>{});else gd('trash_file',{fileId:row.drive}).catch(()=>{});throw e}
   done.push(f.name)}catch(e){bad.push(`${f.name}: ${NEED[e?.code]||why(e)}`)}}
 if(done.length&&was.length&&admin)for(const id of was)await dropFile(id,true).catch(()=>{});busy=false;if(done.length)touch();say([done.length&&sec==='logo'?'Logo saved.':done.length&&`${plural(done.length,'file')} uploaded${o.text?' to '+o.text:''}.`,bad.length&&'Not uploaded. '+bad.join('; ')].filter(Boolean).join(' '),bad.length);draw()}
/* The file in Drive goes to the Drive trash only when that one document is removed */
async function dropFile(id,trash){if(!admin)throw Error(ONLY);const f=files.find(x=>x.id===id);if(!f)return;let kept=false;
 if(trash&&f.drive&&mcp){try{await gd('trash_file',{fileId:f.drive})}catch{kept=true;await remember({ignore:{...(cfg.ignore||{}),[f.drive]:1}})}}
 if(trash&&f.copy&&mcp)await gd('trash_file',{fileId:f.copy}).catch(()=>{});
 if(trash&&f.src&&!f.drive){kept=true;await remember({ignore:{...(cfg.ignore||{}),[id]:1}})}
 await db.doc('files/'+id).delete();files=files.filter(x=>x.id!==id);if(f.asset)await assets?.delete(f.asset).catch(()=>{});if(f.thumb)await assets?.delete(f.thumb).catch(()=>{});return kept}
async function act(fn,ok,after){if(busy)return;busy=true;try{const x=await fn();say(typeof ok==='function'?ok(x):ok)}catch(e){say('Not removed. '+why(e),true);after=null}busy=false;if(!V.bad)touch();after?after():draw()}
async function wipe(b){
 if(busy||!admin)return;busy=true;b.disabled=true;const ps=[...projects.keys()],cs=[...customers.keys()],fs=files.map(f=>f.id);self.QBulk=true;wiping={n:0,all:ps.length+cs.length+fs.length,stop:false};showWipe();
 const step=async fn=>{if(wiping.stop)throw{stop:1};await put(fn);wiping.n++;showWipe()},end=()=>{const w=wiping;wiping=null;self.QBulk=false;self.QFlush().catch(()=>{});busy=false;showWipe();return w};
 try{for(const id of fs)await step(()=>dropFile(id));for(const k of ps)await step(async()=>{await db.doc('projects/'+k).delete();projects.delete(k)});for(const k of cs)await step(async()=>{await db.doc('customers/'+k).delete();customers.delete(k)});
  await put(()=>remember({hold:true,skip:{},scanAt:'',scanKeys:''}));end();touch();for(const k in mem)delete mem[k];V.m={};setM();go('main',{clr:false,note:'All data cleared.'})}
 catch(e){const w=end();touch();go('main',e?.stop?{clr:false,note:`Deleting was stopped. ${w.n} of ${w.all} records were deleted. The rest is still here.`}:{clr:true,note:`Stopped after ${w.n} of ${w.all}. ${why(e)} Press Delete everything to continue.`,bad:true})}}
const ONLY='Only the admin can delete data.';
async function goneDelete(){if(!admin||busy||!lap.gone)return;busy=true;const own=new Map([...projects.values()].flatMap(p=>p.machines.map(x=>[clean(x.serial),p.key])));
 try{for(const g of lap.gone){const k=own.get(g.key);if(!k)continue;const c={machines:{[g.key]:{removed:true}}};await put(()=>db.doc('projects/'+k).update(c));mergeLocal(k,c)}lap.gone=null;lap.seen='';busy=false;await sync(true)}catch(e){busy=false;lapSay('Not deleted. '+why(e),true);refresh()}}
/* First click asks, second click within 5 seconds does it */
function sure(b,q='Click again to remove for good'){if(b.dataset.sure)return true;const t=b.textContent;b.dataset.sure=1;b.textContent=q;setTimeout(()=>{delete b.dataset.sure;b.textContent=t},5000);return false}

/* ---------- import ---------- */
const plain=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
const MON='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function toDate(v){
 if(v==null||String(v).trim()==='')return'';let y,m,d;
 if(typeof v==='number'){const c=XLSX.SSF.parse_date_code(v);if(!c||c.y<1980||c.y>2100)return null;({y,m,d}=c)}
 else{const s=String(v).trim();let r;
  if(r=/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))[y,m,d]=[+r[1],+r[2],+r[3]];
  else if(r=/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/.exec(s)){[d,m,y]=[+r[1],+r[2],+r[3]];if(m>12)[d,m]=[m,d]}
  else if(r=/^(\d{1,2})[ -]([a-z]{3})[a-z]*[ ,-]+(\d{2}|\d{4})$/i.exec(s))[d,m,y]=[+r[1],MON.indexOf(r[2].toLowerCase())+1,+r[3]];
  else return null;if(y<100)y+=2000}
 const t=new Date(y,m-1,d);return m>=1&&t.getMonth()===m-1&&t.getDate()===d?iso(t):null}
function mapCols(head){const map={},used=new Set();for(const k of['pstart','pend','astart','aend','labor','warranty','weight','cycle','delivery','serial','alias','bp','resin','project','plant','location','customer','model']){let i=-1;for(const re of IF.find(f=>f[0]===k)[2]){i=head.findIndex((h,i)=>!used.has(i)&&re.test(plain(h)));if(i>=0)break}map[k]=i;if(i>=0)used.add(i)}return map}
async function readList(f){
 if(!ready)return go('home',{note:down||'Projects are still loading. Please try again in a moment.',bad:true});
 try{const buf=await f.arrayBuffer(),wb=/\.csv$/i.test(f.name)?XLSX.read(new TextDecoder().decode(buf),{type:'string',raw:true}):XLSX.read(buf,{type:'array'});
  let best=null;for(const n of wb.SheetNames){const a=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null,blankrows:false});
   a.slice(0,15).forEach((r,i)=>{const head=Array.from(r,h=>String(h??'').trim()),map=mapCols(head),score=Object.values(map).filter(x=>x>=0).length;if(!best||score>best.score)best={score,head,map,rows:a.slice(i+1),name:f.name+(wb.SheetNames.length>1?', sheet '+n:'')}})}
  if(!best||!best.rows.length)throw Error('no rows were found');imp=best;imp.over=false;if(rowNumbers()){imp.map.project=-1;imp.wasRow=true}go('import')}
 catch(e){go('home',{note:`Could not read ${f.name}: ${e.message||'unknown format'}.`,bad:true})}}
const cellOf=(row,k)=>imp.map[k]>=0?row[imp.map[k]]:null,textOf=(row,k)=>String(cellOf(row,k)??'').replace(/\s*\(https?:\/\/[^)]*\)/g,'').replace(/\s+/g,' ').trim();
/* True when the project column only counts the rows: 1, 2, 3 */
function rowNumbers(){const v=imp.rows.map(r=>textOf(r,'project')).filter(Boolean);return imp.map.project>=0&&v.length>3&&new Set(v).size===v.length&&v.every(x=>/^\d+$/.test(x)&&+x<=imp.rows.length+5)}
const DATES=['delivery','labor','warranty','pstart','pend','astart','aend'],REST=['alias','model','bp','location','plant','weight','cycle','resin'];
function plan(){
 const groups=new Map(),ups=new Map(),seen=new Set(),r={groups,ups,machines:0,upd:0,same:0,diff:0,dup:0,blank:0,conf:0,badDate:0,rowNo:rowNumbers()};
 const own=new Map([...projects.values()].flatMap(p=>p.machines.map(m=>[clean(m.serial),[p,m]])));
 for(const row of imp.rows){if(!row.some(v=>v!=null&&String(v).trim()))continue;const project=textOf(row,'project'),serial=textOf(row,'serial'),pk=clean(project),sk=clean(serial),ex=own.get(sk);
  if(!sk||!pk&&!ex){r.blank++;continue}if(seen.has(sk)){r.dup++;continue}seen.add(sk);
  const v={};for(const k of REST)v[k]=textOf(row,k);for(const k of DATES){const d=toDate(cellOf(row,k));if(d===null)r.badDate++;v[k]=d||''}
  if(ex){const[p,m]=ex;if(pk&&pk!==p.key){r.conf++;continue}
   const up={};let diff=0;for(const k in v)if(v[k]&&v[k]!==String(m[k]??'')){if(m[k])diff=1;if(!m[k]||imp.over)up[k]=v[k]}
   r.diff+=diff;const cust=!p.customer&&textOf(row,'customer');
   if(Object.keys(up).length||cust){const u=ups.get(p.key)||{machines:{}};if(!ups.has(p.key))ups.set(p.key,u);if(cust)u.customer=cust;u.machines[sk]=up;r.upd++}else r.same++;continue}
  let g=groups.get(pk);if(!g)groups.set(pk,g={project,customer:'',machines:{}});g.customer||=textOf(row,'customer');g.machines[sk]={serial,...v,removed:false};r.machines++}
 return r}
async function runImport(){
 const r=plan(),b=out.querySelector('[data-runimport]');b.disabled=true;busy=true;let n=0;const total=r.groups.size+r.ups.size,tick=()=>{n++;if($('q-err'))$('q-err').textContent=`Saving project ${n} of ${total}`};
 const local=(k,g)=>{const o=projects.get(k),m={...(o?.raw||{})};for(const s in g.machines)m[s]={...(m[s]||{}),...g.machines[s]};projects.set(k,shape(k,{project:o?.project||g.project,customer:o?.customer||g.customer,machines:m}))};
 try{for(const[k,g]of r.groups){const ref=store('projects/'+k);if(projects.has(k))await put(()=>ref.update({machines:g.machines}));else await put(()=>ref.set({...g,created:ahead(0)}));local(k,g);tick()}
  for(const[k,u]of r.ups){await put(()=>store('projects/'+k).update(u));local(k,u);tick()}
  busy=false;const fresh=[...r.groups.keys()];if(fresh.length<=25)fresh.forEach(k=>makeFor(k));touch();imp=null;go('home',{q:'',note:`Import finished. ${r.machines} new equipment added, ${r.upd} existing equipment updated.${admin&&fresh.length>25?' To create their folders in Google Drive, go to Documents, press Google Drive folder, then Create project folders.':''}`})}
 catch(e){busy=false;go('import');$('q-err').textContent=`Stopped after ${plural(n,'project')}. ${why(e)} Press Import to continue with the rest.`}}

/* ---------- events ---------- */
out.addEventListener('click',e=>{const r=e.target.closest('[data-eqrow]');if(r&&!e.target.closest('button,a')&&!String(getSelection()))r.querySelector('[data-pop]').click()});
out.addEventListener('submit',e=>{e.preventDefault();if('nform'in e.target.dataset)return nfSave();const f=e.target.dataset.f;f==='save'?save():f==='csave'?csave():f==='ren'?renSave():f==='bxren'?bxSave():f==='hfind'?hfind(e.target.querySelector('input').value.trim(),e.target.dataset.kind):({find,cfind,dfind})[f]?.(e.target.querySelector('input').value.trim())});
out.addEventListener('input',e=>{const t=e.target;if(t.dataset.c)cform[t.dataset.c]=t.value;else if(t.dataset.pfk)cform.plants[t.dataset.pi][t.dataset.pfk]=t.value;else if(t.dataset.ck)cform.contacts[t.dataset.ci][t.dataset.ck]=t.value;else if(t.dataset.k)form.rows[t.dataset.i][t.dataset.k]=t.value;else if(t.id==='q-project')form.project=t.value;else if(t.id==='q-customer')form.customer=t.value;else if(t.id==='q-search')V.q=t.value;else if(t.id==='q-dt')V.dt=t.value;else if(t.id==='q-ren')V.renv=t.value;else if(t.id==='q-dir')V.dir=t.value;else if(t.dataset.m)V.m[t.dataset.m]=t.value});
out.addEventListener('change',e=>{const t=e.target;if(t.id==='q-into')V.into=t.value;else if(t.id==='q-mgkeep'){V.mg.into=t.value;mgPaint()}else if(t.dataset.mgk){const k=t.dataset.mgk;V.mg.keys=t.checked?[...new Set([...V.mg.keys,k])]:V.mg.keys.filter(x=>x!==k);mgPaint()}});
out.addEventListener('change',e=>{const t=e.target,k=t.dataset.pick||t.dataset.pickall;if(!k)return;const s=V.sel[k];if(t.dataset.pick)t.checked?s.add(t.value):s.delete(t.value);else out.querySelectorAll(`[data-pick=${k}]`).forEach(x=>t.checked?s.add(x.value):s.delete(x.value));V.askdel=false;paintSel(k)});
out.addEventListener('change',e=>{const t=e.target;if(t.id==='q-sortcu'){V.sort.cu=[t.value,!['projects','eq','war'].includes(t.value)];V.rows=0;live()}else if(t.id==='q-sec')V[V.view==='customer'?'csec':'sec']=t.value;else if(t.id==='q-serial')V.serial=t.value;else if(t.id==='q-upload')upload(t.files);else if(t.dataset.cup)upload(t.files,null,t.dataset.cup);else if(t.id==='q-ctry')setCountry(t.value);else if(t.id==='q-import'&&t.files[0])readList(t.files[0]);else if(t.dataset.flt){const k=t.dataset.flt;if(t.value==='*')delete fset()[k];else fset()[k]=t.value.slice(1);V.rows=0;const id=t.id;glide(draw);$(id)?.focus()}else if(t.id==='q-over'){imp.over=t.checked;draw();$('q-over')?.focus()}else if(t.dataset.map){imp.map[t.dataset.map]=+t.value;const id=t.id;draw();$(id).focus()}});
const onClick=async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset,p=project(V.key);if(bxClick(d))return;
 if('goto'in d){V.flt=d.goto==='soon'?{wstatus:ST.soon[0]}:{};V.sort.eq=d.goto==='war'?['warranty',false]:null;V.q='';mem.projects&&(mem.projects.q='');return go('home')}if('popx'in d)return box.close();if('pop'in d)return openPop(d.pk,d.pop);if('svc'in d){V.svc=true;pop();$('q-v-delivery')?.focus();return}if('svcx'in d)return svcDone();if('all'in d){V.sall=V.sall==='x'?'':'x';return pop()}if(box.contains(b)&&('cust'in d||'open'in d||'pdocs'in d)){V.sn=null;box.close()}
 if(!admin&&['bulk','bulkgo','delfile','delproject','delcust','mergecust','askclear','wipe','gonedel'].some(k=>k in d)){say(ONLY,true);return draw()}
 if('open'in d){const q=clean(V.q),m='serialQ'in d&&q?project(d.open)?.machines.filter(m=>clean(m.serial).includes(q)):[];go('project',{key:d.open,serial:'',hit:m?.length===1?clean(m[0].serial):''})}
 else if('sort'in d){const s=V.sort[d.sort];V.sort[d.sort]=[d.key,s?.[0]===d.key?!s[1]:true];if($('q-live'))live();else draw();$(b.id)?.focus()}
 else if('unsel'in d){const k=V.view==='docs'?'doc':'eq';unsel();paintSel(k)}
 else if('bulk'in d){V.askdel=true;paintSel(d.bulk);out.querySelector('[data-bulkno]')?.focus()}
 else if('bulkno'in d){V.askdel=false;paintSel(V.view==='docs'?'doc':'eq')}
 else if('bulkgo'in d)bulkDelete(d.bulkgo);
 else if('cust'in d)go('customer',{key:d.cust});
 else if('pclear'in d){V.pf={};draw()}
 else if('fopen'in d){V.fopen=!V.fopen;draw();out.querySelector('[data-fopen]')?.focus()}
 else if('more'in d){V.rows=(V.rows||0)+1;draw()}
 else if('mkrep'in d){const at=V.sn||{key:V.key,serial:''},q=project(at.key),m=q?.machines.find(x=>clean(x.serial)===clean(at.serial));if(V.sn){V.sn=null;box.close()}go('report');self.QReport?.begin({customer:q?.customer||'',project:q?.project||'',serial:m?.serial||'',model:m?.model||''})}
 else if('nf'in d)nfOpen(d.nf);else if('nfx'in d)nfOpen('');else if('rmdir'in d)rmDir(d.rmdir,b);
 else if('mkmenu'in d){if(!busy&&!scanning)mkMenus(V.sn?{key:V.sn.key,serial:project(V.sn.key).machines.find(x=>clean(x.serial)===clean(V.sn.serial)).serial}:{key:V.key,serial:''},b);else b.textContent='Please try again in a moment'}
 else if('pdocs'in d){const n=project(d.pdocs).project;V.dt=n;V.tool='';go('docs',{q:n})}
 else if('call'in d){V.call=V.call===V.key?'':V.key;draw()}
 else if('chome'in d)go('chome',{q:''});
 else if('go'in d){delete mem[d.go];go(START[d.go],{q:''})}
 else if('askclear'in d){V.clr=true;draw();$('q-clr').scrollIntoView({block:'nearest'})}
 else if('unclear'in d){if(!busy){V.clr=false;draw()}}
 else if('wipe'in d){if($('q-sure').value.trim().toUpperCase()!=='DELETE'){$('q-sure').focus();return}wipe(b)}
 else if('lapon'in d)sync(true);
 else if('tool'in d){V.tool=b.getAttribute('aria-expanded')==='true'?'':d.tool;draw();out.querySelector(`[data-tool=${d.tool}]`)?.focus()}
 else if('chdir'in d)pickDir();
 else if('scan'in d)scanNow(true);
 else if('mkdirs'in d)mkdirs();
 else if('gonekeep'in d){lap.keep=true;lap.gone=null;sync(true)}
 else if('gonedel'in d)goneDelete();
 else if('xlsx'in d)download();
 else if('frx'in d){V.fr=null;draw()}
 else if('frcopy'in d){const u='https://drive.google.com/drive/folders/'+encodeURIComponent(V.fr.parent||V.fr.id);let ok=0;const t=out.querySelector('.q-frn');try{await navigator.clipboard.writeText(V.fr.title);ok=1}catch{const g=getSelection(),z=document.createRange();z.selectNodeContents(t);g.removeAllRanges();g.addRange(z);try{ok=document.execCommand('copy')}catch{}}toast(ok?'Name copied. In Google Drive, right-click the folder, choose Rename and paste.':'Select the name and copy it, then rename the folder in Google Drive.');const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.click()}
 else if('ren'in d){V.ren=d.ren;V.renv=allCust().get(d.ren)?.name||'';live();$('q-ren')?.focus();$('q-ren')?.select()}
 else if('renx'in d){const k=V.ren;V.ren='';live();out.querySelector(`[data-ren="${CSS.escape(k)}"]`)?.focus()}
 else if('newcust'in d){openCform(null,d.newcust);$(d.newcust?'q-c-address':'q-c-name').focus()}
 else if('editcust'in d)openCform(customer(V.key));
 else if('ccancel'in d){if(busy)return;const back=cform?.edit;cform=null;go(back?'customer':'chome')}
 else if('addcontact'in d){cform.contacts.push(noContact());draw();$('q-k-name-'+(cform.contacts.length-1)).focus()}
 else if('toplant'in d){const c=allCust().get(V.key),k=d.toplant,was=b.getAttribute('aria-expanded')==='true';if(c){V.plb.set(c.key,was?null:k);draw();const x=$(pid(k));if(x)unfold(x);$('q-plb-'+pid(k))?.focus({preventScroll:true});if(x&&x.getBoundingClientRect().top>innerHeight-160)x.scrollIntoView({behavior:moving()?'smooth':'auto',block:'nearest'})}}
 else if('editplant'in d){openCform(customer(V.key));let i=cform.plants.findIndex(x=>clean(x.name)===d.editplant);if(i<0){cform.plants.push(noPlant());i=cform.plants.length-1;draw()}const x=$(`q-p-${d.editplant==='+'?'name':'address'}-${i}`);x?.scrollIntoView({block:'center'});x?.focus({preventScroll:true})}
 else if('addplant'in d){cform.plants.push(noPlant());draw();$('q-p-name-'+(cform.plants.length-1)).focus()}
 else if('prm'in d){cform.plants.splice(+d.prm,1);draw()}
 else if('crm'in d){cform.contacts.splice(+d.crm,1);draw()}
 else if('mgon'in d){V.mg=V.mg?null:{keys:[],into:''};V.ren='';draw();out.querySelector('[data-mgon]')?.focus()}
 else if('mgset'in d){V.mg={keys:JSON.parse(d.mgset),into:''};V.ren='';draw();scrollTo(0,0);out.querySelector('#q-mgkeep')?.focus({preventScroll:true})}
 else if('mgoff'in d){V.mg.keys=V.mg.keys.filter(k=>k!==d.mgoff);mgPaint()}
 else if('mgx'in d){V.mg=null;draw()}
 else if('mggo'in d)mgGo(b);
 else if('mergecust'in d){const to=$('q-into').value,m=t=>{const x=$('q-mgmsg');if(x)x.textContent=t};if(!to)return m('Choose the customer to keep.');const k=V.key,n=customer(k).name,t=customer(to).name;if(sure(b,'Click again to merge')){b.disabled=true;m('Merging…');mergeCust(k,to,m).then(()=>{V.into='';go('customer',{key:to,note:`${n} is now part of ${t}.`})}).catch(e=>{draw();$('q-mgmsg')&&m('Not merged. '+why(e))})}}
 else if('delcust'in d){if(sure(b)){const k=V.key,n=customer(k).name;act(async()=>{for(const f of cdocs(k))await dropFile(f.id);await db.doc('customers/'+k).delete();customers.delete(k);await remember({skip:{...(cfg.skip||{}),['c:'+k]:1}})},'',()=>go('chome',{note:`Customer ${n} removed.`}))}}
 else if('newfor'in d){form={edit:false,project:'',customer:customer(V.key).name,rows:[blank()],gone:[]};go('form');$('q-project').focus()}
 else if('home'in d||'clear'in d){V.q='';if('clear'in d){V.flt={};V.cf={};V.df={}}if('clear'in d&&V.view==='main'){V.m={};setM();setTimeout(()=>QMenu.open('q-m-'+V.hk))}go('clear'in d?START[group(V.view)]:'home',{q:''})}
 else if('new'in d){form={edit:false,project:d.new,customer:'',rows:[{...blank(),serial:d.sn||''}],gone:[]};go('form');$(d.new?'q-customer':'q-project').focus()}
 else if('edit'in d){form={edit:true,project:p.project,customer:p.customer,rows:[...p.machines.map(m=>({...blank(),...m,old:true,was:m})),...(p.machines.length?[]:[blank()])],gone:[]};go('form')}
 else if('cancel'in d){if(busy)return;const back=V.view==='form'&&form?.edit;if(V.view==='import')imp=null;else form=null;go(back?'project':'home')}
 else if('addrow'in d){form.rows.push(blank());draw();$('q-serial-'+(form.rows.length-1)).focus()}
 else if('rm'in d){const r=form.rows.splice(+d.rm,1)[0];if(r.old)form.gone.push(clean(r.serial));draw()}
 else if('runimport'in d)runImport();
 else if('delfile'in d){if(sure(b))act(()=>dropFile(d.delfile,true),k=>k?'Removed from the app. Google does not let the app delete a file that you added to Drive yourself, so the file is still in your Drive.':'Document removed. Its file is in the Google Drive trash.')}
 else if('delproject'in d){if(sure(b)){const k=V.key;act(async()=>{for(const f of docsOf(k))await dropFile(f.id);await db.doc('projects/'+k).delete();projects.delete(k);await remember({skip:{...(cfg.skip||{}),['p:'+k]:1}})},'',()=>go('home',{note:`Project ${p.project} removed.`}))}}};
out.addEventListener('click',onClick);box.addEventListener('click',onClick);
const svcDone=()=>{V.svc=false;$('q-svc')?.remove();pop();box.querySelector('[data-svc]')?.focus()};
/* Saves the dates of the serial number that is open. Everybody who is approved may change them: another person's change goes through the admin's window */
const SNDATES=['delivery','labor','warranty','pstart','pend','astart','aend'],datesOf=x=>Object.fromEntries(SNDATES.filter(k=>x&&k in x&&(x[k]===''||/^\d{4}-\d\d-\d\d$/.test(x[k])&&day(x[k]))).map(k=>[k,x[k]]));
async function svcSave(){
 const err=t=>$('q-verr').textContent=t,p=project(V.sn?.key),k=clean(V.sn?.serial),m=p?.machines.find(x=>clean(x.serial)===k),n={};if(!m||busy)return;
 for(const[f,l]of[['delivery','delivery'],['labor','labor warranty'],['warranty','part warranty']]){const i=$('q-v-'+f);if(i.validity?.badInput)return err(`The ${l} date is not complete.`);n[f]=i.value}
 for(const[,l,a,b]of SVC){for(const f of[a,b]){const i=$('q-v-'+f);if(i.validity?.badInput)return err(`The ${l} date is not complete.`);n[f]=i.value}if(n[a]&&n[b]&&n[b]<n[a])return err(`The ${l} expiry date is before its start date.`)}
 for(const f in n)if(n[f]===(m[f]||''))delete n[f];if(!Object.keys(n).length)return svcDone();
 const b=box.querySelector('#q-svc .red');b.disabled=true;err('');busy=true;
 try{const g={[k]:{serial:m.serial,...n}};if(admin)await rush(()=>db.doc('projects/'+p.key).update({project:p.project,customer:p.customer,machines:g}));else await rush(()=>inbox('update','projects/'+p.key,{dates:[k,n]}));mergeLocal(p.key,{project:p.project,machines:g});busy=false;touch();V.note=admin?'Dates saved.':'Dates saved. Other users see them when the admin opens the app.';V.bad=false;V.svc=false;$('q-svc')?.remove();draw();box.querySelector('[data-svc]')?.focus()}
 catch(e){busy=false;b.disabled=false;err('Not saved. '+why(e))}}
box.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='q-svc')svcSave();else if('nform'in e.target.dataset)nfSave()});
for(const w of[box,out]){w.addEventListener('input',e=>{if(e.target.id==='q-nfn'){V.nfv=e.target.value;const x=$('q-nferr');if(x)x.textContent=''}});w.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.id==='q-nfn'){e.stopPropagation();e.preventDefault();nfOpen('')}});w.addEventListener('change',e=>{const t=e.target;if(t.id==='q-psec'){V.psec=t.value;return}if(!('popup'in t.dataset))return;e.stopPropagation();const at=V.sn||V.view==='project'&&{key:V.key,serial:''};if(!at)return;const k=t.dataset.pmenu,fold=t.dataset.pfold||'';if(!k)return upload(t.files,{...at,section:t.dataset.popup,menu:'doc'});
 upload(t.files,{...at,serial:V.sn?at.serial:t.dataset.psn||'',section:k==='doc'&&!fold?w.querySelector('#q-psec')?.value||'other':'auto',menu:k,issue:fold})})}

/* ---------- Google Drive ----------
   Documents and the master file are saved through the viewer's own Google Drive connector.
   db settings/drive {root, folders:{<path>:<folder id>}, master, masterUrl} remembers where things are, because a new folder can take
   a while to show up in a Drive search. Only the tab that made a change writes the master file. */
const GD='Google Drive',ROOT='Q-Servicedata',FOLDER='application/vnd.google-apps.folder',XL='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
let mcp=null,cfg={},cfgReady=false,queue=Promise.resolve();const checked=new Set();
/* ---------- pictures open here, inside the app ---------- */
const lb=document.createElement('dialog');lb.id='q-lb';lb.setAttribute('aria-label','Picture');app.append(lb);
const EXTM={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',svg:'image/svg+xml',pdf:'application/pdf'},extOf=n=>(/\.([a-z0-9]{1,8})$/i.exec(n||'')?.[1]||'').toLowerCase(),PICX=/\.(jpe?g|png|webp|gif|bmp)$/i;
const unb64=(t,type)=>{const s=atob(t.replace(/\s/g,'')),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Blob([a],{type})};
/* A file in a connector's answer: a picture block, a resource with bytes, or plain text */
function fileIn(r,name){const l=[...(r?.content||[]),...(r?.result?.content||[])],type=EXTM[extOf(name)]||'application/octet-stream';
 for(const b of l){if(b?.type==='image'&&b.data)return unb64(b.data,b.mimeType||type);const x=b?.resource?.blob||b?.blob;if(x)return unb64(x,EXTM[extOf(name)]||b.resource?.mimeType||type)}
 for(const b of l)if(typeof b?.resource?.text==='string')return new Blob([b.resource.text],{type:'text/plain'});
 const t=l.find(b=>typeof b?.text==='string')?.text||'';if(t&&/\.(txt|csv|md|json|log|xml|html?|ics|eml)$/i.test(name)&&!/^\s*\{?"?(error|code)\b/i.test(t))return new Blob([t],{type:'text/plain'});
 throw Error(t.slice(0,200)||'The file is empty.')}
/* Files that were read stay in memory, the newest 60 */
const got=new Map();function fetchFile(x){const k=x.ref||x.drive||x.src;let p=got.get(k);if(p)return p;p=(async()=>{for(let i=0;;i++)try{
  if(x.drive&&mcp){const r=await mcp.callTool(GD,'download_file_content',{fileId:x.drive});try{return fileIn(r,x.name)}catch{return unb64(blobOf(r,true),EXTM[extOf(x.name)]||'application/octet-stream')}}
  if(!x.src)throw Error('It is not available here.');const r=await fetch(x.src);if(!r.ok)throw Error('It is not available here.');return await r.blob()
 }catch(e){if(i>=3||!(LATER.includes(e?.code)||e?.retryable))throw e;await nap(1000*(i+1))}})();got.set(k,p);p.catch(()=>got.delete(k));if(got.size>60)got.delete(got.keys().next().value);return p}
const fileWhy=e=>/too.?large/i.test((e?.message||'')+(e?.code||''))?'This file is larger than 5 MB, so it cannot be opened here.':['approval_required','consent_required'].includes(e?.code)?'Access to this file was not allowed. Try again and choose Allow.':e?.code==='needs_reauth'?'Please sign in again in Claude under Settings, Connectors.':['not_in_manifest','blocked_by_policy','server_not_connected'].includes(e?.code)?'This file cannot be opened with your account.':'The file could not be read. Please try again.';
const urls=new Map(),urlOf=b=>{if(!urls.has(b))urls.set(b,URL.createObjectURL(b));return urls.get(b)};
/* Claude saves only some file types. Mails and older Office files are put in a ZIP file, which every computer can open */
const ZIPX=/\.(msg|eml|doc|xls|ppt|rtf|log|xml|bmp|heic|dwg)$/i;
async function zipOf(name,blob){const d=new Uint8Array(await blob.arrayBuffer()),n=new TextEncoder().encode(name);let c=-1;for(let i=0;i<d.length;i++){c^=d[i];for(let k=0;k<8;k++)c=c>>>1^(c&1?0xEDB88320:0)}c=(c^-1)>>>0;
 const now=new Date(),t=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1,y=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate(),put2=(size,f)=>{const v=new DataView(new ArrayBuffer(size));f((o,x)=>v.setUint16(o,x,true),(o,x)=>v.setUint32(o,x,true));return v.buffer};
 const both=(a,b,o)=>{a(o,20);a(o+2,0x800);a(o+4,0);a(o+6,t);a(o+8,y);b(o+10,c);b(o+14,d.length);b(o+18,d.length);a(o+22,n.length)};
 return new Blob([put2(30,(a,b)=>{b(0,0x04034b50);both(a,b,4)}),n,d,put2(46,(a,b)=>{b(0,0x02014b50);a(4,20);both(a,b,6)}),n,put2(22,(a,b)=>{b(0,0x06054b50);a(8,1);a(10,1);b(12,46+n.length);b(16,30+n.length+d.length)})],{type:'application/zip'})}
async function saveFile(x,b){const t=b.textContent;if(b.dataset.on)return;b.dataset.on=1;b.textContent='Getting file…';const host=b.closest('li,.q-lbh'),tell=m=>{let e=host?.querySelector('.q-dn');if(!m)return e?.remove();if(!host)return toast(m);if(!e){e=document.createElement('p');e.className='q-dn';e.setAttribute('role','status');host.append(e)}e.textContent=m};tell('');let end='';
 try{const blob=await fetchFile(x),d=await self.claude?.use?.('downloads');if(!d)throw{own:'Downloads are not available here.'};b.textContent='Saving…';const filename=x.name.replace(/[\\/:*?"<>|]/g,'-');
  try{await d.save({filename,data:blob})}catch(e){if(e?.code!=='rejected_extension')throw e;if(!ZIPX.test(filename))throw{own:'This type of file cannot be downloaded here.'};await d.save({filename:filename+'.zip',data:await zipOf(filename,blob)});tell('Saved as a ZIP file. Open it to get the original file.')}
  end='Downloaded'}
 catch(e){end=e?.code==='declined'?t:'Try again';if(end!==t)tell(e?.own||(e?.code==='rate_limited'?'Another download is still open. Finish it, then try again.':e?.code==='host_unavailable'?'This device cannot save files from the app. Open the app on a computer.':fileWhy(e)))}
 b.textContent=end;delete b.dataset.on;if(end!==t)setTimeout(()=>{if(b.isConnected&&!b.dataset.on)b.textContent=t},2500)}
/* ----- one picture ----- */
let lbs=[],lbi=0;
function openPics(list,i){lbs=list;lbi=i;if(!lb.open){lb.showModal();lb.style.display=''}lbDraw()}
function lbDraw(){const x=lbs[lbi],n=lbs.length;if(!x)return;lb.innerHTML=`<div class="q-lbh"><div><b>${esc(x.label||x.name)}</b>${n>1?`<span>${lbi+1} of ${n}</span>`:''}</div><div class="q-row"><button type="button" class="q-btn red" data-lbsave>Download</button><button type="button" class="q-btn" data-lbx>Close</button></div></div><div class="q-lbp">${n>1?`<button type="button" class="q-lbn" data-lbgo="-1" aria-label="Previous picture"><span aria-hidden="true">‹</span></button>`:''}<div class="q-lbi">${x.thumb?`<img src="${esc(x.thumb)}" alt="${esc(x.label||x.name)}">`:'<p role="status">Loading picture…</p>'}</div>${n>1?`<button type="button" class="q-lbn" data-lbgo="1" aria-label="Next picture"><span aria-hidden="true">›</span></button>`:''}</div>`;
 const w=lb.querySelector('.q-lbi'),show1=t=>{if(lbs[lbi]===x&&w.isConnected&&!x.thumb)w.innerHTML=`<p>${esc(t)}</p>`};
 if(extOf(x.name)==='heic')return show1('This type of picture cannot be shown here. Download it to see it.');
 fetchFile(x).then(b=>{const i=new Image();i.alt=x.label||x.name;i.onload=()=>{if(lbs[lbi]===x&&w.isConnected)w.replaceChildren(i)};i.onerror=()=>show1('This picture cannot be shown here. Download it to see it.');i.src=urlOf(b)}).catch(e=>show1(fileWhy(e)))}
const lbGo=n=>{lbi=(lbi+n+lbs.length)%lbs.length;lbDraw();lb.querySelector(`[data-lbgo="${n}"]`)?.focus()};
lb.addEventListener('keydown',e=>{if(lbs.length>1&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();lbGo(e.key==='ArrowLeft'?-1:1)}});
lb.addEventListener('close',()=>{lb.innerHTML='';lbs=[]});
const ofFile=f=>({name:f.name,drive:mcp&&f.drive||'',src:f.asset?'/_blob/'+encodeURIComponent(f.asset):!mcp&&f.thumb?picSrc(f):'',thumb:picSrc(f)});
lb.addEventListener('click',e=>{if(e.target===lb)lb.close()});
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-pic],[data-lbx],[data-lbgo],[data-lbsave]');if(!b)return;const d=b.dataset;e.preventDefault();e.stopPropagation();
 if('pic'in d){const g=b.closest('.q-pics'),ids=g?[...g.querySelectorAll('[data-pic]')].map(x=>x.dataset.pic):[d.pic],fs=ids.map(i=>files.find(f=>f.id===i)).filter(Boolean);openPics(fs.map(ofFile),Math.max(0,fs.findIndex(f=>f.id===d.pic)))}
 else if('lbx'in d)lb.close();else if('lbgo'in d)lbGo(+d.lbgo);else if('lbsave'in d)saveFile(lbs[lbi],b)},true);
const lapSay=(t,bad)=>{lap.text=t;lap.bad=!!bad;const e=$('q-lap');if(e){e.textContent=t;e.classList.toggle('bad',lap.bad)}};
const gd=async(tool,input)=>(await mcp.callTool(GD,tool,input)).payload||{};
const NEED={needs_reauth:'The connection to the database ended. Click “Connect to database” at the bottom right.',server_not_connected:'The database is not connected yet. Click “Connect to database” at the bottom right.',selection_required:'More than one Google Drive is connected. Choose which one this app should use.',approval_required:'Google Drive was not allowed. Press Save now and choose Allow.',consent_required:'Google Drive was not allowed. Press Save now and choose Allow.',not_in_manifest:'Google Drive is turned off for this app. Allow it in the app permissions.',blocked_by_policy:'This Google Drive action is not available for your account.',rate_limited:'Google Drive is busy. Wait a minute, then press Save now.',server_unavailable:'Google Drive did not answer. Check the folder before you try again, because the file may already be there.'};
const quote=t=>`'${String(t).replace(/\\/g,'\\\\').replace(/'/g,"\\'")}'`;
/* settings/tree: where each customer, project and serial number already has its folder in Drive. base is the Customer folder */
const NOTREE={base:'',c:{},p:{},s:{},k:{},t:{},odd:[]};let tree=structuredClone(NOTREE);
const keepTree=()=>db.doc('settings/tree').set(tree);
const remember=d=>{cfg={...cfg,...d,folders:{...(cfg.folders||{}),...(d.folders||{})}};return db.doc('settings/drive').set(cfg)};
const alive=async id=>{if(!id)return false;if(checked.has(id))return true;try{const f=await gd('get_file_metadata',{fileId:id,excludeContentSnippets:true});if(f.id&&!f.trashed){checked.add(id);return true}}catch(e){if(e?.code!=='tool_error')throw e}return false};
async function findOrMake(title,parent){
 const q=`title = ${quote(title)} and mimeType = '${FOLDER}'`+(parent?` and parentId = ${quote(parent)}`:" and owner = 'me'");
 const hit=((await gd('search_files',{query:q,excludeContentSnippets:true,pageSize:20})).files||[]).find(f=>f.title===title&&!f.trashed&&f.capabilities?.canAddChildren!==false);
 const f=hit||await gd('create_file',{title,contentMimeType:FOLDER,...(parent?{parentId:parent}:{})});if(!f.id)throw Error('Google Drive did not return the folder.');checked.add(f.id);return f.id}
async function rootId(){if(await alive(cfg.root))return cfg.root;const id=await findOrMake(ROOT);cfg.folders={};await remember({root:id});return id}
/* at: keys of the customer, project and serial number, so that a folder made by hand is used again */
async function folderId(parts,at={}){let id=await rootId(),path='';if(tree.base&&await alive(tree.base)){id=tree.base;path='Customer';const cs=Object.keys(tree.k),c=allCust().get(at.c),k=c?.country?plain(c.country).trim():cs.length===1?cs[0]:'';if(tree.k[k]&&await alive(tree.k[k])){id=tree.k[k];path+='/'+k}}
 for(const[i,p]of parts.entries()){path+=(path?'/':'')+p;const own=i===0?tree.c[at.c]:i===1?tree.p[at.p]:i===2?tree.s[at.s]:'';if(own&&await alive(own)){id=own;continue}const known=cfg.folders?.[path];if(await alive(known)){id=known;continue}id=await findOrMake(p,id);await remember({folders:{[path]:id}})}return id}
const b64=blob=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.slice(f.result.indexOf(',')+1));f.onerror=()=>no(Error('could not be read'));f.readAsDataURL(blob)});
/* Sends one file to Drive. A normal call may hold 1 MiB in all, so a larger file goes as an attachment, up to 16 MB */
const INLINE=750000,MAXF=16*1048576;let canAttach=null;
async function sendFile(title,parentId,type,blob){
 const input=x=>({title,parentId,contentMimeType:type,base64Content:x,disableConversionToGoogleType:true});if(blob.size>MAXF)throw Error('is larger than 16 MB');
 if(blob.size<=INLINE)return gd('create_file',input(await b64(blob)));
 const no=()=>{if(!cfg.noAttach)remember({noAttach:true}).catch(()=>{})},big=()=>Object.assign(Error(`This file cannot be sent because of its size (${(blob.size/1048576).toFixed(1)} MB). Add it to your folder in Google Drive yourself, and the app will link it`),{tooBig:true});
 if(cfg.noAttach)throw big();canAttach??=!!(await mcp.listTools().catch(()=>({})))?.fileArgs;if(!canAttach){canAttach=null;throw big()}
 try{return await gd('create_file',input({$file:{data:blob,name:title,type}}))}catch(e){if(['needs_reauth','server_not_connected','rate_limited','server_unavailable'].includes(e?.code))throw e;if(['blocked_by_policy','capability_disabled'].includes(e?.code))no();throw big()}}
/* A photo that is too large for one call is made smaller first */
async function shrink(blob){const b=await createImageBitmap(blob);let k=Math.min(1,2400/Math.max(b.width,b.height));for(let i=0;i<6;i++,k*=.8){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*k));c.height=Math.max(1,Math.round(b.height*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);const j=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85));if(j&&j.size<=INLINE)return j}throw Error('This picture is too large.')}
/* Saves a file to Drive. If it cannot go there because of its size, a photo is made smaller, and a PDF or text file stays in the app */
async function keepFile(row,f){
 try{return await toDrive(row,f)}catch(e){if(!e?.tooBig)throw e;
  if(/^image\/(?!svg)/.test(f.type)){const j=await shrink(f).catch(()=>null);if(j){row.name=row.name.replace(/\.[^.]*$/,'')+'.jpg';return toDrive(row,j)}}
  if(assets&&/^(application\/pdf|image\/|video\/|text\/)/.test(f.type)){const a=await assets.upload(f);return{asset:a.id,big:true}}
  throw e}}
/* One Drive job at a time, so two uploads never make the same folder twice */
const inLine=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p};
const partsOf=f=>{const o=downer(f);return[safe(o.c||'No customer'),f.project?'Project '+safe(o.p?.project||f.project):'General',...(f.project&&f.serial?['Serial '+safe(f.serial)]:[]),...(f.project?[menuName(menuFor(f)),...(f.issue?pathOf(f.issue).split('/'):menuFor(f)==='doc'?[safe(dname(f))]:[])]:[safe(dname(f))])]};
/* Finished service reports all go to this one folder: My Drive/Q-Servicedata/Service report. If it was deleted, they go to the customer's folder instead */
const REPORTS='1noxd_oSyR4OKq6Hs6Nvil4hV7F-RXR1c';
const toDrive=(row,blob)=>inLine(async()=>{const shared=async()=>{if(!(row.rep&&row.section==='report'&&await alive(REPORTS)))return null;const f=await sendFile(row.name,REPORTS,blob.type||'application/pdf',blob);if(!f.id)throw Error('Google Drive did not confirm the file.');mine.add(f.id);return f};
 if(!row.project){const f=await shared();if(f)return{drive:f.id,url:f.viewUrl||'',folder:'Q-Servicedata/Service report'}}
 const parts=partsOf(row),parentId=await folderId(parts,{c:ckey(downer(row).c||''),p:row.project||'',s:clean(row.serial)}),f=await sendFile(row.name,parentId,blob.type||'application/octet-stream',blob);if(!f.id)throw Error('Google Drive did not confirm the file.');mine.add(f.id);/* approved people can open the shared Service report folder, so a report also gets a copy there */const c=await shared().catch(()=>null);return{...(c?{copy:c.id,curl:c.viewUrl||''}:{}),drive:f.id,url:f.viewUrl||'',folder:[dirName().split('/').pop(),...parts].join('/')}});
function lapCard(){
 const a=(u,l)=>/^https:\/\//.test(u||'')?`<a class="q-btn" href="${esc(u)}" target="_blank" rel="noopener">${l}</a>`:'';
 const gone=lap.gone?.length?`<div class="q-msg bad" style="margin-top:14px">${lap.gone.length} equipment ${lap.gone.length===1?'was':'were'} removed from the master file: ${esc(lap.gone.slice(0,5).map(x=>x.serial).join(', '))}${lap.gone.length>5?' and more':''}. Delete from the app too?<div class="q-row" style="margin-top:10px"><button type="button" class="q-btn red" data-gonedel>Delete from the app</button><button type="button" class="q-btn" data-gonekeep>Keep and put back</button></div></div>`:'';
 return`<section class="q-card q-c-dr"><h3>Database</h3><p>${mcp?'The app and the master file are kept in sync, both ways. Changes in the Claude app come here by themselves. Documents are saved to and read from the folder below.':admin?'The database is not connected yet. Click “Connect to database” at the bottom right.':'The admin’s app syncs with the database. What you add here is included the next time the admin opens the app.'}</p>${mcp?`<p style="margin-top:10px"><b>${esc(dirName())}</b> <button type="button" class="q-link" data-chdir>Change folder</button></p>`:''}${gone}<div class="q-row" style="margin-top:16px">${mcp?'<button type="button" class="q-btn red" data-lapon>Sync now</button>'+a(cfg.root&&'https://drive.google.com/drive/folders/'+encodeURIComponent(cfg.root),'Open folder')+a(cfg.masterUrl,'Open master file')+(cfg.lists||[]).map((x,i,l)=>a(x.url,'Open document list'+(l.length>1?' '+(i+1):''))).join(''):'<button type="button" class="q-btn" data-xlsx>Download Excel copy</button>'}</div><p class="q-mute${lap.bad?' bad':''}" id="q-lap" role="status" style="margin-top:12px">${esc(lap.text)}</p></section>`}
const EH={project:'Project number',serial:'Serial number',alias:'Alias',model:'Model',bp:'BP',customer:'Customer',location:'Location',plant:'Plant',delivery:'Delivery date',labor:'Labor warranty until',warranty:'Part warranty until',weight:'Part weight (g)',cycle:'Cycle time (s)',resin:'Resin',pstart:'Proact start',pend:'Proact expiry',astart:'Advantage Plus start',aend:'Advantage Plus expiry'},EK=Object.keys(EH),MK=EK.filter(k=>k!=='project'&&k!=='customer');
const CH={name:'Customer',bp:'BP number',address:'Address',country:'Country',phone:'Phone',email:'Email',website:'Website',tax:'Tax code',aka:'Other names',notes:'Notes'},KH={name:'Name',role:'Position',phone:'Phone',email:'Email'},PH={name:'Plant',also:'Other names',bp:'BP number',address:'Address',contact:'Contact person',phone:'Phone',email:'Email',notes:'Notes'};
const T=v=>String(v??'').trim();
/* The app's data as plain rows, the same shape that is read back from the master file */
const appEq=()=>[...projects.values()].flatMap(p=>(p.machines.length?p.machines:[{}]).map(m=>({project:p.project,customer:p.customer,...Object.fromEntries(MK.map(k=>[k,T(m[k])]))})));
const appCust=()=>[...allCust().values()].map(c=>({...Object.fromEntries(CF.map(k=>[k,T(k==='bp'?bpOf(c):c[k])])),contacts:c.contacts.map(x=>Object.fromEntries(KF.map(k=>[k,T(x[k])]))),plants:plantRows(c.plants)}));
const coll=new Intl.Collator(undefined,{numeric:true}),appDocs=(ac=allCust())=>files.map(f=>{const o=downer(f,ac),r=[o.c,o.p?.project||'',f.serial||'',dname(f),f.name,f.at,f.folder||'',f.url||''];return[r.join('|'),r]}).sort((a,b)=>coll.compare(a[0],b[0])).map(x=>x[1]);
/* The document list has its own file: thousands of rows would make the master file too large to send and slow to read */
let dsFor=null,dsKey='',dsVal='';const docsSig=()=>{const k=signature();if(dsFor!==files||dsKey!==k){dsVal=hash(appDocs());dsFor=files;dsKey=k}return dsVal};
const DH=['Customer','Project number','Serial number','Type','File name','Added','Folder in Google Drive','Link'],DW=[28,15,15,24,36,12,50,50],XO={type:'array',bookType:'xlsx',compression:true,bookSST:true};
function docBook(rows){const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([DH,...rows]);ws['!cols']=DW.map(wch=>({wch}));ws['!autofilter']={ref:`A1:H${rows.length+1}`};XLSX.utils.book_append_sheet(wb,ws,'Documents');return new Blob([new Uint8Array(XLSX.write(wb,XO))])}
async function writeList(){
 if(!mcp||busy||lap.nolist||!fready||!ready||!cready||!cfgReady||!cfg.root||!files.length||cfg.docs===docsSig())return;
 try{await db.doc('settings/lock').acquire({holder:TAB,ttlMs:60000});
  await inLine(async()=>{const sig=docsSig(),rows=appDocs(),root=await rootId(),old=cfg.lists||[],made=[];const one=async(t,b)=>{const f=await sendFile(t,root,XL,b);if(!f.id)throw Error('Google Drive did not confirm the document list.');made.push({id:f.id,url:f.viewUrl||''})};
   const whole=docBook(rows);
   let listErr='';try{if(cfg.listErr&&whole.size>INLINE)throw Error(cfg.listErr);await Promise.race([one('Q-Servicedata Documents.xlsx',whole),new Promise((_,no)=>setTimeout(()=>no(Error('no answer in 60 seconds')),6e4))])}catch(e){if(NEED[e?.code])throw e;made.length=0;listErr=`${e?.code||''} ${e?.message||''}`.trim().slice(0,300);
    /* Attachments are not possible here: write it in parts that fit */
    const parts=[];const cut=x=>{const b=docBook(x);if(b.size<=INLINE)parts.push(b);else{const h=x.length>>1;cut(x.slice(0,h));cut(x.slice(h))}};const h=Math.ceil(rows.length/Math.ceil(whole.size/(INLINE*.85)));for(let i=0;i<rows.length;i+=h)cut(rows.slice(i,i+h));
    for(const[i,b]of parts.entries())await one(`Q-Servicedata Documents ${i+1} of ${parts.length}.xlsx`,b)}
   await remember({docs:sig,lists:[...made],listErr});for(const o of old)await gd('trash_file',{fileId:o.id}).catch(()=>{})});
  refresh()}
 catch(e){if(NEED[e?.code])throw e;lap.nolist=true;remember({listFail:`${e?.code||''} ${e?.message||''}`.trim().slice(0,300)}).catch(()=>{});lapSay(`${lap.text} The document list was not saved. ${e?.message||''}`,true)}}
const hash=x=>{const t=JSON.stringify(x);let a=5381,b=52711;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=a*33^c;b=b*31^c}return(a>>>0).toString(36)+(b>>>0).toString(36)+t.length};
const sorted=(rows,k)=>[...rows].sort((a,b)=>T(k(a)).localeCompare(T(k(b))));
const normEq=rows=>hash(sorted(rows,x=>clean(x.serial)+'|'+clean(x.project)).map(x=>EK.map(k=>T(x[k])))),normCust=rows=>hash(sorted(rows,x=>ckey(x.name)).map(x=>[...CF.map(k=>T(x[k])),x.contacts.map(c=>KF.map(k=>T(c[k]))),plantRows(x.plants).map(c=>PF.map(k=>c[k]))]));
const appTi=()=>[...[...projects.values()].filter(p=>p.title).map(p=>[p.project,p.title]),...Object.entries(boxNames)].sort((a,b)=>coll.compare(a[0],b[0]));
const signature=()=>hash([normEq(appEq()),normCust(appCust()),...(appTi().length?[appTi()]:[]),appEq().map(x=>status(x.warranty))]);
function workbook(docs){
 const wb=XLSX.utils.book_new(),add=(n,rows,w)=>{const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=w.map(wch=>({wch}));XLSX.utils.book_append_sheet(wb,ws,n)},eq=appEq(),cu=appCust();
 add('Equipment',[[...EK.map(k=>EH[k]),'Warranty status'],...eq.map(x=>[...EK.map(k=>x[k]),x.serial?ST[status(x.warranty)][0]:''])],[15,15,16,16,12,28,18,18,14,19,19,15,14,12,14,14,21,22,24]);
 add('Customers',[[...CF.map(k=>CH[k]),'Projects'],...cu.map(c=>[...CF.map(k=>c[k]),(allCust().get(ckey(c.name))?.projects||[]).map(p=>p.project).join(', ')])],[28,16,40,18,18,28,28,16,34,30,40]);
 add('Contacts',[['Customer',...KF.map(k=>KH[k])],...cu.flatMap(c=>c.contacts.map(x=>[c.name,...KF.map(k=>x[k])]))],[28,24,20,18,28]);
 add('Plants',[['Customer',...PF.map(k=>PH[k])],...cu.flatMap(c=>c.plants.map(x=>[c.name,...PF.map(k=>x[k])]))],[28,20,24,16,60,24,18,28,40]);
 if(appTi().length)add('Project names',[['Project number or folder','Box name'],...appTi()],[18,50]);
 if(docs)add('Documents',[DH,...appDocs()],DW);
 const base=JSON.stringify({eq,cu,ti:appTi()}),parts=[];for(let i=0;i<base.length;i+=30000)parts.push([base.slice(i,i+30000)]);
 add('_sync',parts,[10]);wb.Workbook={Sheets:wb.SheetNames.map(n=>({name:n,Hidden:n==='_sync'?2:0}))};
 return new Uint8Array(XLSX.write(wb,XO))}
/* Reads a master file that was edited by hand */
function readMaster(data){
 const wb=XLSX.read(data,{type:'base64'}),tab=n=>{const ws=wb.Sheets[n];if(!ws)return null;const a=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:'',blankrows:false});return{head:(a[0]||[]).map(h=>T(h).toLowerCase()),rows:a.slice(1)}};
 const pickRows=(t,H)=>{const at=Object.fromEntries(Object.entries(H).map(([k,l])=>[k,t.head.indexOf(l.toLowerCase())]));return{at,rows:t.rows.map(r=>Object.fromEntries(Object.keys(H).filter(k=>at[k]>=0).map(k=>[k,r[at[k]]])))}};
 const e=tab('Equipment');if(!e)throw Error('The Equipment sheet is missing from the master file.');const q=pickRows(e,EH);if(q.at.serial<0||q.at.project<0)throw Error('The master file needs the columns Project number and Serial number.');
 let bad=0;const eq=q.rows.map(x=>{for(const k in x)if(DATES.includes(k)){const d=toDate(x[k]);if(d===null){bad++;delete x[k]}else x[k]=d}else x[k]=T(x[k]);return x}).filter(x=>EK.some(k=>x[k]));
 let cu=null;const c=tab('Customers'),k=tab('Contacts');if(c&&c.head.includes('customer')){cu=pickRows(c,CH).rows.map(x=>Object.fromEntries(Object.entries(x).map(([a,b])=>[a,T(b)]))).filter(x=>x.name);for(const x of cu)x.contacts=x.plants=null;
  const pt=tab('Plants');if(pt&&pt.head.includes('customer')&&pt.head.includes('plant')){const by=new Map(cu.map(x=>[ckey(x.name),x]));for(const x of cu)x.plants=[];for(const x of pickRows(pt,{cust:'Customer',...PH}).rows){const o=by.get(ckey(x.cust));if(o)o.plants.push(...plantRows([x]))}}
  if(k&&k.head.includes('customer')){for(const x of cu)x.contacts=[];const by=new Map(cu.map(x=>[ckey(x.name),x]));for(const x of pickRows(k,{cust:'Customer',...KH}).rows){const o=by.get(ckey(x.cust)),n=Object.fromEntries(KF.map(f=>[f,T(x[f])]));if(o&&KF.some(f=>n[f]))o.contacts.push(n)}}}
 let base=null;try{const b=XLSX.utils.sheet_to_json(wb.Sheets._sync,{header:1,raw:true});base=JSON.parse(b.map(r=>r[0]).join(''))}catch{}
 const t=tab('Project names'),ti=t?t.rows.map(x=>[T(x[0]),T(x[1]).slice(0,80)]).filter(x=>x[0]&&x[1]):[];
 return{eq,cu,base,bad,ti}}
async function download(){
 if(!ready||!projects.size&&!customers.size)return lapSay('There is no data to download yet.');
 const d=await Promise.resolve(self.claude?.use?.('downloads')).catch(()=>null);if(!d)return lapSay('Downloads are not available here.',true);
 try{await d.save({filename:`Q-Servicedata ${ahead(0)}.xlsx`,data:workbook(true)});lapSay('Excel copy saved.')}catch(e){if(e?.code!=='declined')lapSay('Could not save the copy. '+(e?.message||''),true)}}
const safe=s=>String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/^[.\s]+|[.\s]+$/g,'').slice(0,90)||'Unnamed';

const mergeLocal=(k,g)=>{const o=projects.get(k),m={...(o?.raw||{})};for(const x in g.machines)m[x]={...(m[x]||{}),...g.machines[x]};projects.set(k,shape(k,{project:o?.project||g.project,customer:g.customer??o?.customer??'',machines:m}))};
/* Brings hand edits from the master file into the app. A cell counts as edited when it differs from the hidden copy.
   Rows that were removed are never deleted here: the admin is asked. */
async function pull(m){
 const base=m.base&&new Map(m.base.eq.filter(x=>x.serial).map(x=>[clean(x.serial),x])),own=new Map([...projects.values()].flatMap(p=>p.machines.map(x=>[clean(x.serial),[p,x]]))),up=new Map(),seen=new Set(),res={n:0,skip:m.bad,gone:[]};
 const slot=(k,project)=>{if(!up.has(k))up.set(k,{project,machines:{}});return up.get(k)};
 for(const v of m.eq){const sk=clean(v.serial);if(!sk){if(!projects.has(clean(v.project)))res.skip++;continue}if(seen.has(sk)){res.skip++;continue}seen.add(sk);
  const b=base?.get(sk),a=own.get(sk),pk=clean(v.project);
  if(!a){if(b)continue;if(!pk){res.skip++;continue}const g=slot(pk,v.project);if(v.customer&&!projects.get(pk)?.customer)g.customer=v.customer;g.machines[sk]={...Object.fromEntries(MK.map(k=>[k,v[k]||''])),serial:v.serial,removed:false};res.n++;continue}
  const[p,x]=a,ch={};for(const k of MK){if(k==='serial'||v[k]===undefined)continue;if(b?v[k]!==T(b[k])&&v[k]!==T(x[k]):v[k]&&v[k]!==T(x[k]))ch[k]=v[k]}
  const moved=pk&&pk!==p.key&&(!b||clean(b.project)!==pk);
  if(moved){slot(pk,v.project).machines[sk]={...Object.fromEntries(MK.map(k=>[k,T(x[k])])),...ch,serial:x.serial,removed:false};slot(p.key,p.project).machines[sk]={removed:true};if(!projects.has(pk))slot(pk,v.project).customer=v.customer||p.customer;res.n++}
  else if(Object.keys(ch).length){slot(p.key,p.project).machines[sk]=ch;res.n++}
  if(!moved&&v.customer&&v.customer!==T(b?b.customer:'')&&v.customer!==p.customer){slot(p.key,p.project).customer=v.customer;res.n++}}
 if(base)for(const[sk,b]of base)if(!seen.has(sk)&&own.has(sk))res.gone.push({key:sk,serial:b.serial});
 for(const[k,g]of up){const ref=db.doc('projects/'+k);if(projects.has(k))await put(()=>ref.update({machines:g.machines,...(g.customer!=null?{customer:g.customer}:{})}));else await put(()=>ref.set({project:g.project,customer:g.customer||'',machines:g.machines,created:ahead(0)}));mergeLocal(k,g)}
 {const bt=new Map((m.base?.ti||[]).flatMap(x=>[[x[0],x[1]],[clean(x[0]),x[1]]]));for(const[n,v]of m.ti||[]){if(n.includes('/')){if(boxNames[n]!==v&&bt.get(n)!==v){await setBox(n,v);res.n++}continue}const k=clean(n),p=projects.get(k);if(!p||p.title===v||bt.get(k)===v)continue;await put(()=>db.doc('projects/'+k).update({title:v}));projects.set(k,{...p,title:v});res.n++}}
 if(m.cu){const bc=new Map((m.base?.cu||[]).map(x=>[ckey(x.name),x]));for(const v of m.cu){const k=ckey(v.name),b=bc.get(k),a=allCust().get(k);if(!k||b&&!a)continue;const d=cshape(k,a||{name:v.name});let ch=false;
   for(const f of CF)if(f!=='name'&&v[f]!==undefined&&(b?v[f]!==T(b[f]):v[f])&&v[f]!==T(d[f])){d[f]=v[f];ch=true}
   if(v.contacts&&JSON.stringify(v.contacts)!==JSON.stringify(b?.contacts||[])&&JSON.stringify(v.contacts)!==JSON.stringify(d.contacts)){d.contacts=v.contacts;ch=true}
   if(v.plants&&JSON.stringify(v.plants)!==JSON.stringify(plantRows(b?.plants))&&JSON.stringify(v.plants)!==JSON.stringify(d.plants)){d.plants=v.plants;ch=true}
   if(ch||!a){const doc={...Object.fromEntries(CF.map(f=>[f,d[f]])),contacts:d.contacts,plants:d.plants};await put(()=>db.doc('customers/'+k).set(doc));customers.set(k,cshape(k,doc));res.n++}}}
 return res}
function blobOf(r,any){for(const b of r.content||[]){const x=b?.resource?.blob||b?.blob;if(x)return x}for(const p of[r.structuredContent,r.payload]){if(!p)continue;for(const x of[p.blob,p.content,p.base64Content,p.data,p])if(typeof x==='string'&&(any?/^[A-Za-z0-9+/]{200,}={0,2}$/:/^UEsDB/).test(x))return x}throw Error('The master file could not be read, so it was left as it is.')}
const TAB=Math.random().toString(36).slice(2),WAIT=5*60000,clock=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
/* ---------- data from the Claude app ----------
   The Claude app keeps its own master file in the same Google Drive folder. This website reads it by itself, at most every 5 minutes.
   The first time: what the Claude app has is taken over, empty cells there change nothing. Later: only what was changed there since the last time.
   Nothing is deleted here. settings/claude {id,stamp,eq,cu} is the state that was read last. Before the first time a backup is saved in the folder. */
let clAt=0;
/* One time, for the admin: a customer without any equipment whose name is the company name of another customer's plant (the plant address starts with it) is merged into that customer */
let joinT=0;async function joinPlants(){
 if(!admin||!db||!ready||!cready||!fready||!cfgReady||busy||scanning||syncing||form||cform||V.mg)return;clearInterval(joinT);
 try{const ref=db.doc('settings/joined');if((await ref.get()).exists)return;const all=[...allCust().values()],todo=[];
  for(const c of all){const k=rawKey(c.name);if(k.length<10||c.projects.some(p=>p.machines.length))continue;const to=all.filter(x=>x!==c&&x.projects.some(p=>p.machines.length)&&(x.plants||[]).some(y=>y.address&&rawKey(y.address).startsWith(k)));if(to.length===1)todo.push([c,to[0]])}
  for(const[c,t]of todo)await mergeCust(c.key,t.key);await ref.set({n:todo.length,at:new Date().toISOString()});
  if(todo.length){if(V.view==='customer'&&todo.some(x=>x[0].key===V.key))go('customer',{key:todo.find(x=>x[0].key===V.key)[1].key});else refresh();toast(`${todo.map(x=>x[0].name).join(', ')}: now part of ${todo[0][1].name}.`)}}
 catch(e){joinT=setInterval(joinPlants,20000)}}
joinT=setInterval(joinPlants,3000);
async function fromClaude(force){
 if(!admin||!cfg.root||scanning||busy||!force&&Date.now()-clAt<3e5)return 0;clAt=Date.now();
 const f=((await gd('search_files',{query:`title = 'Q-Servicedata Master.xlsx' and parentId = ${quote(cfg.root)}`,pageSize:50})).files||[]).filter(x=>!x.mine&&x.id!==cfg.master&&!x.trashed).sort((a,b)=>String(b.modifiedTime).localeCompare(String(a.modifiedTime)))[0];if(!f)return 0;
 const ref=db.doc('settings/claude'),was=await ref.get(),old=was.exists?was.data():null;if(old&&(old.id===f.id&&old.stamp===f.modifiedTime||old.stamp>f.modifiedTime))return 0;
 const m=readMaster(blobOf(await mcp.callTool(GD,'download_file_content',{fileId:f.id})));if(!m.eq.length)return 0;
 toast('Updating from the Claude app. Please keep this page open.');
 const row=x=>EK.map(k=>T(x[k])),now={id:f.id,stamp:f.modifiedTime,eq:JSON.stringify(m.eq.map(row)),cu:JSON.stringify(m.cu||[]),ti:JSON.stringify(m.ti||[])};
 m.base=old?{eq:JSON.parse(old.eq).map(r=>Object.fromEntries(EK.map((k,i)=>[k,r[i]]))),cu:JSON.parse(old.cu),ti:JSON.parse(old.ti||'[]')}:null;
 if(!old){const docs={};for(const c of['projects','customers'])for(const x of(await db.collection(c).get()).docs)docs[c+'/'+x.id]=x.data();
  const b=await sendFile(`Q-Servicedata Master website backup ${ahead(0)}.json`,await rootId(),'application/json',new Blob([JSON.stringify({app:'q-servicedata',version:1,docs,files:{}})],{type:'application/json'}));if(!b.id)throw Error('The safety backup could not be saved.')}
 /* New customers first, so that the old names here can be merged into them */
 let n=0;for(const v of m.cu||[]){const k=ckey(v.name);if(!k||customers.has(k)||m.base?.cu.some(x=>ckey(x.name)===k))continue;const doc={...Object.fromEntries(CF.map(x=>[x,v[x]||''])),contacts:v.contacts||[],plants:v.plants||[]};await put(()=>db.doc('customers/'+k).set(doc));customers.set(k,cshape(k,doc));n++}
 setAka();
 /* One company with another name here: every project that both sides have points to the same customer there */
 const keep=new Set((m.cu||[]).map(x=>ckey(x.name))),to=new Map();for(const v of m.eq){const p=projects.get(clean(v.project));if(!p||!p.customer||!v.customer)continue;const a=ckey(p.customer),b=ckey(v.customer);if(a===b||keep.has(a)||!keep.has(b))continue;if(!to.has(a))to.set(a,new Map());to.get(a).set(b,(to.get(a).get(b)||0)+1)}
 /* The same name without words such as Co. Ltd, or nearly all projects agree. A single project that differs gets its own customer below */
 for(const[a,t]of to){const l=[...t].sort((x,y)=>y[1]-x[1]),all=l.reduce((q,x)=>q+x[1],0),c=allCust().get(a),b=l.find(x=>core(c?.name||a)===core(allCust().get(x[0])?.name||x[0]))||(l[0][1]/all>=.8?l[0]:null);if(b){await mergeCust(a,b[0],()=>{});n++}}
 const res=await pull(m);await ref.set(now);n+=res.n;
 toast(n?`Updated from the Claude app: ${plural(n,'change')}.`:'The data is the same as in the Claude app.');refresh();return n}
async function syncDrive(force,quiet){
 if(!mcp||busy)return;if(!ready||!cready||!fready||!cfgReady)return quiet?0:lapSay('The saved data is still loading. Please try again in a moment.');
 const lock=await db.doc('settings/lock').acquire({holder:TAB,ttlMs:60000});if(!lock.acquired){if(!quiet)lapSay('Another window is syncing. This one will try again shortly.');clearTimeout(saver);saver=setTimeout(()=>sync(false,true),65000);return}
 if(!quiet)lapSay('Syncing with Google Drive…');let moved=0,bad=0;const got=await db.doc('settings/drive').get();if(got.exists)cfg=structuredClone(got.data());
 try{await fromClaude(force)}catch(e){if(NEED[e?.code])throw e;toast('The data from the Claude app could not be read completely. '+(e?.message||''));clAt=Date.now()}
 for(const f of files.filter(f=>f.asset&&!f.drive&&!f.big))try{const r=await fetch(await self.QStore.load(f.asset));if(!r.ok)throw Error('not found');const bl=await r.blob(),row={...f},d=await keepFile(row,new Blob([bl],{type:bl.type}));if(d.asset){await assets?.delete(d.asset).catch(()=>{});await put(()=>db.doc('files/'+f.id).update({big:true}));files=files.map(x=>x.id===f.id?{...x,big:true}:x);continue}if(row.name!==f.name)d.name=row.name;if(!f.thumb&&wantsPreview(f.name,bl.type,f.section))d.thumb=await preview(bl);await put(()=>db.doc('files/'+f.id).update({...d,asset:''}));files=files.map(x=>x.id===f.id?{...x,...d,asset:''}:x);await assets?.delete(f.asset).catch(()=>{});moved++}catch(e){if(NEED[e?.code])throw e;bad++}
 await inLine(async()=>{
  /* 1. Read hand edits first, so writing never loses them */
  let meta=null,res=null;if(cfg.master)try{meta=await gd('get_file_metadata',{fileId:cfg.master,excludeContentSnippets:true});if(!meta.id||meta.trashed)meta=null}catch(e){if(e?.code!=='tool_error')throw e}
  const edited=meta&&meta.modifiedTime!==cfg.stamp;
  if(edited&&(force||lap.keep||lap.seen!==meta.modifiedTime)){
   const m=readMaster(blobOf(await mcp.callTool(GD,'download_file_content',{fileId:cfg.master})));res=await pull(m);
   if(res.gone.length&&!lap.keep){lap.gone=res.gone;lap.seen=meta.modifiedTime;lapSay(`${res.n?`${plural(res.n,'change')} read from the master file. `:''}Waiting for your decision about the removed equipment.`,true);refresh();return}
   lap.gone=null;
   if(!lap.keep&&normEq(m.eq)===normEq(appEq())&&(!m.cu||normCust(m.cu.map(x=>({...x,contacts:x.contacts||[],plants:x.plants||[]})))===normCust(appCust()))){await remember({stamp:meta.modifiedTime,sig:signature()});return done(res,moved,bad)}}
  else if(edited&&lap.gone)return;
  if(meta&&!edited&&cfg.sig===signature())return done(res,moved,bad,quiet);
  /* 2. Someone is probably still editing the file: do not replace it yet */
  const since=edited?Date.now()-Date.parse(meta.modifiedTime):WAIT;if(!force&&!lap.keep&&since<WAIT){lap.seen='';clearTimeout(saver);saver=setTimeout(()=>sync(false,true),WAIT-since+5000);lapSay(`The master file was edited at ${clock(meta.modifiedTime)}. ${res?.n?`${plural(res.n,'change')} read into the app. `:''}The app updates it 5 minutes after the last edit. Press Sync now to do it right away.`);refresh();return}
  if(!meta&&!projects.size&&!customers.size&&!files.length)return lapSay('The Google Drive folder is ready. The master file is created when you add or import data.');
  /* 3. Write a new copy, then move the old one to the Drive trash */
  const root=await rootId(),sig=signature(),old=cfg.master,f=await sendFile('Q-Servicedata Master.xlsx',root,XL,new Blob([workbook()]));
  if(!f.id)throw Error('Google Drive did not confirm the master file.');lap.keep=false;await remember({master:f.id,masterUrl:f.viewUrl||'',stamp:f.modifiedTime||'',sig});
  if(old&&old!==f.id)await gd('trash_file',{fileId:old}).catch(()=>{});done(res,moved,bad)});
 refresh()}
function done(res,moved,bad,quiet){if(quiet&&lap.text&&!lap.bad&&!moved&&!bad)return;lapSay(`In sync, ${clock(Date.now())}.${res?.n?` ${plural(res.n,'change')} read from the master file.`:''}${res?.skip?` ${plural(res.skip,'cell or row').replace('rows','rows')} in the master file could not be used (check dates, repeated or missing numbers).`:''}${moved?` ${plural(moved,'document')} moved to Google Drive.`:''}${bad?` ${plural(bad,'document')} could not be moved.`:''}`,bad||res?.skip)}
/* ---------- a folder and a data file for each new project ----------
   settings/pfiles {<project key>:{id,sig}}. The file is rewritten when that project changes. */
let pf={},pfReady=false;const wanted=new Map();
const projSig=p=>hash([p.project,p.customer,[...p.machines].map(m=>MK.map(k=>T(m[k]))).sort()]);
function projBook(p){const wb=XLSX.utils.book_new(),K=EK,ws=XLSX.utils.aoa_to_sheet([[...K.map(k=>EH[k]),'Warranty status'],...(p.machines.length?p.machines:[{}]).map(m=>[...K.map(k=>k==='project'?p.project:k==='customer'?p.customer:T(m[k])),m.serial?ST[status(m.warranty)][0]:''])]);ws['!cols']=[15,15,16,16,12,28,18,18,14,19,19,15,14,12,14,14,21,22,24].map(wch=>({wch}));XLSX.utils.book_append_sheet(wb,ws,'Equipment');return new Blob([new Uint8Array(XLSX.write(wb,{type:'array',bookType:'xlsx'}))])}
const custDir=p=>safe(allCust().get(ckey(p.customer))?.name||p.customer||'No customer');
/* serials: also make a folder for each of these serial numbers */
const makeFor=(key,serials=[])=>{if(!admin||!key)return;const o=wanted.get(key)||new Set();serials.forEach(x=>o.add(x));wanted.set(key,o)};
async function projFiles(){
 if(!mcp||!pfReady)return;for(const k in pf){const p=projects.get(k);if(p&&pf[k].sig!==projSig(p)&&!wanted.has(k))wanted.set(k,new Set())}
 const all=wanted.size;let n=0;
 for(const[k,serials]of[...wanted]){const p=projects.get(k);if(!p){wanted.delete(k);continue}
  if(all>1)lapSay(`Creating project folders in Google Drive: ${n+1} of ${all}`);await db.doc('settings/lock').acquire({holder:TAB,ttlMs:60000});
  await inLine(async()=>{const base=[custDir(p),'Project '+safe(p.project)],at={c:ckey(p.customer),p:k},parentId=await folderId(base,at);for(const x of serials){await folderId([...base,'Serial '+safe(x)],{...at,s:clean(x)});if(serials.size<=6)for(const[,l]of MENUS)await folderId([...base,'Serial '+safe(x),l],{...at,s:clean(x)})}
   const sig=projSig(p),old=pf[k];if(old?.sig===sig&&await alive(old.id))return;
   const f=await gd('create_file',{title:`Project ${safe(p.project)} data.xlsx`,parentId,contentMimeType:XL,base64Content:await b64(projBook(p)),disableConversionToGoogleType:true});if(!f.id)throw Error('Google Drive did not confirm the project file.');
   pf={...pf,[k]:{id:f.id,sig}};await db.doc('settings/pfiles').set(pf);if(old?.id)await gd('trash_file',{fileId:old.id}).catch(()=>{})});
  wanted.delete(k);n++}
 if(n)lapSay(`${lap.text.startsWith('Creating')||!lap.text?'In sync, '+clock(Date.now())+'.':lap.text} ${plural(n,'project folder')} updated in Google Drive.`)}

/* ---------- files added in Drive ---------- */
/* Files this window has just uploaded: a scan that runs at the same time must not link them again */
const nodes=new Map(),noPrev=new Set(),mine=new Set();let flushF=()=>{},pauseF=()=>{},scanning=false,drawn=0;
const dirSay=(t,bad)=>{progress();lap.dir=t;lap.dbad=!!bad;const e=$('q-dirmsg');if(e){e.textContent=t;e.classList.toggle('bad',!!bad)}};
/* The admin clicks through the folders in Google Drive, or pastes a path or link */
let stopScan=false;const fbox=document.createElement('dialog');fbox.id='q-fold';fbox.setAttribute('aria-labelledby','q-fold-t');document.body.append(fbox);
let trail=[],turn=0,moving2=false;
const answer=(p,s=30)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Error('Google Drive did not answer. Please try again.')),s*1000))]);
const fsay=(t,bad)=>{const e=$('q-fmsg');if(e){e.textContent=t;e.classList.toggle('bad',!!bad)}},fwhy=e=>(NEED[e?.code]||(e?.code==='tool_error'?'That folder could not be opened. Check the path or link.':e?.message||'That folder could not be opened.')).replace('Press Save now and','Try again and');
function pickDir(){
 fbox.innerHTML=`<div class="q-dh"><h2 id="q-fold-t">Change folder</h2><button type="button" class="q-btn" data-fx>Close</button></div><p>Current folder: <b>${esc(dirName())}</b></p><nav id="q-ftrail" aria-label="Folder path"></nav><ul id="q-flist"></ul><p id="q-fmsg" role="status"></p><div class="q-row"><button type="button" class="q-btn red" id="q-fuse" disabled>Use this folder</button></div><form id="q-fform"><label for="q-dir">Or paste a folder path or link</label><div><input id="q-dir" placeholder="My Drive/Husky" autocomplete="off" spellcheck="false"><button class="q-btn">Use</button></div></form>`;
 if(!fbox.open)fbox.showModal();if(!admin||!mcp||!cfgReady)return fsay(admin?'Google Drive is not ready yet. Wait a few seconds, close this window and try again.':'Only the admin can change the folder.',true);openDir([{id:'root',name:'My Drive'}])}
async function openDir(t){trail=t;const my=++turn,cur=t.at(-1);
 $('q-ftrail').innerHTML=t.map((f,i)=>i<t.length-1?`<button type="button" class="q-link" data-fup="${i}">${esc(f.name)}</button>`:`<b>${esc(f.name)}</b>`).join('<span aria-hidden="true">/</span>');
 const u=$('q-fuse');u.disabled=t.length<2;u.textContent=t.length<2?'Open a folder first':`Use ${cur.name}`;$('q-flist').innerHTML='<li class="q-skel"><i></i><i></i><i></i></li>';fsay('Loading folders…');
 try{const got=[];let page='';for(let i=0;i<5;i++){const r=await answer(gd('search_files',{query:`mimeType = '${FOLDER}' and parentId = '${cur.id}'`,excludeContentSnippets:true,pageSize:100,orderBy:'modifiedTime desc',...(page?{pageToken:page}:{})}));if(my!==turn)return;got.push(...(r.files||[]));page=r.nextPageToken;if(!page||!(r.files||[]).length)break}
  const fs=[...new Map(got.filter(f=>!f.trashed).map(f=>[f.id,f])).values()].sort((a,b)=>coll.compare(a.title,b.title));
  $('q-flist').innerHTML=fs.map(f=>`<li><button type="button" data-fin="${esc(f.id)}">${esc(f.title)}</button></li>`).join('');fsay(fs.length?'Click a folder to open it.':t.length>1?'There are no folders inside this one. You can use it.':'No folders were found in My Drive.')}
 catch(e){if(my===turn){$('q-flist').innerHTML='';fsay(fwhy(e),true)}}}
fbox.addEventListener('click',e=>{if(e.target===fbox)return fbox.close();const b=e.target.closest('button');if(!b||moving2)return;const d=b.dataset;if('fx'in d)fbox.close();else if('fup'in d)openDir(trail.slice(0,+d.fup+1));else if('fin'in d)openDir([...trail,{id:d.fin,name:b.textContent}]);else if(b.id==='q-fuse')useDir(trail.at(-1).id,trail.map(f=>f.name).join('/'))});
fbox.addEventListener('submit',e=>{e.preventDefault();if(!moving2)setDir($('q-dir').value.trim())});
async function setDir(t){
 if(!mcp||!cfgReady)return fsay('Google Drive is still loading. Please try again in a moment.',true);if(!t)return fsay('Enter a folder path or a Google Drive folder link.',true);
 fsay('Looking for the folder…');
 try{let id=(/folders\/([\w-]{10,})/.exec(t)||/[?&]id=([\w-]{10,})/.exec(t)||/^([\w-]{25,})$/.exec(t)||[])[1],name='';
  if(id){const f=await answer(gd('get_file_metadata',{fileId:id,excludeContentSnippets:true}));if(f.mimeType!==FOLDER||f.trashed)throw Error('That link is not a folder.');name=f.title}
  else{const parts=t.normalize('NFC').replace(/^.*?(My Drive|Drive của tôi)(\/|$)/i,'').split('/').map(x=>x.trim()).filter(Boolean);if(!parts.length)throw Error('Choose a folder inside My Drive, not My Drive itself.');let parent='root',done=[];
   for(const p of parts){const f=((await answer(gd('search_files',{query:`title = ${quote(p)} and mimeType = '${FOLDER}' and parentId = '${parent}'`,excludeContentSnippets:true,pageSize:20}))).files||[]).find(f=>!f.trashed);if(!f)throw Error(`The folder ${p} was not found in ${['My Drive',...done].join('/')}. Check the spelling, or paste the folder link.`);parent=id=f.id;done.push(f.title)}
   name=['My Drive',...done].join('/')}
  await useDir(id,name)}
 catch(e){fsay(fwhy(e),true)}}
async function useDir(id,name){if(moving2)return;moving2=true;const u=$('q-fuse');u.disabled=true;
 try{fsay(scanning?'Stopping the scan that is running…':'Changing the folder…');
  const f=await answer(gd('get_file_metadata',{fileId:id,excludeContentSnippets:true}));if(f.capabilities?.canAddChildren===false)throw Error('The app cannot add files to that folder.');
  stopScan=true;for(let i=0;scanning&&i<150;i++)await nap(200);stopScan=false;if(scanning)throw Error('The scan is still running. Please try again in one minute.');
  nodes.clear();lvl.clear();checked.clear();cfg.folders={};tree=structuredClone(NOTREE);await rush(()=>remember({root:id,rootName:name,sig:'',scanAt:'',scanKeys:'',hold:false}));await put(keepTree);lap.halt=lap.noscan=lap.nolist=false;dirSay(`Using ${name}.`);moving2=false;fbox.close();say(`Folder changed to ${name}. The app is reading its folders and files now.`);draw();sync(true)}
 catch(e){stopScan=false;moving2=false;u.disabled=trail.length<2;fsay(fwhy(e),true)}}
/* Finds a project number or serial number in a name. PJ and SN in front decide when one number is both */
function numberIn(name,own){const hits=[];for(const t of String(name).normalize('NFC').toUpperCase().match(/[A-Z0-9]+/g)||[]){const pj=/^PJ?\d/.test(t),sn=/^SN?\d/.test(t);for(const c of new Set([t,...(t.match(/\d{5,9}/g)||[])])){if(c.length<5)continue;const p=projects.get(c),o=own.get(c);if(!p&&!o)continue;hits.push(o&&(sn||!p)?{project:o[0].key,serial:o[1].serial}:{project:p.key,serial:''});break}}
 if(!hits.length)return null;const a=hits.find(h=>h.serial)||hits[0],many=new Set(hits.filter(h=>h.serial&&h.project===a.project).map(h=>h.serial));return many.size>1?{project:a.project,serial:''}:a}
const JUNK=/\.(temp|tmp|js|css|dbf|cdx|ini|db|lnk|exe|dll|log|bak|dat|sys|inf|cab|class|jar|html?|fpt|lix|swf)$|^temp( ?\(\d+\))?$|^(LoadingAnimation|spacer|blank)\.gif$|^P(Status|Errors|Events)\.txt$/i;
/* Pictures of the machine screens: hundreds can be in one folder, so the folder is listed once, with a link */
const SCREEN=/^(heats?|clamp|injection|production|robot|auxiliar(y|ies)|spc|mold ?functions?|mold|alarms?|machine|overview|system ?settings|ejector|air|recovery|hydraulics?|setup|energy|downstream|softdrop|cores?|process|maintenance|trend|events?|diagnostics|configuration)([_-](?=[a-z])|(?=[a-z_ ]*\d{14}))/i,isScreen=(n,up)=>/\.(png|jpe?g|bmp|gif)$/i.test(n)&&(/capture_all_screens/i.test(up)||/\.bmp$/i.test(n)||SCREEN.test(n));
function kind(name,mime,up){const near=up.slice(0,2).map(plain),pic=/^image\//.test(mime||'');if((pic||/pdf$/.test(mime||''))&&near.some(t=>/name ?plate/.test(t)))return'nameplate';if(!pic&&near.some(t=>/^(service )?reports?$|bien ban/.test(t)))return'report';if(!pic&&near.some(t=>/^(service )?quot/.test(t)))return'quote';const by=up.map(t=>DSEC.find(([,l])=>l.toLowerCase()===t.toLowerCase())?.[0]).find(Boolean);if(by)return by;const n=plain(name);return/name ?plate/.test(n)?'nameplate':/^image\//.test(mime||'')?'picture':/quot|quo-|bao gia/.test(n)?'quote':/agreement|contract|hop dong/.test(n)?'contract':/report|svr|bien ban/.test(n)?'report':'other'}
/* ---------- the folder levels ----------
   Customer / (country) / customer name / project number / serial number and model / documents.
   A project or serial number that is missing in the app is added, an empty field is filled, and nothing is replaced or deleted. */
const BASE=/^(customers?|khach hang)$/,PLAIN=/^(\d+[_. ]*)?(general|all|others?|temp|new folder|untitled folder|photos?|pictures?|documents?|docs|info|information|templates?|forms?)$/,JOB=/^\s*(cw[\s.-]*\d|va\s?\d{5})/i,EQUIP=/hpp|hypet|hycap|hylectric|gpet|machine|chiller|dryer|dehu|compressor|dosing|robot|silo|loader|blender|coolpik/i;
const isDay=n=>{const t=(a,b,c)=>a>14&&a<41&&b>0&&b<13&&c>0&&c<32,x=n.slice(-6),a=+x.slice(0,2),b=+x.slice(2,4),c=+x.slice(4);return(n.length===6||/^20/.test(n))&&t(a,b,c)||n.length===6&&t(c,b,a)};
const pjIn=(t,bare)=>/(?:^|[^A-Za-z])(?:PJ|Project)[\s#.:_-]*(\d{6})(?!\d)/i.exec(t)?.[1]||(bare?(t.match(/(?<![\dA-Za-z.])\d{6}(?![\dA-Za-z])/g)||[]).find(x=>!isDay(x)):'')||'';
const snIn=(t,bare)=>{const a=[...t.matchAll(/(?<![A-Za-z])(?:S\/?N|Serial(?: number| no)?)[\s.:#_-]*(\d{5,9})(?!\d)/gi)].map(x=>x[1]);return[...new Set(a.length||!bare?a:(t.match(/(?<![\dA-Za-z.])\d{7,8}(?![\dA-Za-z])/g)||[]).filter(x=>!isDay(x)))]};
const aliasIn=t=>(/\b(?:System|Machine|Line)\s*#?\s*\d{1,2}(?![\d.])/i.exec(t)?.[0]||'').replace(/\s+/g,' ').trim();
function modelIn(t,sns,pj){let x=(pj?t.replace(new RegExp('(?:PJ|Project)?[\\s#.:_-]*'+pj,'gi'),' '):t).replace(/(?<![A-Za-z])P[JN]\d{0,7}(?![\dA-Za-z])/gi,' ').replace(/(?:PJ|Project)[\s#.:_-]*\d{5,7}/gi,' ').replace(/(?<![A-Za-z])(?:S\/?N|Serial(?: number| no)?)[\s.:#_-]*(?=\d)/gi,' ');for(const n of sns)x=x.replace(n,' ');const a=aliasIn(x);if(a)x=x.replace(/\b(?:System|Machine|Line)\s*#?\s*\d{1,2}(?![\d.])/i,' ');
 const y=x.replace(/^\s*machine\b/i,'');if(/[a-z]/i.test(y))x=y;x=x.replace(/[\s_-]+(?=\(|$)/g,' ').replace(/^[\s_.,:#&-]+|[\s_,:#&-]+$/g,'').replace(/\s+/g,' ').trim();return/[a-z0-9]/i.test(x)?x.slice(0,120):''}
const lvl=new Map();let hasBase=false;
/* What one folder is, from its own name and the folders above it */
function levelOf(id){let r=lvl.get(id);if(r)return r;const root=dirName().split('/').pop().trim();
 if(id===cfg.root)r=hasBase&&!BASE.test(plain(root))?{at:'root',id,d:0}:{at:'base',id,d:0,up:codeOf(root)||BASE.test(plain(root))||id==='root'?'':root,country:codeOf(root)?flags[codeOf(root)][0]:''};
 else{const n=nodes.get(id);r=n?.parentId?step(levelOf(n.parentId),n.title.normalize('NFC').trim(),id):{at:'out',id,d:0}}
 lvl.set(id,r);return r}
function step(P,t,id){const d=P.d+1,p=plain(t).trim();
 if(P.at==='out')return P;if(P.at==='root')return BASE.test(p)?{at:'base',id,d}:{at:'out',id,d};
 if(P.at==='base'){const k=codeOf(p);if(k&&t.length>2)return{at:'base',id,d,country:flags[k][0],isLand:p};if(PLAIN.test(p)||JOB.test(t))return{at:'out',id,d};
  if(!pjIn(t)&&!snIn(t).length){const m=/^(\d{4,7})[\s_-]+(?=\D)(.+)$/.exec(t);return{at:'cust',id,d,cid:id,cname:(m?m[2]:t).slice(0,120),bp:m?.[1]||'',country:P.country||'',project:'',serial:'',first:true,isCust:true}}
  P={at:'cust',id:P.id,d:P.d,cid:P.up?P.id:'',cname:P.up||'',bp:'',country:P.country||'',project:'',serial:'',first:true}}
 const r={...P,d,isCust:false,first:false,news:null,newp:false,lost:false};if(P.job||JOB.test(t)||P.project&&(MENUS[0][2].test(t)||MENUS[2][2].test(t)||P.serial&&MENUS[1][2].test(t)))return{...r,job:true};
 const sn=snIn(t,!P.serial&&(P.newp||P.first||EQUIP.test(t))&&!/quot|invoice|order|\bpo\b/i.test(t)),pj=P.serial?'':pjIn(t,P.first||!P.project&&sn.length>0);
 if(pj&&pj!==P.project)Object.assign(r,{project:pj,id,newp:true,psn:'',serial:'',sys:aliasIn(t)});
 if(sn.length){r.news=sn;r.model=modelIn(t,sn,pj);r.alias=aliasIn(t);if(r.newp)r.psn=sn.length===1?sn[0]:'';else if(sn.length===1){r.serial=sn[0];r.id=id}}
 else if(!r.newp&&P.newp&&EQUIP.test(t)&&!/mold|mould|hot ?runner/i.test(t))r.lost=true;
 return r}
/* Adds what the folders say and the app does not know yet */
async function build(ids,full){
 const C=new Map(),P=new Map(),odd=[],late=[],skip=cfg.skip||{},own=new Map([...projects.values()].flatMap(p=>p.machines.map(m=>[clean(m.serial),p.key]))),res={c:0,p:0,e:0,left:0};
 const was=tree.c,was_t=tree.t;if(full)tree={...structuredClone(NOTREE),t:was_t||{}};const all=ids.map(id=>[id,levelOf(id)]).sort((a,b)=>a[1].d-b[1].d);
 for(const[id,x]of all){const t=nodes.get(id)?.title||'';
  if(x.isLand)tree.k[x.isLand]=id;if(x.at==='base'&&BASE.test(plain(t).trim()))tree.base=id;if(x.isCust||x.cid&&(x.newp||x.news)&&!C.has(x.cid))C.set(x.cid,{name:x.cname,bp:x.bp,country:x.country,ps:new Set()});
  if(x.at!=='cust')continue;if(x.lost)odd.push(`${t.trim()} (project ${x.project}): no serial number`);
  let pk=x.project;if(x.news&&!pk){const k=x.news.map(n=>own.get(n)).find(Boolean);if(!k){late.push([x.news,`${t.trim()} (${x.cname}): no project number`]);continue}pk=projects.get(k).project}
  if(!pk||!x.newp&&!x.news)continue;const k=clean(pk);if(!P.has(k))P.set(k,{project:pk,cid:x.cid,m:new Map()});if(x.newp&&!tree.p[k])tree.p[k]=id;if(x.cid)C.get(x.cid)?.ps.add(k);
  for(const n of x.news||[]){const m=P.get(k).m,o=m.get(n)||{serial:n,model:'',alias:''};if(!x.newp&&!tree.s[n])tree.s[n]=id;if(x.model&&(!o.model||o.weak)){o.model=x.model;o.weak=x.newp}o.alias=o.alias||x.alias||(EQUIP.test(o.model)&&/hpp|hypet|hycap|hylectric|gpet|machine/i.test(o.model+t)?x.sys||'':'');m.set(n,o)}}
 /* One customer can have another spelling in the app: its projects and its BP number decide */
 const known=[...allCust().values()];
 for(const[cid,c]of C){const own0=c.name,hit=allCust().get(Object.keys(was).find(k=>was[k]===cid&&allCust().has(k)))?.name||allCust().get(ckey(c.name))?.name||[...c.ps].map(k=>projects.get(k)?.customer).find(Boolean)||c.bp&&known.find(x=>bpOf(x).split(', ').includes(c.bp))?.name;c.name=hit||c.name;c.key=ckey(c.name);if(!c.key)continue;if(!hit&&skip['c:'+c.key]){res.left++;c.key='';c.name='';continue}if(!tree.c[c.key]||rawKey(own0)===c.key)tree.c[c.key]=cid;
  const o=customers.get(c.key);if(!o||c.bp&&!o.bp&&!bpOf(allCust().get(c.key))||c.country&&!o.country){const doc={...Object.fromEntries(CF.map(f=>[f,o?.[f]||''])),name:o?.name||c.name,contacts:o?.contacts||[],plants:o?.plants||[]};doc.bp=doc.bp||c.bp;doc.country=doc.country||c.country;if(o)await put(()=>db.doc('customers/'+c.key).update({bp:doc.bp,country:doc.country}));else{await put(()=>db.doc('customers/'+c.key).set(doc));res.c++}customers.set(c.key,cshape(c.key,doc))}}
 let i=0;for(const[k,g]of P){i++;if(stopScan)throw Error('It was stopped to change the folder.');if(P.size>5)dirSay(`Adding projects from the folders: ${i} of ${P.size}`);const now=projects.get(k),cust=C.get(g.cid)?.name||'';if(!now&&skip['p:'+k]){res.left++;continue}
  const ms={};for(const[n,m]of g.m){const at=own.get(n);if(at){const p=projects.get(at),x=p?.machines.find(y=>clean(y.serial)===n),f={};for(const q of['model','alias'])if(m[q]&&!T(x?.[q]))f[q]=m[q];if(Object.keys(f).length){const c={machines:{[n]:f}};if(at===k)ms[n]=f;else{await put(()=>db.doc('projects/'+at).update(c));mergeLocal(at,c)}}continue}
   if(now?.raw[n]?.removed){res.left++;continue}ms[n]={...Object.fromEntries(MK.map(q=>[q,''])),serial:n,model:m.model,alias:m.alias,removed:false};own.set(n,k);res.e++}
  const ref=db.doc('projects/'+k),fillC=cust&&!now?.customer;if(!now){await calm();await put(()=>ref.set({project:g.project,customer:cust,machines:ms,created:ahead(0)}));res.p++}else if(Object.keys(ms).length||fillC){await calm();await put(()=>ref.update({machines:ms,...(fillC?{customer:cust}:{})}))}else continue;
  mergeLocal(k,{project:g.project,...(now&&!fillC?{}:{customer:cust}),machines:ms})}
 for(const[ns,t]of late)if(!ns.some(n=>own.has(n)))odd.push(t);
 tree.odd=[...new Set([...(full?[]:tree.odd||[]),...odd])].slice(0,200);await put(keepTree);return res}
/* Where a file belongs: the folder decides, then a number in its name or in a job folder */
function placeOf(f,own){const x=levelOf(f.parentId);if(x.at!=='cust')return null;const pk=clean(x.project),got=n=>{const o=own.get(n);return o&&{project:o[0].key,serial:o[1].serial}};
 const s=x.serial&&got(x.serial);if(s)return s;const names=[f.title];for(let id=f.parentId;id&&id!==x.id&&nodes.has(id);id=nodes.get(id).parentId)names.push(nodes.get(id).title);
 for(const t of names){const n=numberIn(t,own);if(n&&(!pk||n.project===pk&&n.serial))return n}
 if(pk&&projects.has(pk)){const only=x.psn&&projects.get(pk).machines.length===1&&got(x.psn);return only||{project:pk,serial:''}}
 let c=Object.keys(tree.c).find(k=>tree.c[k]===x.cid)||(allCust().has(ckey(x.cname))?ckey(x.cname):'');/* a folder inside with another customer's other name */for(const t of names){const a=aka.get(rawKey(t));if(a){c=a;break}}return c?{project:'',serial:'',customer:c}:null}
/* A folder that got a new name in Google Drive changes the app: the last change wins.
   tree.t keeps the name that each known folder had at the last check. */
const idKey=(o,id)=>Object.keys(o).find(k=>o[k]===id);
async function moveProject(k,to){const nk=clean(to),p=projects.get(k);if(!p||!nk||nk===k||projects.has(nk))return false;await put(()=>db.doc('projects/'+nk).set({project:to,customer:p.customer,machines:structuredClone(p.raw),created:ahead(0)}));mergeLocal(nk,{project:to,customer:p.customer,machines:structuredClone(p.raw)});
 for(const f of files.filter(f=>f.project===k)){await calm();await put(()=>db.doc('files/'+f.id).update({project:nk}))}files=files.map(f=>f.project===k?{...f,project:nk}:f);await put(()=>db.doc('projects/'+k).delete());projects.delete(k);if(pf[k]){const{[k]:x,...o}=pf;pf={...o,[nk]:x};await put(()=>db.doc('settings/pfiles').set(pf))}if(V.key===k)V.key=nk;return true}
async function moveSerial(pk,n,to){const p=projects.get(pk),m=p?.raw[n];if(!m||p.raw[to]&&!p.raw[to].removed)return false;const c={machines:{[to]:{...structuredClone(m),serial:to,removed:false},[n]:{removed:true}}};await put(()=>db.doc('projects/'+pk).update(c));mergeLocal(pk,c);
 const mine=f=>f.project===pk&&clean(f.serial)===n;for(const f of files.filter(mine)){await calm();await put(()=>db.doc('files/'+f.id).update({serial:to}))}files=files.map(f=>mine(f)?{...f,serial:to}:f);if(V.sn&&clean(V.sn.serial)===n)V.sn={key:pk,serial:to};return true}
async function renamed(ids){const news=[];for(const id of ids){const now=nodes.get(id)?.title,old=tree.t?.[id];if(now==null||old==null||now===old)continue;const x=levelOf(id),ck=idKey(tree.c,id),pk=idKey(tree.p,id),sk=idKey(tree.s,id);let ok=true;
  if(ck&&x.isCust&&x.cname){const c=allCust().get(ck);if(c&&c.name!==x.cname&&ckey(old.replace(/^\d{4,7}[\s_-]+(?=\D)/,''))!==ckey(x.cname))try{const was=c.name;await rename(ck,x.cname,()=>{},true);news.push(`${was} is now ${x.cname}`)}catch(e){ok=false;news.push(`The folder ${now} was not used as a customer name. ${e?.message||''}`)}}
  else if(pk&&x.project&&clean(x.project)!==pk){const to=clean(x.project);if(await moveProject(pk,x.project)){const{[pk]:_,...o}=tree.p;tree.p={...o,[to]:id};news.push(`Project ${pk} is now ${x.project}`)}else news.push(`Project ${x.project} already exists, so project ${pk} was not changed`)}
  else if(sk){const own=[...projects.values()].find(p=>p.raw[sk]&&!p.raw[sk].removed);if(own){let n=sk;if(x.serial&&x.serial!==sk&&!ownerOf(x.serial)){if(await moveSerial(own.key,sk,x.serial)){const{[sk]:_,...o}=tree.s;tree.s={...o,[x.serial]:id};n=x.serial;news.push(`Serial number ${sk} is now ${x.serial}`)}}
    const v=t=>{const a=snIn(t,true);return{model:modelIn(t,a,pjIn(t,false)),alias:aliasIn(t)}},a=v(old),b=v(now),m=projects.get(own.key).raw[n],f={};for(const q of['model','alias'])if(b[q]&&b[q]!==a[q]&&T(m?.[q])!==b[q])f[q]=b[q];if(Object.keys(f).length){const c={machines:{[n]:f}};await put(()=>db.doc('projects/'+own.key).update(c));mergeLocal(own.key,c);news.push(`${n}: ${Object.values(f).join(', ')}`)}}}
  if(ok||ck)tree.t[id]=now}
 return news}
/* Learns the present folder names once, a few at each check, so that a later change can be seen */
async function learn(max){tree.t??={};const ids=[...new Set([...Object.values(tree.c),...Object.values(tree.p),...Object.values(tree.s)])];for(const id of ids)if(tree.t[id]==null&&nodes.has(id))tree.t[id]=nodes.get(id).title;const left=ids.filter(id=>tree.t[id]==null).slice(0,max);for(let i=0;i<left.length;i+=4)await Promise.all(left.slice(i,i+4).map(async id=>{try{const f=await gd('get_file_metadata',{fileId:id,excludeContentSnippets:true});tree.t[id]=f.title||''}catch(e){if(e?.code!=='tool_error')throw e;tree.t[id]=''}}));
 const keep=new Set(ids);for(const id in tree.t)if(!keep.has(id))delete tree.t[id];return left.length}
async function chain(id){const up=[];for(let n=0;id&&id!==cfg.root&&n<15;n++){let f=nodes.get(id);if(!f){f=await gd('get_file_metadata',{fileId:id,excludeContentSnippets:true});nodes.set(id,f={title:f.title||'',parentId:f.parentId||'',ct:f.createdTime||''})}up.push(f.title);id=f.parentId}return up}
async function pages(query,each){let token='';do{await db.doc('settings/lock').acquire({holder:TAB,ttlMs:60000});let r;for(let i=0;;i++)try{r=await answer(gd('search_files',{query,excludeContentSnippets:true,pageSize:100,orderBy:'modifiedTime desc',...(token?{pageToken:token}:{})}),60);break}catch(e){if(i>=5||stopScan||NEED[e?.code]&&!['rate_limited','server_unavailable'].includes(e.code))throw e;await nap(3000*(i+1))}await each(r.files||[]);token=r.nextPageToken||''}while(token)}
const keysNow=()=>hash([[...projects.keys()].sort(),[...projects.values()].flatMap(p=>p.machines.map(m=>clean(m.serial))).sort()]);
let wideAt=0,wideNow=false;const looked=new Set();
/* The full path of a folder, from the folder names of the last check. Empty when a folder above it is not known */
function pathsNow(){const memo=new Map(),root=dirName().split('/').pop(),at=id=>{if(id===cfg.root)return root;if(memo.has(id))return memo.get(id);memo.set(id,'');const n=nodes.get(id),up=n?.parentId?at(n.parentId):'';memo.set(id,up?up+'/'+n.title:'');return memo.get(id)};return at}
/* Keeps the list of empty folders. all: every folder name was read. Older folders came with the first large copy to Google Drive: thousands of them hold only files that are not linked, such as the program files of a DVD */
const NEWDIR='2026-09-01';
async function keepDirs(ids,all){const at=pathsNow(),used=new Set();for(const f of files){let p=String(f.folder||'');while(p&&!used.has(p)){used.add(p);p=p.slice(0,Math.max(0,p.lastIndexOf('/')))}}
 const n=all?{}:{...dirs};let c=Object.keys(n).length;for(const id of ids){delete n[id];if(!((nodes.get(id)?.ct||'')>NEWDIR))continue;const f=at(id);if(!f||used.has(f))continue;const x=levelOf(id);if(x.at!=='cust'||x.isCust||x.id===id)continue;const p=clean(x.project),ck=Object.keys(tree.c).find(k=>tree.c[k]===x.cid)||ckey(x.cname);if(p&&!projects.has(p)||!p&&!allCust().has(ck)||c>=700)continue;const s=x.serial&&projects.get(p)?.machines.find(m=>clean(m.serial)===clean(x.serial))?.serial||'';n[id]={p,s,c:ck,f:f.slice(0,400)};c++}
 if(!all)for(const id in n)if(used.has(n[id].f))delete n[id];const key=o=>JSON.stringify(Object.entries(o).sort((a,b)=>a[0]<b[0]?-1:1));if(key(n)===key(dirs))return 0;const added=Object.keys(n).filter(id=>dirs[id]?.f!==n[id].f).length;await put(()=>db.doc('settings/dirs').set({n}));dirs=n;refresh();return added||1}
async function scan(full,show){
 if(!mcp||scanning||busy||!cfg.root)return;if(!ready||!cready||!fready)return show?dirSay('The saved data is still loading. Please try again in a moment.'):0;
 scanning=true;self.QBulk=true;if(full)pauseF();const t0=new Date().toISOString(),root=quote(cfg.root),byDrive=new Map(files.filter(f=>f.drive).map(f=>[f.drive,f])),seen=new Set(),shots=new Set();let own,cust,made=null,n=0,add=0,upd=0,gone=0,cut=0,dirN=0,full_=false;
 try{if(full){nodes.clear();if(show)dirSay('Reading the folder names…');await pages(`${root} in ancestors and mimeType = '${FOLDER}'`,async fs=>{if(stopScan)throw Error('It was stopped to change the folder.');for(const f of fs)nodes.set(f.id,{title:f.title,parentId:f.parentId,ct:f.createdTime||''});if(show)dirSay(`Reading the folder names: ${nodes.size}`)})}
  const since=full?'':new Date(Date.parse(cfg.scanAt)-36e5).toISOString();await flagsIn;lvl.clear();
  if(full)hasBase=[...nodes.values()].some(f=>f.parentId===cfg.root&&BASE.test(plain(f.title).trim()));
  /* A quick check reads only the folders that are new or were renamed */
  const wide=!full&&(wideNow||Date.now()-wideAt>6e5),was=wideAt&&wide?new Map([...nodes].map(([k,v])=>[k,v.parentId])):null;const fresh=[],moved=[],shifted=[],known=new Set([tree.c,tree.p,tree.s].flatMap(o=>Object.values(o)));if(full){fresh.push(...nodes.keys());wideAt=Date.now()}else if(wide){/* Moving a folder does not change its date in Drive, so all folder names and places are compared from time to time */
   const all=new Map();await pages(`${root} in ancestors and mimeType = '${FOLDER}'`,async fs=>{for(const f of fs)all.set(f.id,{title:f.title,parentId:f.parentId,ct:f.createdTime||''})});nodes.clear();for(const [k,v] of all){nodes.set(k,v);if(was&&was.get(k)!==v.parentId)shifted.push(k)}
   hasBase=[...nodes.values()].some(f=>f.parentId===cfg.root&&BASE.test(plain(f.title).trim()));fresh.push(...nodes.keys());wideAt=Date.now()}else{hasBase=!!tree.base;await pages(`${root} in ancestors and mimeType = '${FOLDER}' and (createdTime > '${since}' or modifiedTime > '${since}')`,async fs=>{for(const f of fs){nodes.set(f.id,{title:f.title,parentId:f.parentId,ct:f.createdTime||''});fresh.push(f.id);if(f.createdTime<since&&!known.has(f.id))moved.push(f.id);if(f.parentId===cfg.root&&BASE.test(plain(f.title).trim()))hasBase=true}});for(const id of moved.slice(0,20))await pages(`${quote(id)} in ancestors and mimeType = '${FOLDER}'`,async fs=>{for(const f of fs){nodes.set(f.id,{title:f.title,parentId:f.parentId,ct:f.createdTime||''});if(!fresh.includes(f.id))fresh.push(f.id)}});const more=new Set(fresh);for(const id of fresh){await chain(id);for(let k=id;k&&k!==cfg.root&&nodes.has(k);k=nodes.get(k).parentId)more.add(k)}fresh.length=0;fresh.push(...more)}
  const keys0=cfg.scanKeys===keysNow(),ids0=new Set([tree.c,tree.p,tree.s].flatMap(o=>Object.values(o)));let changed=[],deep=[],many=false;
  if(!cfg.hold){changed=await renamed(full?[...ids0]:fresh);if(fresh.length)made=await build(fresh,full);const t0=JSON.stringify(tree.t),n=await learn(full?0:80);if(n||changed.length||JSON.stringify(tree.t)!==t0)await put(keepTree);
   /* A folder that was moved here brings files with older dates: read everything in it */
   if(!full){const add=[...new Set([...[tree.c,tree.p,tree.s].flatMap(o=>Object.values(o)).filter(id=>!ids0.has(id)),...shifted,...moved])],set=new Set(add);deep=add.filter(id=>{for(let k=nodes.get(id)?.parentId;k&&nodes.has(k);k=nodes.get(k).parentId)if(set.has(k))return false;return true});many=deep.length>40;deep=deep.slice(0,40)}}
  own=new Map([...projects.values()].flatMap(p=>p.machines.map(m=>[clean(m.serial),[p,m]])));cust=new Map([...allCust().values()].map(c=>[safe(c.name).toLowerCase(),c.key]));
  if((changed.length||made&&(made.c||made.p||made.e))&&!busy)refresh();
  const eat=async fs=>{if(stopScan)throw Error('It was stopped to change the folder.');const jobs=[];for(const f of fs){n++;seen.add(f.id);
    if(f.id===cfg.master||cfg.lists?.some(x=>x.id===f.id)||f.trashed||cfg.ignore?.[f.id]||/^(~\$|\.)/.test(f.title)||/^(Q-Servicedata (Master|Documents)|Project .* data\.xlsx$)/.test(f.title))continue;
    const old=byDrive.get(f.id);if(!old&&(mine.has(f.id)||files.some(x=>x.copy===f.id)))continue;
    const scr=!!f.parentId&&f.parentId!==cfg.root&&isScreen(f.title,nodes.get(f.parentId)?.title||(await chain(f.parentId))[0]||'');if(scr&&(!old||old.src)&&!shots.has(f.parentId)){shots.add(f.parentId);const t=nodes.get(f.parentId)?.title||'',id='gs_'+f.parentId,own1=placeOf(f,own),was=files.find(x=>x.id===id);if(own1&&!cfg.ignore?.[id]){const up=await chain(f.parentId),row={customer:'',...own1,section:'other',name:('Machine screens: '+t).slice(0,200),asset:'',at:iso(new Date(f.createdTime||Date.now())),drive:'',url:'https://drive.google.com/drive/folders/'+encodeURIComponent(f.parentId),folder:[dirName().split('/').pop(),...[...up].reverse()].join('/'),src:'drive'};if(!was||['project','serial','customer','name','folder'].some(q=>(was[q]||'')!==(row[q]||'')))jobs.push(async()=>{await put(()=>db.doc('files/'+id).set(row));const had=files.some(x=>x.id===id);files=had?files.map(x=>x.id===id?{...row,id}:x):[...files,{...row,id}];had?upd++:add++})}}
    if(scr&&!old)continue;if(scr&&old.src&&!cfg.ignore?.['gs_'+f.parentId]||JUNK.test(f.title)){if(old?.src)jobs.push(async()=>{await put(()=>db.doc('files/'+old.id).delete());files=files.filter(x=>x.id!==old.id);cut++});continue}
    const up=await chain(f.parentId),spot=placeOf(f,own);let hit=old?null:spot||numberIn(f.title,own);if(!old&&!hit)for(const t of up)if(hit=numberIn(t,own))break;
    if(!old&&!hit){const c=up.map(t=>cust.get(t.toLowerCase())).find(Boolean);if(c)hit={project:'',serial:'',customer:c}}
    const folder=[dirName().split('/').pop(),...[...up].reverse()].join('/');
    if(old){const c={};if(old.name!==f.title.slice(0,200))c.name=f.title.slice(0,200);if(old.folder!==folder)c.folder=folder;if(old.src){if(spot)for(const q of['project','serial','customer'])if((old[q]||'')!==(spot[q]||''))c[q]=spot[q]||'';const k=kind(f.title,f.mimeType,up);if(old.section!==k)c.section=k}if(Object.keys(c).length)jobs.push(async()=>{await put(()=>db.doc('files/'+old.id).update(c));files=files.map(x=>x.id===old.id?{...x,...c}:x);if(c.name||c.folder||'project'in c||'serial'in c)upd++});continue}
    if(!hit)continue;if(files.length+add>20000){full_=true;continue}
    const row={customer:'',...hit,section:kind(f.title,f.mimeType,up),name:f.title.slice(0,200),asset:'',at:iso(new Date(f.createdTime||Date.now())),drive:f.id,url:f.viewUrl||'',folder,src:'drive'},id='g_'+f.id;
    byDrive.set(f.id,{...row,id});jobs.push(async()=>{await put(()=>db.doc('files/'+id).set(row));if(!files.some(x=>x.id===id))files=[...files,{...row,id}];add++})}
   for(let i=0;i<jobs.length;i+=6)await Promise.all(jobs.slice(i,i+6).map(async j=>{await calm();if(stopScan)throw Error('It was stopped to change the folder.');return j()}));if(show)dirSay(`Checked ${n} files, linked ${add} new.`)};
  await pages(`${root} in ancestors and mimeType != '${FOLDER}'${full?'':` and (createdTime > '${since}' or modifiedTime > '${since}')`}`,eat);for(const id of deep)await pages(`${quote(id)} in ancestors and mimeType != '${FOLDER}'`,eat);
  /* A folder that got a new name, was moved or deleted while the app was closed: the files still have a path that is no longer there */
  if(full||wide){const at=pathsNow(),have=new Set([...nodes.keys()].map(at)),root=dirName().split('/').pop()+'/',old=files.filter(f=>f.drive&&!looked.has(f.drive)&&!seen.has(f.drive)&&String(f.folder||'').startsWith(root)&&!have.has(f.folder)).slice(0,full?0:200),now=[];for(let i=0;i<old.length;i+=4)await Promise.all(old.slice(i,i+4).map(async f=>{looked.add(f.drive);try{const m=await gd('get_file_metadata',{fileId:f.drive,excludeContentSnippets:true});if(m.trashed){await put(()=>db.doc('files/'+f.id).delete());files=files.filter(x=>x.id!==f.id);gone++}else if(m.id&&at(m.parentId))now.push(m)}catch(e){if(e?.code!=='tool_error')throw e}}));if(now.length)await eat(now)}
  if(!cfg.hold&&(full||wide||fresh.length))dirN=await keepDirs(full||wide?[...nodes.keys()]:fresh,full||wide);
  /* A file that is gone from the folder: unlink it only if Drive says it is deleted */
  if(full)for(const f of files.filter(f=>f.drive&&!seen.has(f.drive)).slice(0,60)){if(stopScan)throw Error('It was stopped to change the folder.');let dead=false;try{const m=await gd('get_file_metadata',{fileId:f.drive,excludeContentSnippets:true});dead=!!m.trashed}catch(e){if(e?.code!=='tool_error')throw e;dead=true}if(dead){await db.doc('files/'+f.id).delete();files=files.filter(x=>x.id!==f.id);if(f.thumb)await assets?.delete(f.thumb).catch(()=>{});gone++}}
  await remember({scanAt:t0,...(full?{scanKeys:keysNow(),scanN:n}:keys0&&!many?{scanKeys:keysNow()}:{})});
  const news=made?[[made.c,'customer'],[made.p,'project']].filter(x=>x[0]).map(x=>plural(...x)).concat(made.e?[made.e+' equipment']:[]).join(', '):'';if(changed.length)toast('Google Drive: '+changed.slice(0,2).join('. ')+(changed.length>2?`. ${changed.length-2} more changes`:'')+'.');if(show||add||upd||gone||news||changed.length||dirN)dirSay(`${changed.length?changed.slice(0,5).join('. ')+'. ':''}${news?`Added from the folders: ${news}. `:''}${made?.left?`${made.left} that you deleted before ${made.left===1?'was':'were'} left out. `:''}${full?`Checked ${n} files. `:''}${plural(add,'new file')} linked${upd?`, ${upd} renamed or moved`:''}${gone?`, ${gone} deleted in Drive and removed here`:''}${dirN?', folder list updated':''}${cut?`, ${cut} system files and screen pictures taken off the list`:''}.${full_?' The limit of 20,000 files is reached; choose a smaller folder.':''} ${files.filter(f=>f.drive).length} files linked in total.`)}
 finally{scanning=false;self.QBulk=false;try{await self.QFlush()}catch{}flushF()}
 refresh();maybe()}
/* New equipment can match files that were skipped before, so the whole folder is read again; a very large folder waits for the button */
async function scanAuto(){if(!mcp||!cfg.root||!ready||!cready||!fready||!cfgReady)return;if(!cfg.scanAt&&cfg.hold&&!projects.size)return;if(!cfg.scanAt)return scan(true,true);if(cfg.scanKeys!==keysNow()){if((cfg.scanN||0)<=3000)return scan(true,true);dirSay('Equipment was added or changed. Press Scan the whole folder to link its files.')}return scan(false,false)}
/* The button "Update from Google Drive" */
async function drvNow(b){if(!mcp)return toast(NEED.server_not_connected);if(!cfg.root)return toast('Choose the Google Drive folder on the home page first.');if(syncing||scanning)return toast('The app is checking Google Drive now. Please wait a moment.');const t=b.textContent;b.disabled=true;b.textContent='Checking…';toast('Checking Google Drive…');syncing=true;lap.halt=lap.noscan=false;wideNow=true;let m='';
 try{await scan(false,true);m=lap.dir||'Google Drive is checked.'}catch(e){m=NEED[e?.code]||'Google Drive could not be checked. '+(e?.message||'')}finally{wideNow=false;syncing=false}if(b.isConnected){b.disabled=false;b.textContent=t}if(V.sn)pop();else refresh();toast(m);maybe()}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-drvnow]');if(b)drvNow(b)});
const drvBtn=()=>admin?'<button type="button" class="q-btn" data-drvnow>Update from Google Drive</button>':'';
async function scanNow(full){if(syncing||scanning)return dirSay('Please wait until the current sync is finished.');syncing=true;lap.halt=lap.noscan=false;try{if(!cfg.root)await inLine(rootId);if(cfg.hold)await remember({hold:false});await scan(full,true)}catch(e){dirSay(NEED[e?.code]||'The scan stopped. '+(e?.message||'')+' Press Scan the whole folder to try again.',true)}syncing=false;maybe()}
async function mkdirs(){const todo=[...projects.keys()].filter(k=>!pf[k]);if(!todo.length)return dirSay('Every project already has a folder and a data file.');if(syncing||scanning)return dirSay('Please wait until the current sync is finished.');todo.forEach(k=>makeFor(k));syncing=true;lap.halt=false;
 const t=setInterval(()=>dirSay(`Creating project folders: ${todo.length-wanted.size} of ${todo.length}. Keep the app open.`),1000);
 try{await inLine(rootId);await projFiles();dirSay(`${plural(todo.length,'project folder')} created, each with a data file.`)}catch(e){dirSay(`Stopped after ${todo.length-wanted.size} of ${todo.length}. ${NEED[e?.code]||e?.message||''} Press Create project folders to continue.`,true);wanted.clear()}
 clearInterval(t);syncing=false;maybe()}
/* Previews for pictures that were added in Drive, made when they are first looked at */
let prevBusy=false;
async function previews(list){if(prevBusy||!mcp||!assets)return;prevBusy=true;let any=false;for(const f of list.filter(f=>f.drive&&!picSrc(f)&&!noPrev.has(f.drive)&&/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)).slice(0,12)){noPrev.add(f.drive);
  try{const b=blobOf(await mcp.callTool(GD,'download_file_content',{fileId:f.drive}),true),bytes=Uint8Array.from(atob(b),c=>c.charCodeAt(0)),thumb=await preview(new Blob([bytes]));if(thumb){await put(()=>db.doc('files/'+f.id).update({thumb}));files=files.map(x=>x.id===f.id?{...x,thumb}:x);any=true;if(V.sn&&!busy)pop()}}catch{}}
 prevBusy=false;if(any&&!busy){if(V.sn)pop();else if(V.view==='customer')refresh()}}
let syncing=false,again=null;
async function sync(force,quiet){if(syncing){again={force:force||again?.force,quiet};return}syncing=true;if(force)lap.halt=lap.nolist=false;try{do{again=null;await syncDrive(force,quiet);if(!lap.gone){await projFiles();await drivDirs();await writeList()}if(!lap.noscan)await scanAuto().catch(e=>{if(NEED[e?.code])throw e;lap.noscan=true;dirSay('The scan stopped. '+(e?.message||'')+' Press Scan the whole folder to try again.',true)});if(again){force=again.force;quiet=again.quiet}}while(again)}catch(e){lap.halt=true;/* not a sign-in or permission problem: the app tries again by itself */lap.soft=!NEED[e?.code]||['rate_limited','server_unavailable'].includes(e.code)?Date.now():0;lapSay((NEED[e?.code]||'Could not sync with Google Drive. '+(e?.message||'')).replace('Save now','Sync now'),true);refresh()}syncing=false;
 /* The documents may have finished loading, or changed, while this sync ran */
 if(mcp&&fready&&cfgReady&&ready&&cready&&cfg.root&&files.length&&!lap.halt&&!lap.nolist&&!lap.gone&&cfg.docs!==docsSig())touch()}
/* A change in the app, from any window or person, is written a few seconds later */
const touch=()=>{if(!mcp||lap.halt)return;clearTimeout(saver);saver=setTimeout(()=>sync(false,false),2500)};
const maybe=()=>{if(mcp&&!busy&&!syncing&&!scanning&&!lap.halt&&!lap.gone&&ready&&cready&&fready&&cfgReady&&(cfg.master||cfg.root||projects.size||customers.size||files.length)&&(cfg.root&&!cfg.scanAt&&!cfg.hold&&!lap.noscan||cfg.sig!==signature()||files.length&&!lap.nolist&&cfg.docs!==docsSig()))touch()};
const look=()=>{if(lap.halt&&lap.soft&&Date.now()-lap.soft>12e4){lap.halt=false;lap.soft=0}if(mcp&&(cfg.master||cfg.root)&&!lap.halt&&!syncing&&!busy&&document.visibilityState==='visible')sync(false,true)};
setInterval(look,30000);document.addEventListener('visibilitychange',look);

/* The folder of a report inside Service issue: date and purpose. It keeps its name when the report is made again */
function issueOf(p,m,to){const by=admin?'':me,l=files.filter(f=>f.project===p.key&&clean(f.serial)===clean(m?.serial)),old=l.find(f=>f.rep===to.rep&&(f.by||'')===by&&f.issue);if(old)return old.issue;const base=safe([to.date,to.title||'Service visit'].filter(Boolean).join(' ')).slice(0,74).trim();let n=base;for(let i=2;l.some(f=>f.issue===n);i++)n=`${base} (${i})`;return n}
/* ---------- for the Generate service report tab (report.js) ---------- */
self.QData={
 /* Lets one person view and download the finished reports in Google Drive. Only the admin's window can do this */
 async unshare(email){if(!admin||!mcp)throw Error('The database is not connected.');await gd('unshare_file',{fileId:REPORTS,emailAddress:email})},
 async share(email){if(!admin||!mcp)throw Error('The database is not connected. Press Connect to database, then Share folder.');try{await gd('share_file',{fileId:REPORTS,emailAddress:email,role:'reader'})}catch(e){throw Error(e?.code==='tool_error'?'Google Drive did not allow this: '+(e.message||''):NEED[e?.code]||'Google Drive did not answer.')}},
 admin:()=>!!admin,
 canVote:()=>!!db&&!!me,me:()=>me,
 solutions(){if(admin)return sols;const n={...sols};for(const it of pend)if(it.op==='sol'&&!n[it.data?.id]){const d=cleanSol(it.data);if(d)n[it.data.id]={...d,by:me,at:+it.ts||Date.now()}}return n},
 /* Saves a solution with its files. Returns the text to show */
 async solve(x,list,tell=()=>{}){if(blocked())throw Error(blocked());if(!db)throw Error('The database cannot be reached.');const id='s'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),all=[],blobs={},lost=[];
  for(const[i,f]of list.entries()){tell(`Saving file ${i+1} of ${list.length}…`);const a=await Promise.resolve(assets?.upload(new File([f.blob],f.n,{type:f.y}))).catch(()=>null);if(!a&&!(admin&&mcp)){lost.push(f.n);continue}blobs[all.length]=f.blob;all.push({n:f.n,y:f.y,s:f.blob.size,a:a?.id||''})}
  tell('Saving…');const d=cleanSol({...x,id,files:all.map(f=>({...f,a:f.a||'none'}))});if(!d)throw Error('Please fill in the problem and the solution.');d.files.forEach((f,i)=>{if(!all[i].a)f.a=''});const gone=()=>lost.length?` Not saved: ${lost.join(', ')}.`:'';
  try{if(!admin){const data={id,...d};await rush(()=>inbox('sol','settings/solutions',data));if(!pend.some(p=>p.op==='sol'&&p.data.id===id))pend=[...pend,{op:'sol',path:'settings/solutions',data,ts:Date.now()}];return'Your solution is saved. Other users see it, and it goes to Google Drive, when the admin opens the app.'+gone()}
   await rush(()=>editSols(n=>{n[id]={...d,by:me,at:Date.now()}}))}catch(e){throw Error(why(e))}
  if(!mcp)return'Your solution is saved. It goes to Google Drive when Google Drive is connected.'+gone();
  tell('Saving in Google Drive…');solTry.set(id,1);try{await pushSol(id,blobs);const bad=(sols[id]?.files||[]).filter(f=>!f.d).map(f=>f.n);if(bad.some(n=>!sols[id].files.find(f=>f.n===n)?.a))await editSols(n=>{if(n[id])n[id].files=n[id].files.filter(f=>f.a||f.d)});return'Your solution is saved, also in Google Drive in the folder Troubleshooting solutions.'+(bad.length?` These files did not go to Google Drive: ${bad.join(', ')}.`:'')+gone()}
  catch(e){solTry.set(id,0);return'Your solution is saved in the app, but not yet in Google Drive. '+(NEED[e?.code]||'The app tries again in a minute.')+gone()}},
 async unsolve(id){if(!admin)throw Error(ONLY);const e=sols[id];if(!e)return'';await rush(()=>editSols(n=>{delete n[id]}));for(const f of e.files)if(f.a)await Promise.resolve(assets?.delete?.(f.a)).catch(()=>{});if(!e.dr)return'The solution is deleted.';if(mcp)try{await gd('trash_file',{fileId:e.dr});return'The solution is deleted, and its folder is in the Google Drive trash.'}catch{}return'The solution is deleted in the app. Please delete its folder in Google Drive yourself.'},
 votes(){let n=votes;if(!admin)for(const it of pend)if(it.op==='vote'){const d=cleanVote(it.data);if(d)n=withVote(n,me,d)}return n},
 async vote(x){if(blocked())throw Error(blocked());const d=cleanVote(x);if(!d)throw Error('Please try again.');try{if(admin)await rush(()=>setVote(me,d));else{await rush(()=>inbox('vote','settings/votes',d));if(!pend.some(p=>p.op==='vote'&&p.data.id===d.id&&p.data.v===d.v))pend=[...pend,{op:'vote',path:'settings/votes',data:d,ts:Date.now()}]}}catch(e){throw Error(why(e))}},
 /* The serial number that is open now */
 at:()=>V.sn?.serial||'',
 /* One machine with its documents, for the troubleshooting guide. own = filed under this serial number, the others belong to its project */
 machine(sn){const p=ownerOf(sn),m=p?.machines.find(m=>clean(m.serial)===clean(sn));if(!m)return null;const type=n=>({pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'})[/\.(\w+)$/.exec(n)?.[1]?.toLowerCase()]||'';
  return{serial:m.serial,model:m.model||'',alias:m.alias||'',customer:allCust().get(ckey(p.customer))?.name||p.customer||'',project:p.project,others:[...new Set(p.machines.filter(x=>x!==m).map(x=>x.model).filter(Boolean))].slice(0,20),files:docsOf(p.key).filter(f=>f.drive&&!['nameplate','logo','picture'].includes(f.section)&&(!f.serial||clean(f.serial)===clean(sn))).map(f=>({id:f.drive,title:f.name,mimeType:type(f.name),fileSize:String(f.size||0),own:!!f.serial}))}},
 key:n=>ckey(n),
 list:()=>({customers:[...allCust().values()].map(c=>c.name).sort(coll0.compare),machines:[...projects.values()].flatMap(p=>p.machines.map(m=>({project:p.project,customer:p.customer,serial:m.serial,model:m.model||''})))}),
 /* Saves the pictures of a report next to it, in the same folder of Service issue. Pictures that are there already are left alone. Returns how many are missing */
 async savePics(list,to,tell=()=>{}){const p=ownerOf(to.serial)||projects.get(clean(to.project));if(!p||!list.length)return 0;const by=admin?'':me,m=p.machines.find(m=>clean(m.serial)===clean(to.serial)),rep=files.find(x=>x.section==='report'&&x.rep===to.rep&&(x.by||'')===by),issue=rep?.issue||issueOf(p,m,to);let miss=0,n=0;
  for(const x of list){n++;if(files.some(f=>f.pid===x.pid&&f.rep===to.rep&&(f.by||'')===by))continue;tell(`Saving picture ${n} of ${list.length}…`);for(let i=0;busy&&i<60;i++)await nap(500);if(busy){miss++;continue}busy=true;
   try{const f=new File([await x.blob()],safe(x.name).slice(0,110)+'.jpg',{type:'image/jpeg'}),row={project:p.key,customer:'',serial:m?.serial||'',section:'picture',name:f.name,asset:'',rep:to.rep,pid:x.pid,menu:'issue',issue,at:ahead(0),ts:Date.now()};
    if(mcp){if(!cfgReady)throw Error('wait');Object.assign(row,await keepFile(row,f));row.thumb=await preview(f)}else{const a=await Promise.resolve(assets?.upload(f)).catch(()=>null);if(a)row.asset=a.id;else if(admin)throw Error('no')}
    const r=await put(()=>admin||row.asset?addFile(row):sendParts(row,f));if(!files.some(y=>y.id===r.id))files=[...files,{...row,id:r.id,...(admin?{}:{by:me})}]}catch{miss++}finally{busy=false}}
  touch();return miss},
 /* Files a finished report under its serial number, project or customer, like a normal upload. Returns the text to show */
 async save(f,to){if(blocked())throw Error(blocked());if(!ready||!cready||!db)throw Error(down||'The saved data is still loading. Please try again in a moment.');for(let i=0;busy&&i<60;i++)await nap(500);if(busy)throw Error('The app is saving something else. Please try again in a moment.');
  const p=ownerOf(to.serial)||projects.get(clean(to.project)),ck=ckey(to.customer);if(!p&&!ck)throw Error('Enter the customer name first.');
  if(files.some(x=>x.name===f.name&&x.section==='report'&&x.rep!==to.rep&&(p?x.project===p.key:x.customer===ck)))f=new File([f],f.name.replace(/\.pdf$/,` ${clock(Date.now()).replace(':','')}.pdf`),{type:f.type});
  const m=p?.machines.find(m=>clean(m.serial)===clean(to.serial)),row={project:p?.key||'',customer:p?'':ck,serial:m?.serial||'',section:'report',name:f.name.slice(0,200),asset:'',rep:to.rep,at:ahead(0),ts:Date.now(),...(p?{menu:'issue',issue:issueOf(p,m,to),pics:to.pics||[]}:{})},again=files.some(x=>x.rep===to.rep&&(x.by||'')===(admin?'':me));let kept=0;busy=true;
  try{if(mcp){if(!cfgReady)throw Error('The saved data is still loading. Please try again in a moment.');Object.assign(row,await keepFile(row,f))}else{const a=await Promise.resolve(assets?.upload(f)).catch(()=>null);if(a)row.asset=a.id;else if(admin)throw Error('Files cannot be saved here. Download the PDF instead.')}const r=await put(()=>admin||row.asset?addFile(row):sendParts(row,f));if(!files.some(x=>x.id===r.id))files=[...files,{...row,id:r.id,...(admin?{}:{by:me})}];if(admin&&again)kept=await dropOld()}
  catch(e){throw Error(NEED[e?.code]||'Not saved. '+why(e))}finally{busy=false}touch();
  const place=m?'serial number '+m.serial:p?'project '+p.project:'customer '+to.customer,swap=!again?'':kept?' The earlier PDF could not be moved to the Drive trash. Please check your Drive folder.':' It replaced the earlier PDF.';
  if(!admin)return`Saved under ${place}${row.issue?`, in Service issue, ${row.issue}`:''}. It goes to Google Drive when the admin opens the app.${again?' It then replaces the earlier PDF.':''}`;
  return`Saved under ${place}${row.issue?`, in Service issue, ${row.issue}`:''}${row.issue&&row.drive?', and in the same folder in Google Drive':row.drive?row.folder.endsWith('/Service report')?', and in Google Drive in the folder Service report':', and in Google Drive in '+row.folder:''}.${row.big?' It is too large for Google Drive, so it stays in the app only.':!row.drive?' It goes to the Service report folder when you connect to the database.':''}${swap}`}};

/* ---------- start ---------- */
const hot=self.claude?.hot;
hot?.snapshot?.(()=>({V:{...V},form:busy?null:form,cform:busy?null:cform,rep:self.QReport?.state()}));
const start=d=>{if(d?.V){Object.assign(V,d.V);form=d.form||null;cform=d.cform||null;self.QReport?.restore(d.rep);if(V.view==='import')V.view='home';mark(group(V.view))}draw()};
/* ---------- the browser's Back and Forward buttons ----------
   Every page, equipment dashboard and report step is one stop. Back goes to the stop before it and does not leave the app.
   On the first page, Back shows a note; only a second Back leaves. */
{const H=history,where=()=>({view:V.view,key:V.key||'',q:V.q||'',hk:V.hk,m:{...V.m},sn:V.sn&&{key:V.sn.key,serial:V.sn.serial},rep:V.view==='report'?self.QReport?.place():null});
 const kOf=w=>JSON.stringify([w.view,['project','customer'].includes(w.view)?w.key:'',w.view==='main'?[w.q,w.q?w.hk:'']:'',w.sn?.serial||'',w.rep?[w.rep.id,w.rep.step]:'']);
 let n=0,at='',old='',on=false,moving=false,skip=false,wait=0;
 const save=(w,how)=>{try{H[how]({qnav:n,w,old},'')}catch{}};
 const note=()=>{if(moving||wait)return;wait=setTimeout(()=>{wait=0;if(moving)return;const w=where(),k=kOf(w);if(!on){at=k;return}if(k===at)return save(w,'replaceState');
   /* Closing a dashboard is the same as going back */
   if(k===old&&!w.sn&&JSON.parse(at)[3]){skip=true;return H.back()}
   old=at;at=k;n++;save(w,'pushState')},0)};
 const tell=t=>{let e=$('q-navt');if(!e){e=document.createElement('p');e.id='q-navt';e.setAttribute('role','status');document.body.append(e)}e.textContent=t;e.classList.add('on');clearTimeout(e.tm);e.tm=setTimeout(()=>e.classList.remove('on'),3500)};
 /* Browsers only count a stop after the person has clicked or typed */
 const arm=e=>{if(on||e.altKey||e.metaKey||e.ctrlKey||['Alt','Meta','Control','Shift','BrowserBack'].includes(e.key)||e.button>2)return;const w=where();on=true;at=kOf(w);old='';if(!(H.state?.qstart))try{H.replaceState({qstart:1},'')}catch{}n=1;save(w,'pushState')};
 for(const t of['pointerdown','keydown'])addEventListener(t,arm,true);
 addEventListener('popstate',async e=>{const s=e.state;if(s?.qstart){skip=false;if(!on)return;on=false;return tell('This is the first page. Press Back again to leave the app.')}
  if(!s?.w)return;if(skip){skip=false;n=s.qnav;at=kOf(s.w);old=s.old||'';return}
  const stay=()=>{skip=true;H.go(n-s.qnav||1)},open=[...document.querySelectorAll('dialog[open]')].filter(x=>x!==box).pop();
  if(open){open.close();return stay()}
  if(innerWidth<=900&&app.classList.contains('open')&&s.qnav<n){QMenu.close();return stay()}
  if(busy){tell('The app is saving. Please wait a moment.');return stay()}
  moving=true;try{const w=s.w,c=where();if(V.view==='report'&&!w.sn&&await self.QReport.goTo(w.view==='report'?w.rep:c.rep)===false)return stay();
   on=true;n=s.qnav;old=s.old||'';if(V.sn&&w.sn?.serial!==V.sn.serial){V.sn=null;if(box.open)box.close()}
   if(w.view==='report'&&V.view!=='report')await self.QReport?.goTo(w.rep);
   if(w.view!==V.view||w.key!==V.key||w.view==='main'&&w.q!==V.q){const view=w.view==='form'&&!form||w.view==='import'&&!imp?'home':w.view==='cform'&&!cform?'chome':w.view;V.m={...w.m};setM();go(view,{key:w.key,q:w.q,hk:w.hk})}
   if(w.sn&&!V.sn)openPop(w.sn.key,w.sn.serial)}
  finally{moving=false;const w=where();at=kOf(w);save(w,'replaceState')}});
 self.QNav=note}
draw();if(hot?.ready)hot.ready(start);else if(hot?.data)start(hot.data);
(async()=>{
 const use=n=>Promise.resolve(self.claude?.use?.(n)).catch(()=>null);
 /* Nothing is read before this person is the admin or is approved */
 const who=await QAccess.ready;admin=who.admin;me=who.id||'';db=who.db;
 use('assets').then(a=>{assets=a||null;if(a)refresh()});
 /* Only the admin's window talks to Google Drive, because the folder is in the admin's Drive */
 if(admin)use('mcp').then(m=>{mcp=m||null;refresh();maybe();look();prune();setTimeout(pushSols,8000)});
 const slow=setTimeout(()=>{if(!ready){down='Saved projects cannot be reached yet. Check your connection; this page keeps trying.';refresh()}},15000);
 if(!db){clearTimeout(slow);down='Saved projects cannot be reached. Please reload the page.';return refresh()}
 const lost=e=>{clearTimeout(slow);ready=false;down='Saved projects cannot be loaded. '+why(e);refresh()};
 db.collection('projects').onSnapshot(s=>{base.p=new Map(s.docs.map(x=>[x.id,shape(x.id,x.data())]));rebuild();if(!s.metadata.fromCache){clearTimeout(slow);ready=true;down='';maybe()}refresh()},lost);
 db.collection('settings').onSnapshot(s=>{const c=s.docs.find(x=>x.id==='drive');if(!syncing&&c)cfg=structuredClone(c.data());const mn=s.docs.find(x=>x.id==='menus');if(mn||!s.metadata.fromCache)menuDirs=mn?{...mn.data().n}:{};const sl=s.docs.find(x=>x.id==='solutions');if(sl||!s.metadata.fromCache)sols=sl?structuredClone(sl.data().v||{}):{};const vt=s.docs.find(x=>x.id==='votes');if(vt||!s.metadata.fromCache)votes=vt?structuredClone(vt.data().v||{}):{};const dn=s.docs.find(x=>x.id==='dirs');if(dn||!s.metadata.fromCache)dirs=dn?{...dn.data().n}:{};const tr=s.docs.find(x=>x.id==='tree');const bn=s.docs.find(x=>x.id==='boxes');if(bn||!s.metadata.fromCache)boxNames=bn?{...bn.data().n}:{};if(!syncing&&tr)tree={...structuredClone(NOTREE),...structuredClone(tr.data())};const f=s.docs.find(x=>x.id==='pfiles');if(!syncing)pf=f?structuredClone(f.data()):{};if(!s.metadata.fromCache)pfReady=true;if(!s.metadata.fromCache&&!cfgReady){cfgReady=true;maybe();look()}refresh()},()=>{});
 db.collection('customers').onSnapshot(s=>{base.c=new Map(s.docs.map(x=>[x.id,cshape(x.id,x.data())]));rebuild();if(!s.metadata.fromCache)cready=true;maybe();refresh()},lost);
 /* While a scan links thousands of files, the page is brought up to date every few seconds, not after each file */
 let fs0=null,fT=0,fAt=0,off=null;const takeF=()=>{fT=0;fAt=Date.now();const s=fs0;base.f=s.docs.map(x=>({...x.data(),id:x.id}));rebuild();if(!s.metadata.fromCache)fready=true;maybe();prune();refresh()};
 const watchF=()=>{off=db.collection('files').onSnapshot(s=>{fs0=s;if(!scanning){clearTimeout(fT);return takeF()}if(!fT)fT=setTimeout(takeF,Math.max(0,6000-(Date.now()-fAt)))},()=>{})};
 pauseF=()=>{if(typeof off==='function'){try{off()}catch{}off=null}clearTimeout(fT);fT=0};flushF=()=>{base.f=files;if(!off)watchF();else if(fT){clearTimeout(fT);takeF()}};watchF();
 if(admin)QAccess.onMembers(ids=>{approvedNow=new Set(ids);watchInbox(ids)});
 else db.collection(`inbox/${me}/items`).onSnapshot(s=>{pend=s.docs.map(x=>x.data()).sort((a,b)=>(a.ts||0)-(b.ts||0));rebuild();refresh()},()=>{});
})();
}
