(()=>{if(window.__oaReadProgress)return;window.__oaReadProgress=true;
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
function init(){
let bar=document.querySelector('.oa-readprogress');
if(!bar){bar=document.createElement('div');bar.className='oa-readprogress';bar.setAttribute('aria-hidden','true');document.body.prepend(bar)}
let ticking=false;
function update(){ticking=false;const h=document.documentElement;const max=h.scrollHeight-h.clientHeight;const p=max>0?h.scrollTop/max*100:0;bar.style.width=p+'%'}
function onScroll(){if(!ticking){ticking=true;requestAnimationFrame(update)}}
addEventListener('scroll',onScroll,{passive:true});
addEventListener('resize',onScroll,{passive:true});
update();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()})();
