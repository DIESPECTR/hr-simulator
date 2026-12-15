import {scenarios,leadership} from './scenarios.js';
import {replyExits, exitAllowed} from './replies.js';
/** @typedef {import('./model').GameState} GameState */
export const SAVE_KEY='otdel-zaboty:v1';
export const initialMetrics={happiness:38,savings:0,engagement:42,initiatives:0,tension:18,helped:0};
export const freshGame=(seen=[],speed=1)=>({version:1,started:false,records:[],pending:null,activeId:null,revealed:0,introRead:false,seen:[...seen],speed,readings:[]});
// Входящие: обращения прилетают по порядку scenarios. На старте 3, после каждого закрытого — ещё одно.
export const INBOX_START=3;
export function arrivedCount(closed){return Math.min(scenarios.length,closed+INBOX_START);}
export function inboxFor(state){
 const closed=new Set(state.records.map(r=>r.scenarioId));
 return scenarios.slice(0,arrivedCount(state.records.length)).filter(s=>!closed.has(s.id));
}
/** Текущее обращение: в работе → выбранное → первое во входящих (для тестов/автопрохождения). */
export function currentScenario(state){
 const inbox=inboxFor(state),id=state.pending?.scenarioId||state.activeId;
 return inbox.find(s=>s.id===id)||(id?null:inbox[0])||null;
}
export function selectCase(state,id){
 if(!state.started||state.pending||!inboxFor(state).some(s=>s.id===id))return state;
 return {...state,activeId:id};
}
export function leaveCase(state){return state.pending?state:{...state,activeId:null};}
// Эзотерический расклад по текущему обращению: только до выбора решения и один раз на сотрудника.
export function performReading(state){
 const scenario=currentScenario(state);
 if(!state.started||!scenario||state.pending||(state.readings||[]).includes(scenario.id))return state;
 return {...state,readings:[...(state.readings||[]),scenario.id]};
}
export function resolveRecord(record){
 const scenario=scenarios.find(s=>s.id===record?.scenarioId);
 const choice=scenario?.choices.find(c=>c.id===record.choiceId);
 const followup=choice?.followup?.find(c=>c.id===record.followupId);
 const exit=replyExits[scenario?.id]?.[record?.exit?.option];
 return {scenario,choice,followup,exit,outcome:exit||followup||choice};
}

function primaryLines(choice, interactive){
 return interactive&&choice.followup
  ? [...choice.messages,{from:'system',text:choice.event}]
  : choice.messages;
}

export function transcript(record){
 const {choice,followup,exit}=resolveRecord(record);
 if(!choice)return [];
 const lines=[...primaryLines(choice,record.interactive)];
 if(followup)lines.push(...followup.messages);
 if(exit)return [...lines.slice(0,record.exit.at),...exit.messages,{from:'system',text:exit.event}];
 if(choice.followup&&!followup)return lines;
 lines.push({from:'system',text:followup?.event||choice.event});
 return lines;
}

export function replyOptions(state){
 const record=state.pending;
 if(!record?.interactive||record.exit||state.revealed===0)return [];
 const next=transcript(record)[state.revealed];
 if(next?.from!=='hr')return [];
 // Exit replies must fit the chosen decision: no "47 reviewers" after a grade bump, no repeating the humane choice.
 const alternatives=(replyExits[record.scenarioId]||[]).flatMap((exit,option)=>
  exitAllowed(exit,record.choiceId) ? [{id:option,label:exit.label}] : []);
 return [{id:'continue',label:next.text},...alternatives];
}

export function sendReply(state,id){
 if(!replyOptions(state).some(option=>option.id===id))return state;
 if(id==='continue')return {...state,revealed:state.revealed+1};
 return {
  ...state,
  pending:{...state.pending,exit:{at:state.revealed,option:id}},
  revealed:state.revealed+1
 };
}

