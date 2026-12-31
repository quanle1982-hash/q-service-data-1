/* Side menu: search, pages and settings. On a computer it is either open or a narrow bar of icons; on a phone it slides in over the page.
   #app.open = open. The page moves with one transform, so a large table is laid out once and not on every frame. */
{
const app=document.getElementById('app'),side=document.getElementById('q-side'),KEY='q.menu',phone=matchMedia('(max-width:900px)'),moving=()=>document.documentElement.dataset.motion!=='off';
const saved=v=>{try{if(v===undefined)return localStorage.getItem(KEY);localStorage.setItem(KEY,v)}catch{return null}};
const isOpen=()=>app.classList.contains('open'),btns=()=>document.querySelectorAll('[data-menu]');
let auto='';
function set(on,quiet){
 if(on===isOpen())return;
 const els=[document.getElementById('q-out'),document.getElementById('q-pop')].filter(e=>e&&e.offsetWidth),was=els.map(e=>e.getBoundingClientRect().left);
 app.classList.toggle('open',on);btns().forEach(b=>{b.setAttribute('aria-expanded',on);b.setAttribute('aria-label',on?'Close menu':'Open menu')});side.inert=phone.matches&&!on;tip();
 if(!phone.matches&&!quiet&&moving())els.forEach((e,i)=>{const d=was[i]-e.getBoundingClientRect().left;if(d)e.animate([{transform:`translateX(${d}px)`},{transform:'none'}],{duration:380,easing:'cubic-bezier(.22,.9,.24,1)'})})}
const focusOn=id=>setTimeout(()=>{const i=document.getElementById(id);i?.focus({preventScroll:true});i?.select?.()},moving()?120:0);
const open=id=>{auto='';set(true);if(id)focusOn(id)},close=()=>set(false);
/* Results or a dashboard are on screen: the menu makes room, and comes back when they are closed */
const collapse=why=>{if(isOpen()){auto=phone.matches?'':why;set(false)}};
let was=false;
function sync(on,pop,home){if(on){if(!was)collapse(pop?'pop':'res')}else if(auto==='pop'||auto&&home){auto='';set(true)}was=on}
const group=document.getElementById('q-set'),gear=document.getElementById('q-gear');
const settings=on=>{group.classList.toggle('on',on);gear.setAttribute('aria-expanded',on);if(on)setTimeout(()=>side.querySelector('.sm-in').scrollTo({top:1e5,behavior:moving()?'smooth':'auto'}),moving()?200:0)};
gear.onclick=()=>{if(!isOpen()){open();settings(true)}else settings(!group.classList.contains('on'))};
document.addEventListener('click',e=>{const b=e.target.closest?.('button,#q-shade');if(!b)return;
 if('menu'in b.dataset){auto='';const on=!isOpen();set(on);if(!phone.matches)saved(on?'open':'bar')}
 else if('search'in b.dataset){open(b.dataset.search||'q-m-p')}
 else if(b.id==='q-shade')close();
 else if(phone.matches&&side.contains(b)&&('tab'in b.dataset||'display'in b.dataset||['usersBtn','outBtn'].includes(b.id)))close()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&phone.matches&&isOpen())close()});
const fit=()=>{const on=!phone.matches&&saved()!=='bar';app.classList.toggle('open',on);side.inert=phone.matches&&!on;btns().forEach(b=>b.setAttribute('aria-expanded',on))};
phone.addEventListener('change',fit);fit();
/* Name of an icon while the menu is a bar */
const lab=document.getElementById('q-tip');
function tip(b){if(!b||isOpen()||phone.matches)return lab.classList.remove('on');const r=b.getBoundingClientRect();lab.textContent=b.dataset.tip;lab.style.top=r.top+r.height/2+'px';lab.classList.add('on')}
side.addEventListener('pointerover',e=>tip(e.target.closest('[data-tip]')));side.addEventListener('pointerleave',()=>tip());side.addEventListener('focusin',e=>tip(e.target.matches(':focus-visible')&&e.target.closest('[data-tip]')));side.addEventListener('focusout',()=>tip());
self.QMenu={open,close,collapse,sync};
}
