(()=>{if(window.__oaToast)return;window.__oaToast=true;
window.OpenAAUI=window.OpenAAUI||{};
let el=null,timer=0;
function ensure(){if(el)return el;el=document.createElement("div");el.className="oa-toast";el.setAttribute("role","status");el.setAttribute("aria-live","polite");document.body.append(el);return el}
window.OpenAAUI.toast=function(message,ms){const t=ensure();t.textContent=String(message||"");requestAnimationFrame(()=>t.classList.add("oa-toast-show"));if(timer)clearTimeout(timer);timer=setTimeout(()=>{t.classList.remove("oa-toast-show")},ms||2500)};
})();