export function skipToReply(state){
 if(!state.pending)return state;
 const lines=transcript(state.pending);
 let revealed=state.revealed;
 while(revealed<lines.length&&!replyOptions({...state,revealed}).length)revealed++;
 return revealed===state.revealed?state:{...state,revealed};
}
export function metricsFor(records){
 const m={...initialMetrics};
 for(const r of records){const {choice,followup,exit}=resolveRecord(r);for(const b of exit?[exit]:[choice,followup])if(b)for(const [k,v] of Object.entries(b.effect))m[k]+=v;}
 for(const k of ['happiness','engagement','tension'])m[k]=Math.max(0,Math.min(100,m[k]));
 return {...m,closed:records.length};
}
export function choose(state,id,interactive=false){
 if(!state.started||state.pending||state.records.length===scenarios.length)return state;
 const scenario=currentScenario(state);if(!scenario?.choices.some(c=>c.id===id))return state;
 return {...state,activeId:scenario.id,pending:{scenarioId:scenario.id,choiceId:id,...(interactive?{interactive:true}:{})},revealed:0};
}
export function chooseFollowup(state,id){
 const {choice}=resolveRecord(state.pending);
 if(!choice?.followup?.some(c=>c.id===id)||state.pending.followupId||state.pending.exit||state.revealed<primaryLines(choice,state.pending.interactive).length)return state;
 return {
  ...state,
  pending:{...state.pending,followupId:id},
  revealed:state.revealed+(state.pending.interactive?1:0)
 };
}
export function closeCase(state){
 if(!state.pending)return state;const {choice,followup,exit}=resolveRecord(state.pending);
 if(!choice||(choice.followup&&!followup&&!exit)||state.revealed<transcript(state.pending).length)return state;
 const key=`${state.pending.scenarioId}/${state.pending.choiceId}${state.pending.followupId?`/${state.pending.followupId}`:''}`;
 return {...state,records:[...state.records,state.pending],pending:null,activeId:null,revealed:0,seen:[...new Set([...state.seen,...(state.pending.exit?[]:[key])])]};
}
export function revealNext(state){
 if(!state.pending||replyOptions(state).length)return state;
 const revealed=Math.min(state.revealed+1,transcript(state.pending).length);
 return revealed===state.revealed?state:{...state,revealed};
}
export function achievementsFor(records){
 return [...new Set(records.flatMap(r=>{const {choice,followup,exit}=resolveRecord(r);return exit?[]:[choice?.achievement,followup?.achievement].filter(Boolean);} ))];
}
export function endingFor(records,readings=[]){
 const m=metricsFor(records);
 if(readings.length>=12)return {id:'tarot',title:'ГЛАВНЫЙ ЭЗОТЕРИК КОМПАНИИ',subtitle:'Решения принимались по картам. Показатели совпали.',text:`Вы сделали ${readings.length} раскладов. Совет директоров заменил аудит нумерологией, а бюджет на зарплаты — натальными картами. Ваш Performance Review проведёт таролог, которого вы не нанимали.`,seal:'Согласовано со Вселенной'};
 // Пороги подобраны по распределению метрик случайных прохождений: счастье и напряжение к финалу
 // почти всегда упираются в 100, поэтому концовки различаются помощью, инициативами и экономией.
 if(m.helped>=5)return {id:'human',title:'НЕ СООТВЕТСТВУЕТ ЦЕННОСТЯМ',subtitle:'Вы слишком часто помогали людям.',text:'Сотрудники написали вам благодарности. Руководство — приказ об увольнении. На выходе вам предложили курс «Как принимать обратную связь».',seal:'Уволен с благодарностью'};
 if(m.initiatives>=43)return {id:'process',title:'МАСТЕР СИНЕРГИИ',subtitle:'Работа окончательно заменена процессом.',text:'Вы запустили столько инициатив, что сотрудники больше не успевают работать. Совет директоров создал комитет по сокращению комитетов. Вы его председатель.',seal:'Согласовано к согласованию'};
 if(m.savings<1060000)return {id:'year',title:'HR ГОДА',subtitle:'Счастье — 100%. Людей почти не осталось.',text:'Последние сотрудники уволились. В пустом офисе бот проводит опрос: «Насколько вы счастливы?» Не получив возражений, система присвоила вам премию. Нематериальную.',seal:'Показатели достигнуты'};
 return {id:'board',title:'ПРИНЯТ В СОВЕТ ДИРЕКТОРОВ',subtitle:'Чтобы разобраться, почему никто не хочет здесь работать.',text:'Компания расширяет HR-департамент. Вам поручено нанять ещё 30 директоров по счастью. Дополнительное финансирование по-прежнему не предусмотрено.',seal:'Повышен без доплаты'};
}
export function phaseFor(count){return count<3?'Адаптация':count<8?'Доверие руководства':count<15?'Корпоративная трансформация':count<25?'Оптимизация счастья':'Ваш Performance Review';}
export function bossMessages(records){
 const result=leadership.filter(m=>m.after<=records.length);
 records.forEach((r,i)=>{const {choice,followup,scenario,exit}=resolveRecord(r);if((exit?exit.effect.helped||0:(choice.effect.helped||0)+(followup?.effect.helped||0))>0)result.push({after:i+1,title:`По обращению «${scenario.title}»`,text:'Коллега, вижу, вы действительно помогли сотруднику. За счёт какого бюджета планируете компенсировать проявленную инициативность? Ожидаю объяснительную.'});});
 return result.sort((a,b)=>a.after-b.after);
}
export function openingFor(scenario,records){
 const training=records.find(r=>r.scenarioId==='training');
 if(scenario.id==='pizza'&&training?.choiceId==='village'&&!training.exit&&training.followupId!=='cancel')return ['После обучения в Малых Пиздюлинах вернулись в офис и сразу чинили релиз до утра. 38 человек. Дорогу оплатили сами. Хотим хотя бы компенсацию за ночь.'];
 const salary=records.find(r=>r.scenarioId==='salary');
 if(scenario.id==='rating'&&salary?.choiceId==='review'&&!salary.exit)return ['Я один из 47 оценщиков Алексея. Теперь мне самому поставил двойку сотрудник закупок. Мы ни разу не общались. Независимость, получается, обоюдная?'];
 return scenario.opening;
}
function validReplyExit(record){
 if(record.exit===undefined)return true;
 if(!record.interactive||!record.exit)return false;
 const {at,option}=record.exit;
 if(!Number.isInteger(at)||!Number.isInteger(option))return false;
 return replyOptions({pending:{...record,exit:undefined},revealed:at}).some(reply=>reply.id===option);
}

