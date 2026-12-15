// Haptic feedback for mobile.
// 1) Telegram Mini App: Telegram.WebApp.HapticFeedback (works anywhere, also without a tap).
// 2) Android/Chrome: navigator.vibrate patterns.
// 3) iOS Safari (17.4+/18+): no Vibration API. Only a TRUSTED tap that toggles a native
//    <input type="checkbox" switch> fires the system haptic — programmatic .click() is ignored.
//    So every button gets a transparent <label> overlay wired to a hidden switch (ios-haptics approach):
//    the finger hits the label → Safari toggles the switch → haptic; the click still bubbles to the button.
const KEY='hr-haptics';
const ATTR='data-haptic-trigger';
const PATTERNS={light:8,medium:16,heavy:28,success:[12,70,20],warning:[20,60,20,60,20]};
let enabled=(()=>{try{return localStorage.getItem(KEY)!=='off';}catch{return true;}})();

const hasWindow=typeof window!=='undefined';
const tg=()=>hasWindow?window.Telegram?.WebApp:null;
const inTelegram=()=>!!tg()?.initData||(hasWindow&&/tgWebApp/i.test(location.hash+location.search));
const canVibrate=()=>typeof navigator!=='undefined'&&typeof navigator.vibrate==='function';
// ?haptics=ios forces the iOS overlay path (QA in desktop browsers).
export const isIOS=()=>typeof navigator!=='undefined'&&((hasWindow&&/haptics=ios/.test(location.search))||/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));

function telegramHaptic(kind){
 const h=tg()?.HapticFeedback;
 if(!h)return false;
 try{
  if(kind==='success'||kind==='warning'||kind==='error')h.notificationOccurred(kind);
  else if(kind==='selection')h.selectionChanged();
  else h.impactOccurred(kind==='heavy'?'heavy':kind==='medium'?'medium':'light');
  return true;
 }catch{return false;}
}

// Programmatic haptic (no finger needed): Telegram or Android. iOS Safari cannot do this.
export function haptic(kind='light'){
 if(!enabled)return;
 if(telegramHaptic(kind))return;
 if(canVibrate()){try{navigator.vibrate(PATTERNS[kind]??PATTERNS.light);}catch{}}
}

// On iOS taps are handled natively by the switch overlay, so click handlers skip them (no double buzz).
const nativeTapHaptics=()=>isIOS();

// ---- iOS overlay wiring ----
const SELECTOR='button';
function attach(btn){
 if(btn.querySelector(':scope > ['+ATTR+']'))return;
 const label=document.createElement('label');
 label.setAttribute(ATTR,'');
 label.setAttribute('aria-hidden','true');
 label.style.cssText='position:absolute;inset:0;z-index:2;border-radius:inherit;touch-action:manipulation;-webkit-tap-highlight-color:transparent;cursor:inherit';
 const sw=document.createElement('input');
 sw.type='checkbox';
 sw.setAttribute('switch','');
 sw.tabIndex=-1;
 // Never under the finger (WebKit would cancel scrolling), and invisible.
 sw.style.cssText='position:absolute;width:1px;height:1px;margin:0;visibility:hidden;pointer-events:none';
 sw.disabled=!enabled||btn.disabled;
 // The label re-dispatches a click to the switch — keep that copy away from app handlers.
 sw.addEventListener('click',e=>e.stopPropagation());
 label.append(sw);
 if(getComputedStyle(btn).position==='static')btn.style.position='relative';
 btn.append(label);
}
function sync(btn){const sw=btn.querySelector(':scope > ['+ATTR+'] > input');if(sw)sw.disabled=!enabled||btn.disabled;}
function scan(root){
 if(root.nodeType!==1)return;
 if(root.matches?.(SELECTOR))attach(root);
 root.querySelectorAll?.(SELECTOR).forEach(attach);
}
let observer=null;
export function installHaptics(root=document.body){
 if(!hasWindow)return()=>{};
 // Telegram SDK is loaded lazily only inside Telegram.
 if(inTelegram()&&!tg()){const s=document.createElement('script');s.src='https://telegram.org/js/telegram-web-app.js';s.async=true;s.onload=()=>{try{tg()?.ready();}catch{}};document.head.append(s);}
 // Android / Telegram: haptic from click handler.
 const onTap=e=>{
  if(nativeTapHaptics())return;
  const kind=hapticForTarget(e.target);
  if(kind)haptic(kind);
 };
 document.addEventListener('click',onTap,true);
 if(isIOS()&&!observer){
  scan(root);
  observer=new MutationObserver(list=>{for(const m of list){
   if(m.type==='attributes'){sync(m.target);continue;}
   m.addedNodes.forEach(scan);
   // React may wipe our label when it rewrites a button's text — re-attach.
   if(m.target.nodeType===1&&m.target.matches(SELECTOR))attach(m.target);
  }});
  observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});
 }
 return()=>{document.removeEventListener('click',onTap,true);observer?.disconnect();observer=null;};
}

export const hapticsEnabled=()=>enabled;
export function setHapticsEnabled(on){
 enabled=!!on;
 try{localStorage.setItem(KEY,on?'on':'off');}catch{}
 if(hasWindow)document.querySelectorAll('['+ATTR+'] > input').forEach(sw=>{sw.disabled=!enabled||!!sw.closest('button')?.disabled;});
 if(on)haptic('medium');
}

// Picks a haptic strength from the tapped control. Override with data-haptic="success|heavy|none".
export function hapticForTarget(el){
 const control=el?.closest?.('button,a,[role="button"]');
 if(!control||control.disabled||control.getAttribute('aria-disabled')==='true')return null;
 if(control.dataset.haptic)return control.dataset.haptic==='none'?null:control.dataset.haptic;
 if(control.closest('.choices'))return 'medium';
 if(control.classList.contains('primary'))return 'success';
 return 'light';
}
