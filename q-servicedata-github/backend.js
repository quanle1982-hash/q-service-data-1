/* Login, database, file store and Google Drive for the website version.
   Login: Google, through Firebase. Database: Cloud Firestore; firestore.rules decides who may read and write.
   Google Drive: only the admin connects it, and the browser talks to Google directly. No password is ever seen or kept here. */
{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),C=self.Q_CONFIG||{},setUp=C.firebase&&Object.values(C.firebase).every(v=>v&&!/PASTE_HERE/.test(v)),F=self.FB,nap=t=>new Promise(r=>setTimeout(r,t));
const card=(h,t,x='')=>{const c=$('authCard');if(c)c.innerHTML=`<h2>${h}</h2><p class="sub">${t}</p>${x}<div class="err" id="authErr" role="alert"></div>`};
const dom=f=>document.readyState==='loading'?addEventListener('DOMContentLoaded',f):f();
const say=t=>{const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(say.t);say.t=setTimeout(()=>e.classList.remove('on'),5000)};
let auth=null,fs=null,me=null,isAdmin=false,inn;const signedIn=new Promise(r=>inn=r);
const popupText=e=>({'auth/popup-blocked':'The browser blocked the Google window. Allow pop-ups for this page, then try again.','auth/popup-closed-by-user':'The Google window was closed. Please try again.','auth/cancelled-popup-request':'','auth/unauthorized-domain':'This web address is not allowed yet. In Firebase, open Authentication, Settings, Authorized domains, and add '+location.hostname+'.','auth/operation-not-allowed':'Google login is not turned on yet. In Firebase, open Authentication, Sign-in method, and turn on Google.','auth/user-mismatch':'Please choose the same Google account: '+(me?.email||''),'auth/network-request-failed':'There is no internet connection.'})[e?.code]??('Google login did not work. '+(e?.message||''));
/* ---------- login ---------- */
const loginCard=()=>card('Sign in','Use your Google account. New users need approval from the admin.','<button type="button" class="btn ghost" data-qlogin><span class="g" aria-hidden="true">G</span>Sign in with Google</button>');
if(!setUp||!F)dom(()=>card('Setup is not finished','Open the file config.js in your GitHub repository and paste the values from Firebase. The steps are in README.md.'));
else{
 const app=F.initializeApp(C.firebase);auth=F.getAuth(app);
 fs=F.initializeFirestore(app,{ignoreUndefinedProperties:true,localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})});
 let first=true;F.onAuthStateChanged(auth,u=>{if(!first&&(u?.uid||'')!==(me?.uid||''))return location.reload();first=false;me=u;if(!u){first=true;return dom(loginCard)}isAdmin=!!u.emailVerified&&String(u.email||'').toLowerCase()===String(C.admin||'').toLowerCase();first=false;inn(u);if(isAdmin)dom(pill)});
}
self.QSignOut=async()=>{drop();try{await F.signOut(auth)}finally{location.reload()}};
document.addEventListener('click',async e=>{const b=e.target.closest?.('[data-qlogin],[data-qout],[data-qdrive]');if(!b)return;if(b.matches('[data-qout]'))return self.QSignOut();if(b.matches('[data-qdrive]'))return connect(b);
 b.disabled=true;try{const p=new F.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await F.signInWithPopup(auth,p)}catch(x){b.disabled=false;const m=$('authErr');if(m)m.textContent=popupText(x)}});
