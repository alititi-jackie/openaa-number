(()=>{if(window.__oaProgress)return;window.__oaProgress=true;
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
function init(){
let track=document.querySelector('.oa-progress');
if(!track){track=document.createElement('div');track.className='oa-progress';track.setAttribute('aria-hidden','true');const bar=document.createElement('div');bar.className='oa-progress-bar';track.append(bar);document.body.prepend(track)}
const bar=track.querySelector('.oa-progress-bar');if(!bar)return;
let timer=null;
function reset(){if(timer){clearTimeout(timer);timer=null}track.classList.remove('on')}
function start(){if(track.classList.contains('on')){track.classList.remove('on');void bar.offsetWidth}track.classList.add('on');if(timer)clearTimeout(timer);timer=setTimeout(reset,10000)}
document.addEventListener('click',e=>{
if(e.defaultPrevented)return;
if(e.button!==undefined&&e.button!==0)return;
if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
const a=e.target&&e.target.closest?e.target.closest('a'):null;
if(!a)return;
if(a.target&&a.target!=='_self')return;
if(a.hasAttribute('download'))return;
const raw=a.getAttribute('href');
if(!raw||raw.charAt(0)==='#')return;
let url;try{url=new URL(a.href,window.location.href)}catch(_){return}
if(url.protocol!=='http:'&&url.protocol!=='https:')return;
if(url.origin!==window.location.origin)return;
if(url.pathname===window.location.pathname&&url.search===window.location.search)return;
start();
},true);
window.addEventListener('pageshow',reset);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()})();
