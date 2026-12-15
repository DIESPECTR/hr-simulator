// Subtle UI sounds synthesized with Web Audio — no files, no network, ~0 ms latency.
// iOS: AudioContext must be resumed inside a user gesture; we unlock on first pointerdown.
const KEY='hr-sound';
let enabled=(()=>{try{return localStorage.getItem(KEY)!=='off';}catch{return true;}})();
let ctx=null,master=null,last={};
const MASTER=0.22;

function ac(){
 if(ctx)return ctx;
 const C=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
 if(!C)return null;
 ctx=new C();
 master=ctx.createGain();master.gain.value=MASTER;master.connect(ctx.destination);
 return ctx;
}
export function unlockAudio(){
 const c=ac();if(!c)return;
 if(c.state==='suspended')c.resume().catch(()=>{});
 // Silent 1-sample buffer: wakes the iOS audio session.
 try{const b=c.createBuffer(1,1,22050);const s=c.createBufferSource();s.buffer=b;s.connect(master);s.start(0);}catch{}
}

// One shaped tone.
function tone(freq,{at=0,dur=0.09,type='sine',vol=1,glide=0,attack=0.004}={}){
 const t=ctx.currentTime+at;
 const o=ctx.createOscillator(),g=ctx.createGain();
 o.type=type;o.frequency.setValueAtTime(freq,t);
 if(glide)o.frequency.exponentialRampToValueAtTime(Math.max(40,freq+glide),t+dur);
 g.gain.setValueAtTime(0.0001,t);
 g.gain.exponentialRampToValueAtTime(vol,t+attack);
 g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
 o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+0.02);
}
// Short filtered noise burst (paper / stamp texture).
function noise({at=0,dur=0.05,vol=0.5,freq=1800,q=0.8}={}){
 const t=ctx.currentTime+at,len=Math.ceil(ctx.sampleRate*dur);
 const b=ctx.createBuffer(1,len,ctx.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
 const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
 s.buffer=b;f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.value=vol;
 s.connect(f);f.connect(g);g.connect(master);s.start(t);
}

const SOUNDS={
 tap:()=>tone(1400,{dur:0.035,type:'triangle',vol:0.35}),
 select:()=>{tone(880,{dur:0.05,type:'triangle',vol:0.4});tone(1320,{at:0.035,dur:0.06,type:'sine',vol:0.25});},
 // Soft rising "bloop" — same sine family and level as receive, no noise.
 send:()=>{tone(740,{dur:0.08,vol:0.26,glide:220,attack:0.008});tone(1480,{at:0.05,dur:0.09,vol:0.12,attack:0.008});},
 receive:()=>{tone(1046,{dur:0.09,vol:0.35});tone(1568,{at:0.07,dur:0.14,vol:0.28});},
 system:()=>tone(520,{dur:0.16,type:'triangle',vol:0.3,glide:-60}),
 notify:()=>{tone(1318,{dur:0.12,vol:0.4});tone(1760,{at:0.11,dur:0.18,vol:0.32});},
 boss:()=>{tone(392,{dur:0.14,type:'triangle',vol:0.42});tone(311,{at:0.13,dur:0.22,type:'triangle',vol:0.38});},
 // Case closed: gentle two-note "done" chime with a light body, no thud/noise.
 stamp:()=>{tone(330,{dur:0.08,type:'sine',vol:0.16,attack:0.01});tone(659,{dur:0.14,type:'triangle',vol:0.26,attack:0.008});tone(988,{at:0.07,dur:0.22,type:'sine',vol:0.22,attack:0.008});},
 achievement:()=>[784,988,1175,1568].forEach((f,i)=>tone(f,{at:i*0.07,dur:0.16,vol:0.28})),
 metric:()=>tone(1760,{dur:0.03,type:'sine',vol:0.15}),
 ending:()=>{[523,659,784].forEach((f,i)=>tone(f,{at:i*0.11,dur:0.3,type:'triangle',vol:0.3}));noise({at:0.36,dur:0.1,vol:0.5,freq:400});tone(110,{at:0.36,dur:0.25,vol:0.55,glide:-30});},
};
// Min gap per sound so fast-forward / bursts don't turn into a buzz.
const GAP={receive:90,system:120,metric:60,tap:40,send:150};

export function sfx(name){
 if(!enabled||!SOUNDS[name])return;
 const c=ac();if(!c||c.state!=='running')return;
 const now=performance.now();
 if(now-(last[name]||0)<(GAP[name]??30))return;
 last[name]=now;
 try{SOUNDS[name]();}catch{}
}

export const soundEnabled=()=>enabled;
export function setSoundEnabled(on){
 enabled=!!on;
 try{localStorage.setItem(KEY,on?'on':'off');}catch{}
 if(on){unlockAudio();setTimeout(()=>sfx('select'),30);}
}

export function installSounds(){
 if(typeof window==='undefined')return()=>{};
 const unlock=()=>unlockAudio();
 window.addEventListener('pointerdown',unlock,{capture:true,passive:true});
 window.addEventListener('touchend',unlock,{capture:true,passive:true});
 // Resume after the tab/app comes back (iOS suspends the context).
 const vis=()=>{if(!document.hidden&&ctx?.state==='suspended')ctx.resume().catch(()=>{});};
 document.addEventListener('visibilitychange',vis);
 return()=>{window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('touchend',unlock,true);document.removeEventListener('visibilitychange',vis);};
}