/* ---------- database: the same calls as before, on top of Firestore ---------- */
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const err=e=>{const c=e?.code||'';if(c==='resource-exhausted')return{code:'resource_exhausted',message:'The free daily limit of the database is reached, or it is busy. Try again later.'};if(c==='unavailable'||c==='deadline-exceeded'||c==='aborted')return{code:'resource_exhausted',message:'The database is busy.'};if(c==='permission-denied')return{code:'invalid_argument',message:'You do not have permission for this.'};if(c==='not-found')return{code:'not_found',message:'This record no longer exists.'};return{code:c||'error',message:e?.message||'Please try again.'}};
const ok=async p=>{try{return await p}catch(e){throw err(e)}};
const parts=p=>p.split('/'),ref=p=>F.doc(fs,...parts(p)),col=p=>F.collection(fs,...parts(p)),snap=(id,d,cache)=>({id,exists:d!==undefined,data:()=>d,metadata:{fromCache:!!cache}});
/* update() joins the new fields into the saved ones at every level */
const leaves=(o,at=[],out=[])=>{for(const k in o){const v=o[k],p=[...at,k];if(plain(v)&&v.__delete__===true)out.push(new F.FieldPath(...p),F.deleteField());else if(plain(v)){if(Object.keys(v).length)leaves(v,p,out)}else if(v!==undefined)out.push(new F.FieldPath(...p),v)}return out};
/* The list of documents can hold thousands of rows. They are kept in 64 larger records, so that opening the app costs 64 reads and not thousands */
const SH=64,shard=id=>{let h=0;for(let i=0;i<id.length;i++)h=h*31+id.charCodeAt(i)>>>0;return's'+h%SH};
const Fl={rows:new Map(),by:new Map(),q:new Map(),t:0,busy:null,subs:new Set(),off:null,cache:true,ready:false,wait:[]};
const fsnap=()=>({docs:[...Fl.rows].map(([id,d])=>snap(id,d)),metadata:{fromCache:Fl.cache}});
const ftell=()=>{if(Fl.told)return;Fl.told=setTimeout(()=>{Fl.told=0;const s=fsnap();for(const x of Fl.subs)x.f(s)},self.QBulk?1500:30)};
const fput=(id,json)=>{if(json==null)Fl.rows.delete(id);else try{Fl.rows.set(id,Object.freeze(JSON.parse(json)))}catch{}};
function fwatch(){if(Fl.off)return;Fl.off=F.onSnapshot(F.collection(fs,'filesets'),{includeMetadataChanges:true},s=>{for(const c of s.docChanges()){const sh=c.doc.id,was=Fl.by.get(sh)||{},now=c.type==='removed'?{}:c.doc.data().f||{};for(const id in was)if(!(id in now)&&!Fl.q.has(id))fput(id,null);for(const id in now)if(now[id]!==was[id]&&!Fl.q.has(id))fput(id,now[id]);Fl.by.set(sh,now)}
  const was=Fl.cache,r=Fl.ready;Fl.cache=s.metadata.fromCache;Fl.ready=true;Fl.wait.splice(0).forEach(f=>f());if(!r||was!==Fl.cache||s.docChanges().length)ftell()},e=>{Fl.off=null;for(const x of Fl.subs)x.e?.(err(e))})}
const fready=()=>{fwatch();return Fl.ready&&!Fl.cache?Promise.resolve():new Promise(r=>{const t=()=>Fl.ready&&!Fl.cache?r():Fl.wait.push(t);t()})};
async function fflush(){while(Fl.busy)await Fl.busy;if(!Fl.q.size)return;clearTimeout(Fl.t);Fl.t=0;const q=[...Fl.q],by=new Map();for(const[id,j]of q){const s=shard(id);if(!by.has(s))by.set(s,{});by.get(s)[id]=j==null?F.deleteField():j}
 Fl.busy=(async()=>{for(let i=0;;i++)try{await Promise.all([...by].map(([s,f])=>F.setDoc(F.doc(fs,'filesets',s),{f},{merge:true})));break}catch(e){if(i>=6||err(e).code!=='resource_exhausted')throw err(e);await nap(2000*(i+1))}for(const[id,j]of q)if(Fl.q.get(id)===j)Fl.q.delete(id)})();
 try{await Fl.busy}finally{Fl.busy=null}}
let fwait=null;
function fwrite(id,d){const j=d===undefined?null:JSON.stringify(d);Fl.q.set(id,j);fput(id,j);ftell();
 /* During a scan the rows are saved together every 8 seconds */
 if(self.QBulk){if(!Fl.t)Fl.t=setTimeout(()=>{Fl.t=0;fflush().catch(e=>{self.QBulkErr=e})},8000);if(self.QBulkErr){const e=self.QBulkErr;self.QBulkErr=null;return Promise.reject(e)}return Promise.resolve()}
 return fwait??=nap(120).then(()=>{fwait=null;return fflush()})}
