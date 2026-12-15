import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarios} from '../src/hr/scenarios.js';
import {freshGame,choose,chooseFollowup,revealNext,closeCase,transcript,metricsFor,endingFor,restore,validateScenarios,bossMessages,openingFor} from '../src/hr/engine.js';
function finish(state,choiceId,followupId){
 let g=choose(state,choiceId);
 for(let i=0;i<100&&g.revealed<transcript(g.pending).length;i++)g=revealNext(g);
 const choice=scenarios[state.records.length].choices.find(c=>c.id===choiceId);
 if(choice.followup){g=chooseFollowup(g,followupId||choice.followup[0].id);for(let i=0;i<100&&g.revealed<transcript(g.pending).length;i++)g=revealNext(g);}
 return closeCase(g);
}
function play(strategy){let g={...freshGame(),started:true};for(const s of scenarios){const c=strategy(s);g=finish(g,c.id,c.followup?.[0].id);}return g;}
test('25 complete stories, 75 distinct branches, valid effects and no dangling followups',()=>{
 assert.equal(scenarios.length,25);assert.equal(new Set(scenarios.map(s=>s.name)).size,25);assert.deepEqual(validateScenarios(),[]);
 const responses=scenarios.flatMap(s=>s.choices.map(c=>c.messages.filter(m=>m.from==='employee').map(m=>m.text).join('|')));
 assert.equal(responses.length,75);assert.equal(new Set(responses).size,75);
 const altered=structuredClone(scenarios);altered[0].choices[0].event=altered[1].choices[0].event;assert.ok(validateScenarios(altered).length);
});
test('all 75 primary and all 3 secondary paths close, preserve metric effects, survive reload',()=>{
 let prefix={...freshGame(),started:true};
 for(const s of scenarios){
  for(const c of s.choices)for(const f of c.followup||[null]){
   const next=finish(prefix,c.id,f?.id);
   assert.equal(next.records.length,prefix.records.length+1,s.id+'/'+c.id);
   assert.deepEqual(restore(JSON.stringify(next)),next);
   const expected=metricsFor([...prefix.records,{scenarioId:s.id,choiceId:c.id,...(f?{followupId:f.id}:{})}]);
   assert.deepEqual(metricsFor(next.records),expected);assert.ok(next.seen.length>0);
  }
  prefix=finish(prefix,s.choices[0].id);
 }
 assert.equal(prefix.records.length,25);assert.equal(choose(prefix,'review'),prefix);
});
test('pending conversations survive every interruption and cannot apply effects twice',()=>{
 let g={...freshGame(),started:true};g=choose(g,'review');
 assert.equal(choose(g,'grade'),g);assert.equal(closeCase(g),g);
 for(let i=0;i<transcript(g.pending).length;i++){g=revealNext(g);assert.deepEqual(restore(JSON.stringify(g)),g);}
 const closed=closeCase(g);assert.equal(closeCase(closed),closed);assert.equal(metricsFor(closed.records).savings,120000);
});
test('secondary choice cannot be skipped or selected before the objection',()=>{
 let g={...freshGame(),started:true};g=finish(g,'review');g=finish(g,'balance');g=choose(g,'village');
 assert.equal(chooseFollowup(g,'cancel'),g);
 while(g.revealed<transcript(g.pending).length)g=revealNext(g);
 assert.equal(closeCase(g),g);
 g=chooseFollowup(g,'cancel');assert.deepEqual(restore(JSON.stringify(g)),g);
 while(g.revealed<transcript(g.pending).length)g=revealNext(g);
 g=closeCase(g);assert.equal(metricsFor(g.records).helped,1);
 assert.ok(bossMessages(g.records).some(m=>m.title.includes('Обучение')));
});
test('all four endings are reachable by actual complete playthroughs',()=>{
 const strategies=[
  s=>s.choices.reduce((a,b)=>a.effect.initiatives>b.effect.initiatives?a:b),
  s=>s.choices[0],
  s=>s.choices.find(c=>c.effect.helped)||s.choices[0],
  s=>s.choices.reduce((a,b)=>a.effect.savings>b.effect.savings?a:b),
  // смешанное прохождение А/Б/В по кругу — как играет обычный человек
  ...[0,1,2].map(offset=>{let i=offset;return s=>s.choices[i++%3];})
 ];
 const endings=new Set(strategies.map(strategy=>endingFor(play(strategy).records).id));
 assert.deepEqual(endings,new Set(['process','year','human','board']));
});
test('corrupt and out-of-order saves are rejected; text is never persisted in state',()=>{
 for(const raw of ['bad','null','{}',JSON.stringify({...freshGame(),records:[{scenarioId:'ai',choiceId:'department'}]}),JSON.stringify({...freshGame(),pending:{scenarioId:'salary',choiceId:'missing'}})])assert.deepEqual(restore(raw),freshGame());
 const game=play(s=>s.choices[0]);assert.ok(!JSON.stringify(game).includes('Сообщение'));assert.equal(restore(JSON.stringify({...game,revealed:99999})).revealed,0);
});
test('past choices change future dialogue and metrics remain bounded',()=>{
 const pizza=scenarios.find(s=>s.id==='pizza');
 assert.match(openingFor(pizza,[{scenarioId:'training',choiceId:'village',followupId:'values'}])[0],/Пиздюлинах/);
 assert.deepEqual(openingFor(pizza,[{scenarioId:'training',choiceId:'village',followupId:'cancel'}]),pizza.opening);
 const m=metricsFor(play(s=>s.choices[0]).records);for(const k of ['happiness','engagement','tension'])assert.ok(m[k]>=0&&m[k]<=100);
});
test('all branch transcripts resume at every message and metrics agree with authored effects',()=>{
 let prefix={...freshGame(),started:true};
 for(const s of scenarios){
  for(const c of s.choices)for(const f of c.followup||[null]){
   let g=choose(prefix,c.id);
   while(g.revealed<transcript(g.pending).length){g=revealNext(g);assert.deepEqual(restore(JSON.stringify(g)),g);}
   if(f){g=chooseFollowup(g,f.id);while(g.revealed<transcript(g.pending).length){g=revealNext(g);assert.deepEqual(restore(JSON.stringify(g)),g);}}
   const closed=closeCase(g),actual=metricsFor(closed.records);
   const expected={happiness:38,savings:0,engagement:42,initiatives:0,tension:18,helped:0,closed:closed.records.length};
   for(const r of closed.records){const sc=scenarios.find(item=>item.id===r.scenarioId),ch=sc.choices.find(item=>item.id===r.choiceId);const branches=[ch,...(r.followupId?[ch.followup.find(item=>item.id===r.followupId)]:[])];for(const b of branches)for(const k of Object.keys(b.effect))expected[k]+=b.effect[k];}
   for(const k of ['happiness','engagement','tension'])expected[k]=Math.max(0,Math.min(100,expected[k]));
   assert.deepEqual(actual,expected,s.id+'/'+c.id);
  }
  prefix=finish(prefix,s.choices[0].id);
 }
});

