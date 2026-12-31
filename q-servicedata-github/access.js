/* Sign-in and access.
   A person is known by the Google account that signed in, so nobody can pretend to be someone else and no password is kept here.
   db requests/<id> {at,note}: a person asks for access. Only that person and the admin can write it.
   db members/<id> {status:'approved'|'refused',at,drive}: written by the admin only. drive: 'yes' = may view the Service report folder in Google Drive,
   'no' = sharing did not work, 'still' = access was removed here, but Google Drive still shares the folder.
   db inbox/<id>/items: what an approved person adds. Only that person and the admin can write there; the admin's window checks it and
   moves it into the shared data. The database lets only the admin write the shared data, so other people cannot delete or replace it. */
{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const use=n=>Promise.resolve(self.claude?.use?.(n)).catch(()=>null),OUT='q.signedout';
const out=v=>{try{if(v===undefined)return localStorage.getItem(OUT)==='1';v?localStorage.setItem(OUT,'1'):localStorage.removeItem(OUT)}catch{return false}};
let user=null,db=null,me={name:''},id=null,admin=false,allowed=false,opened=false,go;const ready=new Promise(r=>go=r);
const card=(title,text,extra='')=>{$('authCard').innerHTML=`<h2>${title}</h2><p class="sub">${text}</p>${extra}<div class="err" id="authErr" role="alert"></div>`};
const btn=(t,k,cls='pri')=>`<button type="button" class="btn ${cls}" data-auth="${k}">${t}</button>`;
function openApp(){allowed=true;go({user,db,id,admin});enter()}
function enter(){opened=true;out(false);$('login').classList.add('hide');$('app').classList.remove('hide');$('whoName').textContent=me.name||(admin?'Admin':'Member');$('av').textContent=(me.name||(admin?'A':'M'))[0].toUpperCase();$('usersBtn').classList.toggle('hide',!admin);$('whoRole').textContent=admin?'Admin':'Member';dispatchEvent(new Event('q-open'))}
function leave(){opened=false;$('app').classList.add('hide');const l=$('login');l.classList.remove('hide');l.style.animation='fade .4s';scrollTo(0,0)}
const askForm=()=>card('Request access',`You are signed in as ${esc(self.QMail())}. The admin must approve you before you can see the database.`,`<label for="reqNote">Your name and company</label><input class="in" id="reqNote" maxlength="120" value="${esc(me.name)}" autocomplete="name">${btn('Request access','ask')}<div class="swap"><button type="button" class="link" data-qout>Use another account</button></div>`);
const waiting=()=>card('Waiting for approval','Your request was sent. This page opens by itself when the admin approves you.','<div class="wait" aria-hidden="true"><i></i><i></i><i></i></div><button type="button" class="link" data-qout>Use another account</button>');
async function ask(){const note=$('reqNote').value.trim();if(!note)return void($('authErr').textContent='Enter your name and company.');const b=document.querySelector('[data-auth=ask]');b.disabled=true;
 try{await db.doc('requests/'+id).set({at:new Date().toISOString(),note,name:String(me.name||'').slice(0,200),email:self.QMail()});waiting()}catch(e){b.disabled=false;$('authErr').textContent='The request was not sent. Please try again, or contact the admin.'}}
document.addEventListener('click',e=>{const k=e.target.closest?.('[data-auth]')?.dataset.auth;if(k==='in')allowed?enter():0;else if(k==='ask')ask();if(e.target.closest?.('#outBtn'))self.QSignOut();if(e.target.closest?.('#usersBtn'))users()});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='reqNote')ask()});
(async()=>{
 const slow=0;
 user=await use('user');admin=!!(await user?.isOwner?.());me=await user?.me?.()||me;id=me.id||await user?.id?.()||null;
 if(admin){clearTimeout(slow);db=await use('db');openApp();if(db)watch();return}
 db=user?await use('db'):null;clearTimeout(slow);
 if(!user||!db)return card('The database cannot be reached','Please reload the page.');
 if(!id)return;
 let last='';db.doc('members/'+id).onSnapshot(async s=>{const st=s.exists?s.data().status:'none';if(st===last)return;last=st;
  if(st==='approved')return openApp();
  if(allowed)return location.reload();
  if(st==='refused')return card('No access','The admin has not given you access to this database. Please contact the admin if this is a mistake.','<button type="button" class="link" data-qout>Use another account</button>');
  const r=await db.doc('requests/'+id).get().catch(()=>null);if(last!=='none')return;r?.exists?waiting():askForm()},()=>card('No access yet','Please reload the page. If this message stays, contact the admin.','<button type="button" class="link" data-qout>Use another account</button>'))
})();
/* ---------- the admin's list of users ---------- */
let req=new Map(),mem=new Map(),dlg;const subs=new Set();
function watch(){db.collection('requests').onSnapshot(s=>{req=new Map(s.docs.map(x=>[x.id,x.data()]));badge()},()=>{});db.collection('members').onSnapshot(s=>{mem=new Map(s.docs.map(x=>[x.id,x.data()]));badge();subs.forEach(f=>f(approved()))},()=>{})}
const approved=()=>[...mem].filter(([,m])=>m.status==='approved').map(([k])=>k),pending=()=>[...req.keys()].filter(k=>!mem.has(k));
function badge(){const n=pending().length,b=$('usersBtn');for(const e of[b.querySelector('.nbad'),$('q-gearn')]){e.textContent=n;e.classList.toggle('hide',!n)}$('q-gear').setAttribute('aria-label',n?`Settings, ${n} waiting for approval`:'Settings');b.setAttribute('aria-label',n?`Users, ${n} waiting for approval`:'Users');if(dlg?.open)paint()}
/* Approving a person also shares the Service report folder in Google Drive with that person's Google address */
const FOLDER='https://drive.google.com/drive/folders/1noxd_oSyR4OKq6Hs6Nvil4hV7F-RXR1c',whyNo=new Map(),link=t=>`<a href="${FOLDER}" target="_blank" rel="noopener">${t}</a>`;
async function shareFolder(k){let drive='yes';try{const p=(await user.profiles([k]))?.[k];if(!p?.email)throw Error('The email address of this person is missing.');await self.QData.share(p.email);whyNo.delete(k)}catch(e){drive='no';whyNo.set(k,e?.message||'Google Drive did not allow it.')}await db.doc('members/'+k).update({drive})}
async function stopFolder(k){try{const p=(await user.profiles([k]))?.[k];if(!p?.email)return;await self.QData.unshare(p.email);await db.doc('members/'+k).update({drive:''})}catch{}}
const folderLine=(k,st)=>{const d=mem.get(k)?.drive;return st==='approved'?d==='yes'?'<span>Can view the Service report folder in Google Drive</span>':d==='no'?`<span class="ubad">The Drive folder is not shared yet. ${esc(whyNo.get(k)||'')} Open the ${link('Service report folder')}, press Share and add this person’s Google address.</span>`:'<span>Drive folder: not shared yet</span>':d==='still'?`<span class="ubad">Google Drive still shares the folder with this person. Open the ${link('Service report folder')}, press Share and remove them.</span>`:''};
async function paint(){
 const ids=[...new Set([...req.keys(),...mem.keys()])],ps=await user?.profiles?.(ids).catch?.(()=>({}))||{};
 const row=k=>{const st=mem.get(k)?.status,n=ps[k]?.name,note=req.get(k)?.note;return`<li><div><b>${esc(n||note||'Unknown person')}</b>${n&&note&&note!==n?`<span>${esc(note)}</span>`:''}${ps[k]?.email?`<span>${esc(ps[k].email)}</span>`:''}${req.get(k)?.at?`<span>Requested ${new Date(req.get(k).at).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</span>`:''}${folderLine(k,st)}</div><div class="q-row">${st==='approved'?'':`<button type="button" class="q-btn red" data-u="approved" data-id="${esc(k)}">Approve</button>`}${st==='refused'?'':`<button type="button" class="q-btn" data-u="refused" data-id="${esc(k)}">${st?'Remove access':'Refuse'}</button>`}${st==='approved'&&mem.get(k)?.drive!=='yes'?`<button type="button" class="q-btn" data-ud="share" data-id="${esc(k)}">Share folder</button><button type="button" class="q-btn" data-ud="yes" data-id="${esc(k)}">I shared it myself</button>`:''}${st!=='approved'&&mem.get(k)?.drive==='still'?`<button type="button" class="q-btn" data-ud="" data-id="${esc(k)}">I stopped sharing</button>`:''}</div></li>`};
 const sec=(t,v,none)=>`<h3>${t} (${v.length})</h3>${v.length?`<ul class="ulist">${v.map(row).join('')}</ul>`:`<p>${none}</p>`}`;
 dlg.innerHTML=`<div class="q-dh"><h2 id="q-users-t">Users</h2><button type="button" class="q-btn" data-x autofocus>Close</button></div><p>Approve also lets the person view and download the PDFs in your ${link('Service report folder')} in Google Drive.</p>${sec('Waiting for approval',pending(),'Nobody is waiting.')}${sec('Can use the app',approved(),'Only you.')}${sec('No access',[...mem].filter(([,m])=>m.status!=='approved').map(([k])=>k),'None.')}<p id="q-users-m" role="status"></p><p>To invite a person, send the link of this website. The person signs in with Google and requests access, then you approve it here. Always check the email address before you approve. Approved people can search, add and upload. Only you can delete or change saved data.</p>`}
function users(){if(!dlg){dlg=document.createElement('dialog');dlg.id='q-users';dlg.setAttribute('aria-labelledby','q-users-t');document.body.append(dlg);
  dlg.addEventListener('click',async e=>{if(e.target===dlg||e.target.closest('[data-x]'))return dlg.close();const b=e.target.closest('[data-u],[data-ud]');if(!b)return;b.disabled=true;const k=b.dataset.id,to=b.dataset.u,old=mem.get(k)?.drive||'';try{if(to==null){if(b.dataset.ud==='share')await shareFolder(k);else await db.doc('members/'+k).update({drive:b.dataset.ud});return}await db.doc('members/'+k).set({status:to,at:new Date().toISOString(),drive:to==='approved'?old==='still'?'yes':old:old==='yes'?'still':old==='still'?old:''});if(to!=='approved'&&['yes','still'].includes(old))await stopFolder(k);if(to==='approved'&&!['yes','still'].includes(old))await shareFolder(k)}catch(x){b.disabled=false;$('q-users-m').textContent='Not saved. '+(x?.message||'Please try again.')}})}
 paint();dlg.showModal()}
self.QAccess={ready,onMembers:f=>{subs.add(f);f(approved())}};
}