self.QFlush=()=>fflush();addEventListener('beforeunload',e=>{if(Fl.q.size){fflush().catch(()=>{});e.preventDefault()}});
const deep=(a,b)=>{a=a&&typeof a==='object'?{...a}:{};for(const k in b)if(plain(b[k])&&b[k].__delete__===true)delete a[k];else a[k]=plain(b[k])&&plain(a[k])?deep(a[k],b[k]):b[k];return a};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const fdoc=id=>({id,get:async()=>{await fready();return snap(id,Fl.rows.get(id))},set:async v=>{await fready();return fwrite(id,structuredClone(v))},update:async v=>{await fready();if(!Fl.rows.has(id))throw{code:'not_found',message:'This document is no longer in the list.'};return fwrite(id,deep(Fl.rows.get(id),v))},delete:async()=>{await fready();return Fl.rows.has(id)||Fl.q.has(id)?fwrite(id,undefined):undefined},onSnapshot:f=>{const x={f:()=>f(snap(id,Fl.rows.get(id)))};Fl.subs.add(x);fwatch();if(Fl.ready)x.f();return()=>Fl.subs.delete(x)}});
const doc=p=>{if(parts(p)[0]==='files')return fdoc(parts(p)[1]);return{id:parts(p).pop(),
 get:()=>ok(F.getDoc(ref(p)).then(s=>snap(s.id,s.exists()?s.data():undefined))),
 set:async v=>{if(p==='settings/drive'&&!self.QBulk)await fflush();return ok(F.setDoc(ref(p),v))},
 update:v=>{const a=leaves(v);return a.length?ok(F.updateDoc(ref(p),...a)):Promise.resolve()},
 delete:()=>ok(F.deleteDoc(ref(p))),
 onSnapshot:(f,e)=>F.onSnapshot(ref(p),{includeMetadataChanges:false},s=>f(snap(s.id,s.exists()?s.data():undefined,s.metadata.fromCache)),x=>e?.(err(x))),
 acquire:({holder,ttlMs=60000})=>lock(p,holder,ttlMs)}};
/* Only one window syncs with Google Drive. The lock is renewed in the database at most every 40 seconds */
const held=new Map();
async function lock(p,holder,ttl){const h=held.get(p);if(h&&h.holder===holder&&Date.now()-h.at<Math.min(40000,ttl/2))return{acquired:true};
 return ok(F.runTransaction(fs,async t=>{const s=await t.get(ref(p)),d=s.exists()?s.data():null,now=Date.now();if(d&&d.holder!==holder&&d.until>now)return{acquired:false};t.set(ref(p),{holder,until:now+ttl});return{acquired:true}})).then(r=>{r.acquired?held.set(p,{holder,at:Date.now()}):held.delete(p);return r})}
const db={doc,collection:c=>c==='files'?{add:async v=>{const id=uid();await fdoc(id).set(v);return{id}},get:async()=>{await fready();return fsnap()},onSnapshot:(f,e)=>{const x={f,e};Fl.subs.add(x);fwatch();if(Fl.ready)setTimeout(()=>Fl.subs.has(x)&&f(fsnap()),0);return()=>Fl.subs.delete(x)}}:{
 add:v=>ok(F.addDoc(col(c),v).then(r=>({id:r.id}))),get:()=>ok(F.getDocs(col(c)).then(s=>({docs:s.docs.map(x=>snap(x.id,x.data()))}))),
 onSnapshot:(f,e)=>{let was=null;return F.onSnapshot(col(c),{includeMetadataChanges:true},s=>{if(was===s.metadata.fromCache&&!s.docChanges().length)return;was=s.metadata.fromCache;f({docs:s.docs.map(x=>snap(x.id,x.data(),was)),metadata:{fromCache:was}})},x=>e?.(err(x)))}}};