export function restore(raw){
 try{
 const s=JSON.parse(raw);if(s?.version!==1||!Array.isArray(s.records)||s.records.length>scenarios.length)return freshGame();
 // Каждое закрытое обращение должно было уже прийти во входящие к моменту закрытия.
 for(let i=0;i<s.records.length;i++){const r=s.records[i],{choice,followup}=resolveRecord(r);if(!inboxFor({records:s.records.slice(0,i)}).some(x=>x.id===r.scenarioId)||!choice||(choice.followup&&!followup&&!r.exit)||(!choice.followup&&r.followupId)||!validReplyExit(r))return freshGame();}
 if(s.pending){const {choice,followup}=resolveRecord(s.pending);if(!inboxFor(s).some(x=>x.id===s.pending.scenarioId)||!choice||(s.pending.followupId&&!followup)||!validReplyExit(s.pending))return freshGame();}
 const activeId=s.pending?s.pending.scenarioId:(inboxFor(s).some(x=>x.id===s.activeId)?s.activeId:null);
 const arrivedIds=new Set(scenarios.slice(0,arrivedCount(s.records.length)).map(x=>x.id));
 const allowedSeen=new Set(scenarios.flatMap(sc=>sc.choices.flatMap(c=>c.followup?c.followup.map(f=>`${sc.id}/${c.id}/${f.id}`):[`${sc.id}/${c.id}`])));
 return {...freshGame(),started:!!s.started||s.records.length>0||!!s.pending,records:s.records,pending:s.pending||null,activeId,introRead:!!s.introRead,seen:Array.isArray(s.seen)?s.seen.filter(k=>allowedSeen.has(k)):[],speed:[1,3].includes(s.speed)?s.speed:1,readings:Array.isArray(s.readings)?[...new Set(s.readings)].filter(id=>arrivedIds.has(id)):[],revealed:Math.max(0,Math.min(Number.isInteger(s.revealed)?s.revealed:0,s.pending?transcript(s.pending).length:0))};
 }catch{return freshGame();}
}
export function validateScenarios(data=scenarios){
 const errors=[],ids=new Set(),allEvents=new Set();
 data.forEach(s=>{
 if(ids.has(s.id))errors.push(`Duplicate scenario ${s.id}`);ids.add(s.id);
 if(!s.name||!s.bio||!s.opening.length||s.choices.length!==3)errors.push(`Incomplete scenario ${s.id}`);
 const branchIds=new Set();
 const inspect=c=>{if(branchIds.has(c.id))errors.push(`Duplicate choice ${s.id}/${c.id}`);branchIds.add(c.id);if(!c.label||!c.event||c.messages.length<2||!c.messages.some(m=>m.from==='employee'))errors.push(`Incomplete branch ${s.id}/${c.id}`);if(allEvents.has(c.event))errors.push(`Repeated outcome ${s.id}/${c.id}`);allEvents.add(c.event);for(const [k,v] of Object.entries(c.effect))if(!(k in initialMetrics)||!Number.isFinite(v))errors.push(`Invalid effect ${s.id}/${c.id}`);for(const f of c.followup||[])inspect(f);};
 s.choices.forEach(inspect);
 });return errors;
}
