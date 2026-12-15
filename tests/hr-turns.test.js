import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarios} from '../src/hr/scenarios.js';
import {
 freshGame,choose,chooseFollowup,revealNext,closeCase,transcript,
 metricsFor,restore,replyOptions,sendReply,skipToReply,
 inboxFor,selectCase,leaveCase,currentScenario,openingFor
} from '../src/hr/engine.js';

test('exit replies match the chosen decision',()=>{
 const g={...freshGame(),started:true};
 const labelsAfter=(id,choiceId)=>{
  let game=skipToReply(choose(g,choiceId,true));
  while(game.pending&&!replyOptions(game).length&&transcript(game.pending)[game.revealed])game=revealNext(game);
  return replyOptions(game).slice(1).map(o=>o.label).join('|');
 };
 assert.ok(!labelsAfter('salary','grade').includes('оценщиков'));
});

test('each subsequent HR line waits, including after skipping and reloading',()=>{
 let previous={...freshGame(),started:true};
 for(const scenario of scenarios){
  let next;
  for(const choice of scenario.choices){
   let game=choose(previous,choice.id,true);
   const visitTurns=()=>{
    game=skipToReply(game);
    while(replyOptions(game).length){
     assert.equal(transcript(game.pending)[game.revealed].from,'hr');
     assert.equal(revealNext(game),game);
     assert.equal(skipToReply(game),game);
     assert.equal(closeCase(game),game);
     assert.deepEqual(restore(JSON.stringify(game)),game);
     // After a humane decision the matching humane exit is hidden, so "continue" may be the only option.
     assert.ok(replyOptions(game).length>=1);
     assert.equal(replyOptions(game)[0].id,'continue');
     for(const reply of replyOptions(game).slice(1)){
      const diverted=sendReply(game,reply.id);
      const closed=closeCase(skipToReply(diverted));
      const messages=transcript(closed.records.at(-1));
      assert.deepEqual(messages.slice(0,game.revealed),transcript(game.pending).slice(0,game.revealed));
      assert.deepEqual(messages.slice(game.revealed).map(m=>m.from),['hr','employee','system']);
      assert.deepEqual(restore(JSON.stringify(closed)),closed);
      assert.notEqual(messages.at(-1).text,choice.event);
      assert.equal(closed.records.length,previous.records.length+1);
     }
     game=skipToReply(sendReply(game,'continue'));
    }
   };
   visitTurns();
   if(choice.followup){
    assert.equal(transcript(game.pending).at(-1).text,choice.event);
    for(const followup of choice.followup){
     const boundary=game;
     game=chooseFollowup(boundary,followup.id);
     visitTurns();
     assert.equal(transcript(game.pending).at(-1).text,followup.event);
     assert.notEqual(closeCase(game),game);
     game=boundary;
    }
    game=chooseFollowup(game,choice.followup[0].id);
    visitTurns();
   }
   next=closeCase(game);
   assert.equal(next.records.length,previous.records.length+1);
  }
  previous=next;
 }
 assert.equal(previous.records.length,25);
});

test('agreeing to a raise after the objection changes history and metrics',()=>{
 const game=skipToReply(choose({...freshGame(),started:true},'review',true));
 const pending=sendReply(game,1);
 assert.deepEqual(restore(JSON.stringify(pending)),pending);
 const closed=closeCase(skipToReply(pending));
 assert.equal(metricsFor(closed.records).savings,-120000);
 assert.equal(metricsFor(closed.records).helped,1);
 assert.match(transcript(closed.records[0]).at(-1).text,/Прибавка согласована/);
 assert.equal(closeCase(closed),closed);
});

// Полный проход обращения: выбор → все реплики (с ответами/возражениями) → закрытие.
function finishCase(g){
 for(let guard=0;guard<200&&g.pending;guard++){
  const opts=replyOptions(g);
  if(opts.length){g=sendReply(g,opts[0].id);continue;}
  const before=g;g=revealNext(g);
  if(g===before){const sc=currentScenario(g),c=sc.choices.find(x=>x.id===g.pending.choiceId);
   if(c.followup&&!g.pending.followupId){g=chooseFollowup(g,c.followup[0].id);continue;}
   g=closeCase(g);}
 }
 return g;
}

test('входящие: на старте 3 обращения, игрок сам выбирает, после закрытия прилетает новое', ()=>{
 let g={...freshGame(),started:true};
 assert.deepEqual(inboxFor(g).map(s=>s.id),scenarios.slice(0,3).map(s=>s.id));
 g=selectCase(g,scenarios[2].id);
 assert.equal(currentScenario(g).id,scenarios[2].id);
 g=leaveCase(g);assert.equal(g.activeId,null);
 g=selectCase(g,'нет-такого');assert.equal(g.activeId,null);
 g=selectCase(g,scenarios[2].id);
 g=choose(g,scenarios[2].choices[1].id,true);
 assert.equal(selectCase(g,scenarios[0].id).activeId,scenarios[2].id,'нельзя бросить обращение посреди переписки');
 assert.equal(leaveCase(g),g);
 g=finishCase(g);
 assert.equal(g.records.at(-1).scenarioId,scenarios[2].id);
 assert.equal(g.activeId,null);
 assert.deepEqual(inboxFor(g).map(s=>s.id),[scenarios[0].id,scenarios[1].id,scenarios[3].id]);
 const back=restore(JSON.stringify(g));
 assert.deepEqual(back.records,g.records,'непоследовательный порядок закрытия переживает перезагрузку');
});

test('входящие: любой порядок проходит все 25, без пустых и дублей', ()=>{
 let g={...freshGame(),started:true};
 for(let i=0;i<scenarios.length;i++){
  const inbox=inboxFor(g);assert.ok(inbox.length>0&&inbox.length<=3);
  const pick=inbox.at(-1);g=selectCase(g,pick.id);
  g=finishCase(choose(g,pick.choices[i%3].id,true));
 }
 assert.equal(g.records.length,scenarios.length);
 assert.equal(new Set(g.records.map(r=>r.scenarioId)).size,scenarios.length);
 assert.equal(inboxFor(g).length,0);
 assert.equal(restore(JSON.stringify(g)).records.length,scenarios.length);
});

test('входящие: сохранение с обращением, которое ещё не пришло, отклоняется', ()=>{
 const fake={...freshGame(),started:true,records:[{scenarioId:scenarios[10].id,choiceId:scenarios[10].choices[0].id}]};
 assert.equal(restore(JSON.stringify(fake)).records.length,0);
});

test('отсылка к Performance Review Алексея работает при любом порядке', ()=>{
 const rating=scenarios.find(s=>s.id==='rating'),salary=scenarios.find(s=>s.id==='salary');
 if(!rating||!salary)return;
 assert.match(openingFor(rating,[{scenarioId:'x',choiceId:'y'},{scenarioId:'salary',choiceId:'review'}])[0],/47 оценщиков/);
});
