// Haptic feedback for mobile.
// Android/Chrome: navigator.vibrate patterns.
// iOS Safari (17.4+) has no Vibration API, but toggling a native <input type="checkbox" switch>
// via its <label> fires the system "selection" haptic. Must run inside a user gesture (tap).
const KEY='hr-haptics';
const WRAP_ID='hr-haptic-wrap';
const PATTERNS={light:8,medium:16,heavy:28,success:[12,70,20],warning:[20,60,20,60,20]};
const TICKS={light:1,medium:1,heavy:1,success:2,warning:3};
let label=null;
let enabled=(()=>{try{return localStorage.getItem(KEY)!=='off';}catch{return true;}})();

const canVibrate=()=>typeof navigator!=='undefined'&&typeof navigator.vibrate==='function';

function switchLabel(){
 if(label||typeof document==='undefined')return label;
 const input=document.createElement('input');
 input.type='checkbox';
 input.setAttribute('switch','');
 input.id='hr-haptic-input';
 input.tabIndex=-1;
 label=document.createElement('label');
 label.id=WRAP_ID;
 label.htmlFor=input.id;
 label.setAttribute('aria-hidden','true');
 label.style.cssText='position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none';
 label.appendChild(input);
 document.body.appendChild(label);
 return label;
}

function tick(){try{switchLabel()?.click();}catch{}}

export function haptic(kind='light'){
 if(!enabled)return;
 if(canVibrate()){try{navigator.vibrate(PATTERNS[kind]??PATTERNS.light);}catch{}return;}
 const n=TICKS[kind]??1;
 tick();
 for(let i=1;i<n;i++)setTimeout(tick,i*90);
}

export const isHapticEvent=e=>!!e.target?.closest?.('#'+WRAP_ID);
export const hapticsEnabled=()=>enabled;
export function setHapticsEnabled(on){
 enabled=!!on;
 try{localStorage.setItem(KEY,on?'on':'off');}catch{}
 if(on)haptic('medium');
}

// Picks a haptic strength from the tapped control. Override with data-haptic="success|heavy|...".
export function hapticForTarget(el){
 const control=el?.closest?.('button,a,[role="button"],label');
 if(!control||control.disabled||control.getAttribute('aria-disabled')==='true')return null;
 if(control.dataset.haptic)return control.dataset.haptic==='none'?null:control.dataset.haptic;
 if(control.closest('.choices'))return 'medium';
 if(control.classList.contains('primary'))return 'success';
 return 'light';
}