/* ---------- files kept in the app (logos, previews): stored in the database in parts of 700 KB ---------- */
const PART=700*1024,U=new Map(),busyU=new Map(),EMPTY='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#qb-';
const safeType=t=>/^(image\/(png|jpe?g|gif|webp|bmp)|application\/pdf|text\/plain|audio\/|video\/)/.test(t)?t:'application/octet-stream';
/* draft: a picture of a service report that is still being written. The person who added it may delete it again (see firestore.rules) */
const assets={upload:async(f,o)=>{const own=o?.draft?{by:me.uid,kind:'draft'}:{by:me.uid};const id=uid(),b=new Uint8Array(await f.arrayBuffer()),n=Math.max(1,Math.ceil(b.length/PART));for(let i=0;i<n;i++)await ok(F.setDoc(F.doc(fs,'blobs',id,'parts',String(i)),{...own,d:F.Bytes.fromUint8Array(b.slice(i*PART,(i+1)*PART))}));await ok(F.setDoc(F.doc(fs,'blobs',id),{...own,type:f.type||'',size:b.length,n}));U.set(id,URL.createObjectURL(new Blob([b],{type:safeType(f.type||'')})));return{id}},
 delete:async id=>{const s=await ok(F.getDoc(F.doc(fs,'blobs',id)));if(s.exists())for(let i=0;i<s.data().n;i++)await ok(F.deleteDoc(F.doc(fs,'blobs',id,'parts',String(i))));await ok(F.deleteDoc(F.doc(fs,'blobs',id)))}};