// --- Эзотерический HR-скрининг и логика всех сценариев ---
import {readingFor,validateReadings,lifeNumber,NUMBERS,esotericBossMessages} from '../src/hr/esoteric.js';
import {performReading} from '../src/hr/engine.js';

test('каждое обращение имеет расклад и существующий рекомендованный вариант',()=>{
 assert.deepEqual(validateReadings(),[]);
 for(const s of scenarios){const r=readingFor(s);assert.ok(s.choices.some(c=>c.id===r.choiceId),s.id);assert.ok(NUMBERS[r.number],s.id);assert.ok(r.number>=1&&r.number<=9);}
 assert.equal(lifeNumber('Алексей'),lifeNumber('АЛЕКСЕЙ'));
});

test('расклад: один раз, только до решения, сохраняется после перезагрузки',()=>{
 let g={...freshGame(),started:true};
 g=performReading(g);assert.deepEqual(g.readings,[scenarios[0].id]);
 assert.equal(performReading(g),g,'повторный расклад не добавляется');
 g=choose(g,scenarios[0].choices[0].id);
 assert.equal(performReading(g),g,'после выбора расклад запрещён');
 const restored=restore(JSON.stringify(g));assert.deepEqual(restored.readings,g.readings);
 assert.deepEqual(restore(JSON.stringify({...g,readings:['ai','мусор']})).readings,[],'чужие и будущие расклады отбрасываются');
});

test('руководство реагирует на эзотерику, финал «Главный эзотерик» достижим',()=>{
 assert.equal(esotericBossMessages([]).length,0);
 assert.equal(esotericBossMessages(scenarios.slice(0,6).map(s=>s.id)).length,3);
 let g={...freshGame(),started:true};
 for(const s of scenarios){g=performReading(g);g=choose(g,s.choices[0].id);while(revealNext(g)!==g)g=revealNext(g);if(s.choices[0].followup){g=chooseFollowup(g,s.choices[0].followup[0].id);while(revealNext(g)!==g)g=revealNext(g);}g=closeCase(g);}
 assert.equal(g.records.length,scenarios.length);
 assert.equal(endingFor(g.records,g.readings).id,'tarot');
 assert.notEqual(endingFor(g.records,[]).id,'tarot');
});

test('логика сценариев: все 25 × все ветки проходятся до конца без тупиков',()=>{
 assert.deepEqual(validateScenarios(),[]);
 let paths=0;
 const finish=(g)=>{while(revealNext(g)!==g)g=revealNext(g);return g;};
 scenarios.forEach((s,idx)=>{
  for(const c of s.choices){
   const branches=c.followup?c.followup.map(f=>f.id):[null];
   for(const f of branches){
    let g={...freshGame(),started:true,records:scenarios.slice(0,idx).map(p=>({scenarioId:p.id,choiceId:p.choices.find(x=>!x.followup)?.id||p.choices[0].id,...(p.choices.find(x=>!x.followup)?{}:{followupId:p.choices[0].followup[0].id})}))};
    g=finish(choose(g,c.id));
    if(f)g=finish(chooseFollowup(g,f));
    const lines=transcript(g.pending);
    assert.ok(lines.length>=2,`${s.id}/${c.id} слишком короткий`);
    assert.equal(lines.at(-1).from,'system',`${s.id}/${c.id} без итога`);
    assert.ok(lines.every(m=>m.text&&m.text.trim()),`${s.id}/${c.id} пустая реплика`);
    const closed=closeCase(g);assert.equal(closed.records.length,idx+1,`${s.id}/${c.id}${f?'/'+f:''} не закрывается`);
    paths++;
   }
  }
  const texts=s.choices.map(c=>c.messages.map(m=>m.text).join('|'));
  assert.equal(new Set(texts).size,texts.length,`${s.id}: одинаковые ветки`);
 });
 assert.ok(paths>=75);
});
