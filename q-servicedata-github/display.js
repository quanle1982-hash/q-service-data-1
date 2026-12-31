/* Display settings: theme, font, text size and animation. Kept in this browser only, so each person has their own. */
{
const R=document.documentElement,KEY='q.display',DEF={v:3,look:'ocean',font:'vietnam',size:'auto',motion:'auto'};
const LOOK=[['ocean','Ocean'],['auto','Clean blue'],['light','Steel light'],['dark','Steel dark'],['forest','Forest'],['midnight','Midnight'],['contrast','High contrast']];
const FONT=[['vietnam','Be Vietnam Pro','"Be Vietnam Pro"'],['inter','Inter','Inter','"Inter Tight",Inter'],['montserrat','Montserrat','Montserrat'],['poppins','Poppins','Poppins,"Be Vietnam Pro"'],['aptos','Aptos','Aptos,"Aptos Display",Calibri,Carlito'],['roboto','Roboto','Roboto'],['open','Open Sans','"Open Sans"'],['nunito','Nunito Sans','"Nunito Sans"'],['plex','IBM Plex Sans','"IBM Plex Sans"'],['segoe','Segoe UI','"Segoe UI"'],['calibri','Calibri','Calibri,Carlito'],['arial','Arial','Arial,Helvetica'],['serif','Source Serif','"Source Serif 4"'],['system','Device font','system-ui']];
/* Poppins has no Vietnamese accents, so those letters come from Be Vietnam Pro, which looks similar */
const URLS={inter:'Inter+Tight:wght@500;600;700&family=Inter',poppins:'Poppins',montserrat:'Montserrat',open:'Open+Sans',nunito:'Nunito+Sans',vietnam:'Be+Vietnam+Pro',roboto:'Roboto',plex:'IBM+Plex+Sans',serif:'Source+Serif+4'};
/* Microsoft fonts cannot be loaded from the web: they show only where Windows or Office has installed them */
const LOCAL={aptos:'Aptos',segoe:'Segoe UI',calibri:'Calibri',arial:'Arial'},has=n=>{const x=document.createElement('canvas').getContext('2d'),w=f=>{x.font='72px '+f;return x.measureText('mmmQgili0189').width};return['monospace','serif'].some(f=>w(`"${n}",${f}`)!==w(f))};
/* Automatic follows the screen width: 16 px on a phone or laptop, up to 19 px on a large monitor */
const SIZE=[['auto','Automatic','clamp(100%,calc(81.25% + .2vw),118.75%)'],['s','Small','93.75%'],['m','Normal','100%'],['l','Large','112.5%'],['xl','Extra large','125%']];
const MOVE=[['auto','Match device'],['on','On'],['off','Off']];
const ALL={look:LOOK,font:FONT,size:SIZE,motion:MOVE},calm=matchMedia('(prefers-reduced-motion: reduce)');
let s={...DEF};try{s={...DEF,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
/* Version 3 made Ocean with Be Vietnam Pro the standard: everyone starts with it once, and can choose another theme or font again */
try{const o=JSON.parse(localStorage.getItem(KEY)||'null');if(o&&o.v!==DEF.v){s.look=DEF.look;s.font=DEF.font;s.v=DEF.v;localStorage.setItem(KEY,JSON.stringify(s))}}catch{}
for(const k in ALL)if(!ALL[k].some(x=>x[0]===s[k]))s[k]=DEF[k];
const load=k=>{if(!URLS[k]||document.getElementById('f-'+k))return;const l=document.createElement('link');l.id='f-'+k;l.rel='stylesheet';l.href=`https://fonts.googleapis.com/css2?family=${URLS[k]}:wght@400;500;600;700&display=swap`;document.head.append(l)};
const stack=f=>[f[2],f[3]||f[2]].map(x=>x+(f[0]==='serif'?',Georgia,serif':',system-ui,sans-serif'));
function apply(){
 load(s.font);if(s.font==='poppins')load('vietnam');const f=FONT.find(x=>x[0]===s.font),[body,head]=stack(f);
 if(s.look==='auto')delete R.dataset.look;else R.dataset.look=s.look;
 R.style.setProperty('--ff',body);R.style.setProperty('--fh',head);R.style.fontSize=SIZE.find(x=>x[0]===s.size)[2];
 R.dataset.motion=s.motion==='auto'?(calm.matches?'off':'on'):s.motion}
apply();calm.addEventListener?.('change',apply);
let dlg;
const radio=(k,v,label,extra='',style='')=>`<label class="q-opt"${style}><input type="radio" name="d-${k}" value="${v}"${s[k]===v?' checked':''}>${extra}<span>${label}</span></label>`;
function paint(){
 dlg.innerHTML=`<div class="q-dh"><h2 id="q-disp-t">Display</h2><button type="button" class="q-btn" data-x>Close</button></div><form>
 <fieldset><legend>Theme</legend><div class="q-opts two">${LOOK.map(([v,l])=>radio('look',v,l,`<i class="q-sw"${v==='auto'?'':` data-look="${v}"`} aria-hidden="true"><b></b><u></u></i>`)).join('')}</div><p>Clean blue follows the light or dark mode of your device.</p></fieldset>
 <fieldset><legend>Font</legend><div class="q-opts two">${FONT.map(f=>radio('font',f[0],f[1]+(LOCAL[f[0]]&&!has(LOCAL[f[0]])?'<small>Not on this device</small>':''),'',` style='font-family:${stack(f)[0]}'`)).join('')}</div></fieldset>
 <fieldset><legend>Text size</legend><div class="q-opts two">${SIZE.map(([v,l])=>radio('size',v,l)).join('')}</div><p>Automatic adjusts the text to the width of your screen.</p></fieldset>
 <fieldset><legend>Animation</legend><div class="q-opts two">${MOVE.map(([v,l])=>radio('motion',v,l)).join('')}</div>${calm.matches?'<p>Your device is set to reduce motion. Choose On to see animations in this app.</p>':''}</fieldset>
 <button type="button" class="q-btn" data-reset>Reset to default</button><p>These settings are saved in this browser and only change your own view.</p></form>`}
function openDisplay(){
 if(!dlg){dlg=document.createElement('dialog');dlg.id='q-disp';dlg.setAttribute('aria-labelledby','q-disp-t');document.body.append(dlg);
  dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('[data-x]'))dlg.close();else if(e.target.closest('[data-reset]')){s={...DEF};save();paint();dlg.querySelector('[data-reset]').focus()}});
  dlg.addEventListener('submit',e=>e.preventDefault());
  dlg.addEventListener('change',e=>{const k=e.target.name.slice(2);s[k]=e.target.value;save(k)})}
 Object.keys(URLS).forEach(load);paint();dlg.showModal()}
function save(k){try{localStorage.setItem(KEY,JSON.stringify(s))}catch{}apply();dispatchEvent(new CustomEvent('q-display',{detail:k||''}))}
self.QDisplay={open:openDisplay};
document.addEventListener('click',e=>{if(e.target.closest?.('[data-display]'))openDisplay()});
}