const got=async r=>{try{const s=await F.getDocFromCache(r);if(s.exists())return s}catch{}return F.getDoc(r)};
const load=id=>{if(U.has(id))return Promise.resolve(U.get(id));if(!busyU.has(id))busyU.set(id,(async()=>{const h=await got(F.doc(fs,'blobs',id));if(!h.exists())throw{code:'not_found',message:'This file is no longer in the app.'};const a=[];for(let i=0;i<h.data().n;i++){const s=await got(F.doc(fs,'blobs',id,'parts',String(i)));if(!s.exists())throw{code:'not_found',message:'This file is not complete.'};a.push(s.data().d.toUint8Array())}const u=URL.createObjectURL(new Blob(a,{type:safeType(h.data().type)}));U.set(id,u);return u})().finally(()=>busyU.delete(id)));return busyU.get(id)};
self.QStore={load,url:id=>{if(U.has(id))return U.get(id);load(id).then(u=>document.querySelectorAll('img').forEach(i=>{if(i.getAttribute('src')===EMPTY+id)i.src=u})).catch(()=>{});return EMPTY+id},link:id=>'#qb-'+encodeURIComponent(id)};
document.addEventListener('click',async e=>{const a=e.target.closest?.('a[href^="#qb-"]');if(!a)return;e.preventDefault();const id=decodeURIComponent(a.getAttribute('href').slice(4)),name=a.textContent.trim()||'file',show=/\.(pdf|png|jpe?g|gif|webp|bmp|txt)$/i.test(name)||!!a.querySelector('img'),w=show?open('about:blank','_blank'):null;try{const u=await load(id);if(w)w.location=u;else{const x=document.createElement('a');x.href=u;x.download=name;x.click()}}catch(x){w?.close();say(x?.message||'The file could not be opened.')}},true);
/* ---------- Google Drive ---------- */
const TK='q.drive',SCOPE='https://www.googleapis.com/auth/drive',FOLDER='application/vnd.google-apps.folder',FIELDS='id,name,mimeType,parents,createdTime,modifiedTime,webViewLink,trashed,size,appProperties,capabilities(canEdit,canAddChildren,canTrash)';
let token=(()=>{try{const t=JSON.parse(sessionStorage.getItem(TK));return t&&t.until>Date.now()+6e4?t:null}catch{return null}})(),live;const linked=new Promise(r=>live=r);
const drop=()=>{token=null;try{sessionStorage.removeItem(TK)}catch{}};
function pill(){let b=$('q-gdrive');if(!b){b=document.createElement('button');b.id='q-gdrive';b.type='button';b.className='btn';b.dataset.qdrive='';b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:60;background:var(--btn);color:#fff;box-shadow:0 10px 30px -8px #0008';b.textContent='Connect to database';document.body.append(b)}const good=token&&token.uid===me?.uid&&token.until>Date.now();b.hidden=good;b.classList.toggle('hide',!!good);if(good){live(mc);clearTimeout(pill.t);pill.t=setTimeout(()=>{drop();pill()},token.until-Date.now())}}
async function connect(b){b.disabled=true;const again=pill.used;try{const p=new F.GoogleAuthProvider();p.addScope(SCOPE);p.setCustomParameters({login_hint:me.email});const r=await F.reauthenticateWithPopup(me,p),c=F.GoogleAuthProvider.credentialFromResult(r);if(!c?.accessToken)throw Error('Google did not allow Google Drive.');
  const t=await fetch('https://www.googleapis.com/drive/v3/about?fields=user',{headers:{Authorization:'Bearer '+c.accessToken}});if(!t.ok){const j=await t.json().catch(()=>({})),m=j.error?.message||'';throw Error(/has not been used|disabled/i.test(m)?'The Google Drive API is not turned on yet. See README.md, step 3.':/insufficient|scope/i.test(m)?'Tick the Google Drive box in the Google window, then try again.':m||'Google Drive did not answer.')}
  token={v:c.accessToken,until:Date.now()+55*6e4,uid:me.uid};try{sessionStorage.setItem(TK,JSON.stringify(token))}catch{}say('The database is connected.');if(again)return setTimeout(()=>location.reload(),600);pill.used=true;pill()}catch(e){say(e?.code?popupText(e):e?.message||'The database was not connected.')}finally{b.disabled=false}}
const bad=(code,message)=>Object.assign(Error(message),{code});
async function call(url,o={}){if(!token||token.until<Date.now()){drop();pill.used=true;pill();throw bad('needs_reauth','The database is not connected.')}let r;try{r=await fetch(url,{...o,headers:{Authorization:'Bearer '+token.v,...(o.headers||{})}})}catch{throw bad('server_unavailable','Google Drive did not answer.')}
 if(r.ok)return r;const j=await r.json().catch(()=>({})),why=j.error?.errors?.[0]?.reason||'',m=j.error?.message||'Google Drive refused this.';if(r.status===401){drop();pill.used=true;pill();throw bad('needs_reauth',m)}if(r.status===429||/rateLimit/i.test(why))throw bad('rate_limited',m);if(r.status>=500)throw bad('server_unavailable',m);throw bad('tool_error',m)}
const API='https://www.googleapis.com/drive/v3/files',UP='https://www.googleapis.com/upload/drive/v3/files',ALL='supportsAllDrives=true';
const out=f=>({mine:f.appProperties?.qservicedata==='1',id:f.id,title:f.name,mimeType:f.mimeType,parentId:f.parents?.[0]||'',createdTime:f.createdTime,modifiedTime:f.modifiedTime,viewUrl:f.webViewLink||'',trashed:!!f.trashed,fileSize:f.size,capabilities:f.capabilities||{}});
let rootReal='';const realId=async id=>id!=='root'?id:rootReal||(rootReal=(await(await call(`${API}/root?fields=id`)).json()).id);
const list=async(q,size,page,order)=>(await call(`${API}?${new URLSearchParams({q,pageSize:size,fields:`nextPageToken,files(${FIELDS})`,supportsAllDrives:'true',includeItemsFromAllDrives:'true',...(order?{orderBy:order}:{}),...(page?{pageToken:page}:{})})}`)).json();
/* Google cannot search "everything below this folder", so the app reads all folder names once and works it out */
const fold=new Map();let foldAll=0;
async function readFolders(){fold.clear();let p='';do{const r=await list(`mimeType='${FOLDER}' and trashed=false`,1000,p);for(const f of r.files||[])fold.set(f.id,out(f));p=r.nextPageToken||''}while(p);foldAll=Date.now()}
const under=(id,root)=>{for(let n=0;id&&n<40;n++){if(id===root)return true;id=fold.get(id)?.parentId}return false};
const tools={
 async search_files(a){const q=a.query,anc=/'([^']+)' in ancestors/.exec(q)?.[1],since=/createdTime > '([^']+)'/.exec(q)?.[1],isF=/mimeType = '/.test(q),notF=/mimeType != '/.test(q),ti=/title = '((?:[^'\\]|\\.)*)'/.exec(q)?.[1],pa=/parentId = '([^']+)'/.exec(q)?.[1],ft=/fullText contains '((?:[^'\\]|\\.)*)'/.exec(q)?.[1],w=['trashed=false'];if(ft!=null)w.push(`fullText contains '${ft}'`);if(isF)w.push(`mimeType='${FOLDER}'`);if(notF)w.push(`mimeType!='${FOLDER}'`);if(ti!=null)w.push(`name='${ti}'`);if(pa)w.push(`'${await realId(pa)}' in parents`);if(since)w.push(`(createdTime>'${since}' or modifiedTime>'${since}')`);
  if(!anc){const r=await list(w.join(' and '),Math.min(a.pageSize||100,1000),a.pageToken);return{files:(r.files||[]).map(out),...(r.nextPageToken?{nextPageToken:r.nextPageToken}:{})}}
  const root=await realId(anc);if(isF&&!since){await readFolders();return{files:[...fold.values()].filter(f=>f.id!==root&&under(f.parentId,root))}}
  if(!foldAll||ft!=null&&Date.now()-foldAll>36e5)await readFolders();if(ft!=null){const r=await list(w.join(' and '),200,'');return{files:(r.files||[]).map(out).filter(f=>under(f.parentId,root)).slice(0,a.pageSize||20)}}const r=await list(w.join(' and '),1000,a.pageToken),fs=(r.files||[]).map(out);if(isF)for(const f of fs)fold.set(f.id,f);return{files:fs.filter(f=>under(f.parentId,root)),...(r.nextPageToken?{nextPageToken:r.nextPageToken}:{})}},
 async get_file_metadata(a){return out(await(await call(`${API}/${encodeURIComponent(a.fileId)}?${ALL}&fields=${encodeURIComponent(FIELDS)}`)).json())},
 async create_file(a){const meta={name:a.title,mimeType:a.contentMimeType,appProperties:{qservicedata:'1'},...(a.parentId?{parents:[a.parentId]}:{})},fields='fields='+encodeURIComponent(FIELDS),J={'Content-Type':'application/json; charset=UTF-8'};
  if(a.base64Content==null){const f=out(await(await call(`${API}?${ALL}&${fields}`,{method:'POST',headers:J,body:JSON.stringify(meta)})).json());if(foldAll)fold.set(f.id,f);return f}
  const body=a.base64Content.$file?a.base64Content.$file.data:new Blob([Uint8Array.from(atob(a.base64Content),c=>c.charCodeAt(0))],{type:a.contentMimeType});
  const s=await call(`${UP}?uploadType=resumable&${ALL}&${fields}`,{method:'POST',headers:{...J,'X-Upload-Content-Type':a.contentMimeType||'application/octet-stream'},body:JSON.stringify(meta)}),to=s.headers.get('Location');if(!to)throw bad('tool_error','Google Drive did not accept the upload.');return out(await(await call(to,{method:'PUT',body})).json())},
 async download_file_content(a){const b=await(await call(`${API}/${encodeURIComponent(a.fileId)}?alt=media&${ALL}`)).blob(),d=await new Promise((y,n)=>{const r=new FileReader();r.onload=()=>y(String(r.result).split(',')[1]||'');r.onerror=n;r.readAsDataURL(b)});return{raw:{content:[{type:'resource',resource:{blob:d}}]}}},
 /* Used only to give a customer folder its new name */
 async update_file(a){const f=out(await(await call(`${API}/${encodeURIComponent(a.fileId)}?${ALL}&fields=${encodeURIComponent(FIELDS)}`,{method:'PATCH',headers:{'Content-Type':'application/json; charset=UTF-8'},body:JSON.stringify({name:a.title})})).json());if(fold.has(f.id))fold.set(f.id,f);return f},
 /* Lets one person view a folder, or stops that */
 async share_file(a){await call(`${API}/${encodeURIComponent(a.fileId)}/permissions?${ALL}&sendNotificationEmail=false`,{method:'POST',headers:{'Content-Type':'application/json; charset=UTF-8'},body:JSON.stringify({type:'user',role:'reader',emailAddress:a.emailAddress})});return{}},
 async unshare_file(a){const u=`${API}/${encodeURIComponent(a.fileId)}/permissions`,r=await(await call(`${u}?${ALL}&pageSize=100&fields=permissions(id,emailAddress,role)`)).json();for(const p of r.permissions||[])if(p.role!=='owner'&&String(p.emailAddress||'').toLowerCase()===a.emailAddress.toLowerCase())await call(`${u}/${encodeURIComponent(p.id)}?${ALL}`,{method:'DELETE'});return{}},
 /* The app moves only files to the bin that it made itself. Your own files stay */
 async trash_file(a){const u=`${API}/${encodeURIComponent(a.fileId)}?${ALL}`,f=await(await call(u+'&fields=appProperties')).json();if(f.appProperties?.qservicedata!=='1')throw bad('tool_error','This file was not made by the app, so it stays in Google Drive.');await call(u,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{"trashed":true}'});return{}}};
const mc={listTools:async()=>({fileArgs:true}),callTool:async(s,t,a)=>{const r=await tools[t](a);return r.raw||{payload:r}}};
/* ---------- what the app asks for ---------- */
const user={isOwner:async()=>isAdmin,id:async()=>me.uid,me:async()=>({id:me.uid,name:me.displayName||me.email||'',email:me.email||''}),profiles:async ids=>{const s=await db.collection('requests').get(),by=new Map(s.docs.map(x=>[x.id,x.data()]));return Object.fromEntries(ids.filter(i=>by.has(i)).map(i=>[i,{name:by.get(i).name,email:by.get(i).email}]))}};
const down=(name,data,type)=>{const a=document.createElement('a'),u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4)};
self.QMail=()=>me?.email||'';
self.claude={use:async k=>{await signedIn;if(k==='mcp')return isAdmin?linked:null;return{db,assets,user,downloads:{save:async o=>down(o.filename,o.data)}}[k]||null}};
/* ---------- backup and restore, admin only ---------- */
async function backup(){say('Making the backup…');try{const docs={};for(const c of['projects','customers','settings','files'])for(const x of(await db.collection(c).get()).docs)if(c!=='settings'||x.id!=='lock')docs[c+'/'+x.id]=x.data();down(`Q-Servicedata backup ${new Date().toLocaleDateString('sv')}.json`,new Blob([JSON.stringify({app:'q-servicedata',version:1,docs,files:{}})],{type:'application/json'}));say('Backup saved to your Downloads folder.')}catch(e){say('The backup was not made. '+(e?.message||''))}}
/* Data from the Claude app: what is missing here is added. Nothing that is already filled in here is changed, and documents are left alone */
async function fillIn(v){
 if(!confirm(`Add the data from the Claude app? It has ${v.filter(([k])=>k.startsWith('projects/')).length} projects and ${v.filter(([k])=>k.startsWith('customers/')).length} customers. Only missing information is added. What is already filled in here stays.`))return;
 say('Comparing with the data here…');const all=async c=>new Map((await db.collection(c).get()).docs.map(d=>[c+'/'+d.id,d.data()])),P=await all('projects'),C=await all('customers'),out=[],cnt={p:0,e:0,f:0,c:0,s:0},has=x=>Array.isArray(x)?x.length>0:String(x??'').trim()!=='';
 const where=new Map();for(const[k,d]of P)for(const[s,m]of Object.entries(d.machines||{}))if(m&&!m.removed)where.set(s,k);const inFile=new Map();for(const[k,d]of v)if(k.startsWith('projects/'))for(const[s,m]of Object.entries(d.machines||{}))if(m&&!m.removed)inFile.set(s,k);
 const fill=(o,n,skip=[])=>{let ch=0;for(const f in n)if(!skip.includes(f)&&has(n[f])&&!has(o[f])){o[f]=n[f];ch++}return ch};
 for(const[k,n]of v.filter(x=>x[0].startsWith('projects/'))){const old=P.get(k),o=old?structuredClone(old):{project:n.project||k.slice(9),customer:'',created:n.created||'',machines:{}};o.machines??={};let ch=old?0:1;if(!old)cnt.p++;ch+=fill(o,n,['machines','created']);
  for(const[s,m]of Object.entries(n.machines||{})){const a=o.machines[s];
   /* The machine was moved to another project in the Claude app */
   if(m.removed){if(a&&!a.removed&&inFile.has(s)){o.machines[s]={removed:true};where.delete(s);ch++}continue}
   if(a?.removed){cnt.s++;continue}if(a){const c=fill(a,m,['removed']);if(c){cnt.f++;ch++}continue}
   const at=where.get(s);if(at&&at!==k&&!v.find(([q,d])=>q===at&&d.machines?.[s]?.removed)){cnt.s++;continue}o.machines[s]={...m};cnt.e++;ch++}
  if(ch)out.push([k,o])}
 for(const[k,n]of v.filter(x=>x[0].startsWith('customers/'))){const old=C.get(k),o=old?structuredClone(old):{...n};let ch=old?fill(o,n):1;if(old&&has(n.aka)){const l=String(o.aka||'').split(';').map(t=>t.trim()).filter(Boolean),add=n.aka.split(';').map(t=>t.trim()).filter(t=>t&&!l.some(q=>q.toLowerCase()===t.toLowerCase()));if(add.length){o.aka=[...l,...add].join('; ');ch++}}if(ch){cnt.c++;out.push([k,o])}}
 if(!out.length)return say('Everything from the file is already here.');
 let i=0;self.QBulk=true;try{for(;i<out.length;i+=10){await Promise.all(out.slice(i,i+10).map(([k,d])=>doc(k).set(d)));say(`Adding data: ${Math.min(out.length,i+10)} of ${out.length}`)}}finally{self.QBulk=false}await fflush();
 say(`Done. Added ${cnt.p} projects and ${cnt.e} equipment, filled in ${cnt.f} equipment and ${cnt.c} customers.${cnt.s?` ${cnt.s} equipment were skipped, because they were deleted here or are in another project here.`:''}`)}
async function restore(f){try{let x;try{x=JSON.parse(await f.text())}catch{x=null}if(x?.app!=='q-servicedata'||!plain(x.docs))throw Error('This is not a Q-Servicedata backup file.');const v=Object.entries(x.docs).filter(([k,d])=>/^(projects|customers|files)\/[^/]+$/.test(k)&&plain(d));if(!v.length)throw Error('This backup has no records.');if(x.mode==='fill')return await fillIn(v);if(!confirm(`Restore ${v.length} records from ${f.name}? Records with the same number are replaced. Other records stay.`))return;
  let n=0;self.QBulk=true;try{for(let i=0;i<v.length;i+=10){await Promise.all(v.slice(i,i+10).map(([k,d])=>doc(k).set(d)));n+=Math.min(10,v.length-i);if(n%50<10)say(`Restoring: ${n} of ${v.length}`)}}finally{self.QBulk=false}await fflush();say(`${v.length} records restored.`)}catch(e){self.QBulk=false;say('Not restored completely. '+(e?.message||'Please try again.'))}}
dom(()=>signedIn.then(()=>{if(!isAdmin)return;const o=$('outBtn'),ic=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`,mk=(t,d,f,id)=>{const b=document.createElement('button');b.type='button';b.className='sm-i';b.id=id;b.innerHTML=ic(d)+`<span class="lb">${t}</span>`;b.onclick=f;o.before(b)};const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.hidden=true;i.id='q-restore';i.onchange=()=>{if(i.files[0])restore(i.files[0]);i.value=''};document.body.append(i);mk('Back up data','M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4.500 19.500h15',backup,'q-backup');mk('Load data file','M12 15.500V4.500M7.500 9 12 4.500 16.500 9M4.500 19.500h15',()=>i.click(),'q-restoreb')}));
}
