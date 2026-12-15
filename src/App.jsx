import React,{useState,useEffect,useRef,useCallback} from 'react';
import {BriefcaseBusiness,Users,Building2,Languages,Sun,Moon,History,MessageCircle,Sparkles,ArrowRight,ArrowLeftRight,Copy,Check,ShieldCheck,LockKeyhole,Trash2,SlidersHorizontal,RotateCw,Share2,LoaderCircle,ChevronRight,Heart,Info,Zap,House,GraduationCap,Handshake,Volume2,Pencil} from 'lucide-react';
import {recipients,workRoles,politeExamples,findPoliteExample} from './recipients.js';
import {modes,examples,findExample} from './examples.js';
import {reportDemo,reportExamples,findReportExample} from './reportExamples.js';
import {readHistory,saveHistory,readTheme,saveTheme} from './storage.js';
import {Brand,Modal,Examples,ShareCard,TranslationTargets,satireNotice} from './components.jsx';
const recipientTiles=[
 {id:'work',label:'Работа',Icon:BriefcaseBusiness},
 {id:'partner',label:'Партнёр',Icon:Heart},
 {id:'family',label:'Родители',Icon:House},
 {id:'school',label:'Школа',Icon:GraduationCap},
 {id:'friends',label:'Друзья',Icon:Handshake},
 {id:'clients',label:'Клиенты',Icon:MessageCircle},
 {id:'neighbors',recipient:'other',detail:'Сосед сверху',label:'Соседи',Icon:Volume2},
 {id:'other',label:'Свой вариант',Icon:Pencil},
];
const modeIcons=[BriefcaseBusiness,Users,Building2,Languages];
const levels=['Почти человек','Корпоративный сотрудник','HR-директор 3000'];
const statuses=['Удаляем искренность…','Подавляем желание уволиться…','Добавляем командную синергию…','Заменяем мат на профессиональный рост…','Повышаем стрессоустойчивость текста…','Вставляем уважение там, где его нет…','Проверяем совместимость с LinkedIn…'];
const politeStatuses=['Подбираем слова…','Сохраняем смысл и границы…','Добавляем уважение, убираем лишнее…'];
const reportStatuses=['Актуализируем контекст…','Синхронизируем ожидания…','Формируем стратегическую интерпретацию…'];
const chatDemoIds={hr:2,colleagues:13,boss:20,reverse:36};
const chatDemo=mode=>examples.find(e=>e.id===chatDemoIds[mode]);
export default function App(){
 const [target,setTarget]=useState('polite');
 const [mode,setMode]=useState('colleagues');
 const isReport=target==='report',isPolite=target==='polite',isReverse=target==='chat'&&mode==='reverse';
 const [recipient,setRecipient]=useState('partner'),[recipientDetail,setRecipientDetail]=useState(''),[workRole,setWorkRole]=useState('colleagues');
 const recipientRef=useRef(null);
 const manualDraft=useRef(false);
 const [text,setText]=useState(politeExamples[0].input);
 const [level,setLevel]=useState(2),[result,setResult]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [ai,setAi]=useState(null),[theme,setTheme]=useState(readTheme),[history,setHistory]=useState(readHistory),[modal,setModal]=useState(null);
 const [toast,setToast]=useState(''),[expanded,setExpanded]=useState(false),[status,setStatus]=useState(0),[copied,setCopied]=useState(false);
 const requestRef=useRef(null),version=useRef(0),inputRef=useRef(null),toastTimer=useRef(null),copyTimer=useRef(null);
 useEffect(()=>{
  const input=inputRef.current;
  let start=null;
  const reset=()=>{start=null;};
  function begin(e){
   reset();
   if(document.activeElement!==input || e.touches.length!==1 || input.contains(e.target) || e.target.closest?.('input,textarea,[contenteditable=true]'))return;
   const {clientX:x,clientY:y}=e.touches[0];start={x,y};
  }
  function move(e){
   if(!start || e.touches.length!==1 || document.activeElement!==input)return reset();
   const dx=Math.abs(e.touches[0].clientX-start.x),dy=Math.abs(e.touches[0].clientY-start.y);
   if(dy>24 && dy>dx){reset();input.blur();}
  }
  const handlers={touchstart:begin,touchmove:move,touchend:reset,touchcancel:reset};
  for(const [type,fn] of Object.entries(handlers))document.addEventListener(type,fn,{passive:true,capture:true});
  return ()=>{for(const [type,fn] of Object.entries(handlers))document.removeEventListener(type,fn,true);};
 },[]);
 const closeModal=useCallback(()=>setModal(null),[]);
 const notify=useCallback(message=>{setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),4200);},[]);
 useEffect(()=>{document.body.dataset.theme=theme;saveTheme(theme);},[theme]);
 useEffect(()=>{const controller=new AbortController();fetch('/api/status',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>setAi(typeof data?.ai==='boolean'?data.ai:undefined)).catch(()=>{if(!controller.signal.aborted)setAi(undefined);});return()=>controller.abort();},[]);
 const loadingStatuses=isReport?reportStatuses:isPolite?politeStatuses:statuses;
 useEffect(()=>{if(!loading)return;setStatus(0);const timer=setInterval(()=>setStatus(s=>(s+1)%loadingStatuses.length),550);return()=>clearInterval(timer);},[loading,loadingStatuses]);
 useEffect(()=>()=>{requestRef.current?.abort();clearTimeout(toastTimer.current);clearTimeout(copyTimer.current);},[]);
 function cancel(){version.current++;requestRef.current?.abort();setLoading(false);setError('');setCopied(false);}
 function editText(value){manualDraft.current=true;cancel();setText(value);setResult(null);}
 function changeTarget(next){
  if(next===target)return;
  cancel();setTarget(next==='reverse'?'chat':next);if(next==='reverse')setMode('reverse');setResult(null);setExpanded(false);setModal(null);
  if(!manualDraft.current)setText(next==='report'?reportDemo.input:next==='reverse'?chatDemo('reverse').input:politeExamples.find(e=>e.recipient===recipient).input);
 }
 function changeMode(next){cancel();setTarget('chat');setMode(next);setResult(null);setExpanded(false);if(!manualDraft.current)setText(chatDemo(next).input);if(next==='hr')notify('Режим собеседования активирован. Искренность временно отключена.');}
 function chooseRecipient(tile){cancel();setTarget('polite');setRecipient(tile.recipient||tile.id);setRecipientDetail(tile.detail||'');setResult(null);setExpanded(false);}
 function changeContext(value){cancel();setRecipientDetail(value);setResult(null);}
 function changeWorkRole(next){cancel();setWorkRole(next);setResult(null);}
 function usePoliteStyle(){cancel();setTarget('polite');setResult(null);if(!manualDraft.current)setText(politeExamples.find(e=>e.recipient==='work'&&e.workRole===workRole).input);}
 function selectExample(example){manualDraft.current=false;cancel();if(isPolite){setRecipient(example.recipient);setRecipientDetail(example.recipientDetail||'');if(example.workRole)setWorkRole(example.workRole);}else if(!isReport)setMode(example.mode);setText(example.input);setResult(null);if(!window.matchMedia('(max-width: 560px)').matches)inputRef.current?.focus({preventScroll:true});document.getElementById('translator')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}
 function randomExample(){const candidates=modeExamples.filter(e=>e.input!==text);const pool=candidates.length?candidates:modeExamples;if(pool.length)selectExample(pool[Math.floor(Math.random()*pool.length)]);}
 function changeLevel(next){cancel();setLevel(next);setResult(null);if(next===3)notify('Внимание: ваш текст может быть опубликован в LinkedIn.');}
 async function runTranslation(action='translate',override={}){
  const sourceText=override.text??text,sourceMode=override.mode??mode,sourceLevel=override.level??level;
  if(!sourceText.trim()){setError(isReport?'Сначала опишите ситуацию.':'Сначала напишите, что вы на самом деле думаете.');inputRef.current?.focus();return;}
  if(sourceText.length>6000){setError('Максимум — 6000 символов. Даже у корпоративного терпения есть предел.');return;}
  if(isPolite&&recipient==='other'&&!recipientDetail.trim()){setError('Укажите, кому пишем, в поле «Кто именно?».');recipientRef.current?.focus();return;}
  const sourceTarget=override.target??target;
  cancel();const id=version.current;const controller=new AbortController();requestRef.current=controller;setLoading(true);
  try{
   let data;
   const example=sourceTarget==='report'?findReportExample(sourceText):sourceTarget==='polite'?findPoliteExample(sourceText,recipient,recipientDetail,workRole):findExample(sourceText,sourceMode);
   if(ai===false&&example&&action==='translate'){
    data={text:example.output,source:'demo',notice:'Готовый пример · не AI'};
   }else{
    const response=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sourceTarget==='report'?{target:sourceTarget,text:sourceText}:sourceTarget==='polite'?{target:sourceTarget,text:sourceText,recipient,recipientDetail,workRole,action,previous:result?.text||''}:{target:sourceTarget,text:sourceText,mode:sourceMode,level:sourceLevel,action,previous:result?.text||''}),signal:controller.signal});
    data=await response.json();if(!response.ok)throw Error(data.error||'Не удалось выполнить перевод.');
   }
   if(id!==version.current)return;
   const entry={...data,target:sourceTarget,input:sourceText,mode:sourceMode,level:sourceLevel,...(sourceTarget==='polite'?{recipient,recipientDetail,workRole}:{}),time:Date.now()};setResult(entry);
   if(sourceTarget==='report')return;
   const updated=[entry,...history.filter(item=>item.input!==entry.input||item.text!==entry.text||item.mode!==entry.mode||item.target!==entry.target||item.recipient!==entry.recipient||item.recipientDetail!==entry.recipientDetail||item.workRole!==entry.workRole)].slice(0,30);
   setHistory(updated);if(!saveHistory(updated))notify('Перевод готов, но браузер не разрешил сохранить историю.');
  }catch(err){if(err.name!=='AbortError'&&id===version.current)setError(err instanceof TypeError?'Связь потеряна. Ваш текст на месте — попробуйте ещё раз.':err instanceof SyntaxError?'Сервер вернул некорректный ответ. Ваш текст на месте — попробуйте ещё раз.':err.message||'Не удалось выполнить перевод. Ваш текст на месте — попробуйте ещё раз.');}
  finally{if(id===version.current)setLoading(false);}
 }
 async function copy(value=result?.text){
  if(!value)return;
  const id=version.current;
  try{await navigator.clipboard.writeText(value);if(id!==version.current)return;setCopied(true);clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopied(false),2500);notify('Скопировано. Можно отправлять.');}
  catch{if(id===version.current)notify('Копирование недоступно. Выделите текст и скопируйте вручную.');}
 }
 function reverseResult(){manualDraft.current=true;const value=result.text;cancel();setTarget('chat');setMode('reverse');setText(value);setResult(null);setExpanded(false);runTranslation('translate',{text:value,mode:'reverse',target:'chat'});}
 function stronger(){const next=Math.min(3,level+1);setLevel(next);runTranslation('stronger',{level:next});}
 function restore(entry){manualDraft.current=true;cancel();setTarget(entry.target==='polite'?'polite':'chat');setRecipient(entry.recipient||'work');setRecipientDetail(entry.recipientDetail||'');setWorkRole(entry.workRole||'colleagues');setMode(entry.mode);setText(entry.input);setLevel(entry.level);setResult(entry);setModal(null);setExpanded(false);}
 async function share(){const value=`С УВАЖЕНИЕМ.\n\nЧто я думаю:\n${result.input}\n\nЧто я отправлю:\n${result.text}${result.target!=='polite'&&result.mode==='reverse'?'\n\n'+satireNotice:''}`;if(navigator.share){try{await navigator.share({title:'С УВАЖЕНИЕМ.',text:value});}catch(e){if(e.name!=='AbortError')notify('Не удалось поделиться. Скопируйте текст или сохраните PDF.');}}else{await copy(value);}}
 const modeExamples=isReport?reportExamples:isPolite?politeExamples.filter(e=>e.recipient===recipient):examples.filter(e=>e.mode===mode);
 const preview=!result&&!loading?(isReport?findReportExample(text):isPolite?findPoliteExample(text,recipient,recipientDetail,workRole):findExample(text,mode)):null;
 const translateButton=<button className="primary" disabled={loading||!text.trim()} onClick={()=>runTranslation()}>{loading?<LoaderCircle size={15} className="spinner"/>:<Sparkles size={15}/>} {isReport?'ПРЕВРАТИТЬ В ТОЧКУ РОСТА':loading?'Дипломатия в процессе…':isReverse?'НА ЧЕЛОВЕЧЕСКИЙ':'ПЕРЕВЕСТИ С УВАЖЕНИЕМ'}{!loading&&<ArrowRight size={15}/>}</button>;
 return <>
  <header className="topbar"><a href="#" aria-label="С УВАЖЕНИЕМ. — главная"><h1>С УВАЖЕНИЕМ.</h1></a><span className="app-version">2.0</span><nav className="top-links" aria-label="Основная навигация"><a href="#examples">Примеры</a><button className="text-btn" onClick={()=>setModal('about')}>О проекте</button><span className="top-divider"/>{!isReport&&<button className="text-btn history-button" onClick={()=>setModal('history')}><History size={14}/>История{history.length>0&&<span className="history-count">{history.length}</span>}</button>}<button className="icon-btn" onClick={()=>setTheme(t=>t==='light'?'dark':'light')} aria-label={theme==='light'?'Включить тёмную тему':'Включить светлую тему'}>{theme==='light'?<Moon size={17}/>:<Sun size={17}/>}</button></nav></header>
  <main>
   <div className="app-intro"><p>Переводчик для всех, кого заебали.</p><p className="intro-help">Напишите всё, что думаете. Мы поможем сказать это так, чтобы не пришлось потом извиняться.</p></div>
   <section id="translator" data-target={target} aria-label="Переводчик сообщений">
    <TranslationTargets target={isReverse?'reverse':isReport?'report':'polite'} onChange={changeTarget}/>
    <p className={`target-description ${!isReport&&!isReverse?'sr-only':''}`} id="target-description" aria-live="polite"><strong>{isReport?'Переводчик на корпоративный ебланский':isReverse?'С корпоративного на человеческий':'Переводчик для всех, кого заебали.'}</strong><span>{isReport?'Когда надо сказать что-то умное и непонятное.':isReverse?'Убираем синергию. Оставляем смысл.':'Напишите всё, что думаете. Мы поможем сказать это так, чтобы не пришлось потом извиняться'}</span></p>
    {!isReport&&!isReverse&&<section className="recipient-picker" aria-labelledby="recipient-heading">
     <h2 id="recipient-heading">Кто вас сегодня заебал?</h2>
     <div className="recipient-tiles" role="group" aria-label="Кому пишем?">{recipientTiles.map(tile=>{
      const selected=tile.id==='neighbors'?recipient==='other'&&recipientDetail==='Сосед сверху':tile.id==='other'?recipient==='other'&&recipientDetail!=='Сосед сверху':recipient===tile.id;
      return <button key={tile.id} type="button" data-recipient={tile.id} aria-pressed={selected} onClick={()=>chooseRecipient(tile)}><tile.Icon size={18}/><span>{tile.label}</span>{selected&&<Check size={14} className="tile-check"/>}</button>;
     })}</div>
     {isPolite&&recipient==='work'&&<div className="recipient-controls"><label htmlFor="work-role">Кому на работе?<select id="work-role" value={workRole} onChange={e=>changeWorkRole(e.target.value)}>{workRoles.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></label></div>}
     {isPolite&&(recipient==='other'?<div className="recipient-controls"><label htmlFor="recipient-detail">Кто именно?<input id="recipient-detail" ref={recipientRef} value={recipientDetail} maxLength={160} required placeholder="Например, сосед сверху" onChange={e=>changeContext(e.target.value)}/></label></div>:<details className="recipient-extra"><summary>Уточнить адресата{recipientDetail?' · '+recipientDetail:''}</summary><div className="recipient-controls"><label htmlFor="recipient-detail">Кто именно? (необязательно)<input id="recipient-detail" value={recipientDetail} maxLength={160} placeholder={recipient==='school'?'Например, родитель ученика':recipient==='family'?'Например, мама':'Кому и в какой ситуации'} onChange={e=>changeContext(e.target.value)}/></label></div></details>)}
    </section>}
    {!isReport&&!isReverse&&recipient==='work'&&<details className="work-settings" open={!isPolite||undefined}><summary>Прежние рабочие настройки {isPolite?'':'· включены'}</summary><p>Корпоративный стиль, HR, коллеги и начальство. Настройки применяются только к рабочему переводу.</p><button className="secondary" aria-pressed={isPolite} onClick={usePoliteStyle}>Обычный вежливый тон</button>
    {<div className="mode-tabs" role="group" aria-label="Режим перевода">{modes.filter(m=>m.id!=='reverse').map((m,i)=>{const Icon=modeIcons[i];return <button key={m.id} className={`mode-tab ${!isPolite&&mode===m.id?'active':''}`} aria-pressed={!isPolite&&mode===m.id} onClick={()=>changeMode(m.id)}><span className="mode-icon"><Icon size={17}/></span><span><b>{m.label}</b><small>{m.description}</small></span>{!isPolite&&mode===m.id&&<span className="selected-dot"/>}</button>;})}</div>}
    </details>}
    {isReverse&&<div className="warning"><Info size={13}/> {satireNotice}</div>}
    <div className="translator">
     <div className="editor-grid">
      <section className="input-panel"><div className="panel-title"><h2 id="input-label"><MessageCircle size={15}/>{isReport?'Как всё было на самом деле':isReverse?'Что вам написали?':'Что хотите сказать на самом деле?'}</h2><button className="icon-btn" aria-label="Очистить поле" title="Очистить поле" disabled={!text&&!result} onClick={()=>{editText('');notify('Все обвинения уничтожены.');inputRef.current?.focus();}}><Trash2 size={14}/></button></div><textarea ref={inputRef} aria-labelledby="input-label" aria-describedby="input-help" value={text} maxLength={6000} placeholder={isReport?'Опишите ситуацию без корпоративных формулировок…':isReverse?'Вставьте сообщение, в котором слишком много синергии…':'Пишите как чувствуете. Можно с матом'} onChange={e=>editText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!loading)runTranslation();}}}/><div className="input-meta"><span id="input-help"><LockKeyhole size={10}/>{isReport?'Без канцелярита. Его добавим мы.':'Не переживайте, здесь можно говорить правду.'}</span><span>{text.length.toLocaleString('ru-RU')} / 6 000</span></div></section>
      <div className="mobile-translate">{translateButton}</div>
      {(result||preview||loading)&&<section className="output-panel" aria-busy={loading} aria-labelledby="output-label"><div className="panel-title"><h2 id="output-label"><Sparkles size={15}/>{isReport?'Репутационные риски оптимизированы':isReverse?'А теперь — по-человечески':'Версия, которую можно отправить'}</h2><span className="panel-label">{isReport?'АДАПТИРОВАННАЯ ФОРМУЛИРОВКА':isReverse?'БЕЗ ФИЛЬТРОВ':'БЕЗОПАСНО ДЛЯ ЧАТА'}</span></div><div aria-live="polite" className={loading||(!result&&!preview)?'result-placeholder':undefined}>{loading?<><span className="placeholder-icon"><LoaderCircle className="spinner" size={20}/></span><span className="loading-text">{isReverse?'Расшифровываем синергию…':loadingStatuses[status%loadingStatuses.length]}</span></>:result?<p key={result.time} className="result-text">{result.text}</p>:preview?<><p key={preview.id} className="result-text preview-text">{preview.output}</p><p className="source-label preview-label">{isReport||isPolite?'Готовый пример · не AI':'Готовый пример · не AI · уровень тона не применяется'}</p></>:<><span className="placeholder-icon"><Sparkles size={21}/></span><p>{isReport?'Здесь появится версия для отчёта.':'Здесь появится версия, которую можно отправить.'}</p><small>{isReport?'Меняется подача, не факты.':'Тот же смысл. Спокойнее и понятнее.'}</small></>}</div>
       {result&&!loading&&(isReport?<><div className="result-meta"><button className="secondary" onClick={()=>copy()}>{copied?<Check size={12}/>:<Copy size={12}/>} {copied?'Скопировано':'Скопировать для руководства'}</button></div><div className="source-label">{result.source==='demo'?result.notice:'AI-формулировка · сатира. Проверьте факты перед отправкой.'}</div></>:<><div className="result-meta"><span><ShieldCheck size={12}/>{isReverse?'Искренность восстановлена. Почти.':'Смысл и границы — на месте. Проверьте перед отправкой.'}</span><button className="secondary" onClick={()=>copy()}>{copied?<Check size={12}/>:<Copy size={12}/>} {copied?'Скопировано':'Скопировать'}</button></div><div className="result-actions">{!isReverse&&!isPolite&&<button className="secondary" disabled={loading} onClick={stronger}><Sparkles size={11}/>Ещё более корпоративно</button>}<button className="secondary" disabled={loading} onClick={()=>runTranslation('alternative')}><RotateCw size={11}/>Другая формулировка</button><button className="secondary" onClick={()=>setModal('share')} aria-label="Поделиться карточкой"><Share2 size={12}/></button></div><div className="source-label">{result.source==='demo'?result.notice||'Готовый демонстрационный пример':isPolite?'AI-перевод · проверьте смысл перед отправкой.':`AI-перевод · ${levels[result.level-1]}. Проверьте смысл перед отправкой.`}</div></>)}
      </section>}
     </div>
     <div className="translator-footer">{!isReport&&!isPolite&&<div className="level-control"><div className="level-heading"><span><SlidersHorizontal size={12}/>{isReverse?'Уровень сатирической едкости':'Уровень корпоративного лицемерия'}</span><b title="Шуточный показатель, не настоящая метрика">{[12,67,97][level-1]}%</b></div><input aria-label="Уровень корпоративного лицемерия" aria-valuetext={levels[level-1]} type="range" min="1" max="3" step="1" value={level} onChange={e=>changeLevel(Number(e.target.value))}/><div className="level-labels">{levels.map((name,i)=><span key={name} className={level===i+1?'current':''}>{name}</span>)}</div></div>}<div className="translate-area">{translateButton}<small>{ai===false?'Готовые примеры работают без AI. Произвольный текст — с API.':'Без регистрации. Без осуждения. С уважением.'}</small></div></div>
     {error&&<div className="error-message" role="alert">{error}</div>}
    </div>
    <div className="below-editor">{isReport?<span>Я.БЛАН · сатира. Отчёты не сохраняются в истории.</span>:<><span><ShieldCheck size={11}/>История хранится только в вашем браузере.</span>{!isPolite&&mode==='hr'?<button className="text-btn offer-btn" onClick={()=>{changeLevel(3);notify('Мне нужен оффер. Дипломатичность — на максимум. Для генерации нужен AI.');}}><BriefcaseBusiness size={12}/>Мне нужен оффер</button>:result&&!isReverse?<button className="text-btn" onClick={reverseResult}><ArrowLeftRight size={12}/>Вернуть человеческий язык</button>:<button className="text-btn" onClick={randomExample}>Не знаете, с чего начать? Случайный пример<ChevronRight size={12}/></button>}</>}</div>
   </section>
   <details className="examples-drawer" id="examples"><summary>Примеры ситуаций <span className={`service-note ${ai?'online':''}`}><span className="status-dot"/>{ai===null?'Проверяем AI…':ai===undefined?'Статус AI неизвестен':ai?'AI настроен':'Демопримеры · не AI'}</span></summary><Examples items={modeExamples} expanded={expanded} onExpand={()=>setExpanded(v=>!v)} onSelect={selectExample} onRandom={randomExample}/></details>
   <div className="trust-strip"><span><LockKeyhole size={12}/>Без регистрации</span><span><Zap size={12}/>Меньше драмы. Больше понимания.</span><span><Heart size={12}/>Без осуждения.</span></div>
  </main>
  <footer className="site-footer"><Brand/><p>{isReport?'Мы не искажаем действительность. Мы управляем её восприятием.':'Пишите как чувствуете. Отправляйте как положено.'}</p><button className="text-btn" onClick={()=>setModal('about')}>О проекте</button><button className="text-btn" onClick={()=>setModal('privacy')}>Конфиденциальность<ChevronRight size={11}/></button></footer>
  {toast&&<div className="toast" role="status">{toast}</div>}
  {modal==='history'&&<Modal title="История дипломатии" subtitle="Последние 30 переводов. Только в этом браузере." onClose={closeModal}>{history.length?<><div className="history-list">{history.map((entry,i)=><button key={`${entry.time}-${i}`} className="history-item" onClick={()=>restore(entry)}><small>{entry.target==='polite'?(entry.recipientDetail||recipients.find(r=>r.id===entry.recipient)?.label):modes.find(m=>m.id===entry.mode)?.label} · {new Date(entry.time).toLocaleDateString('ru-RU')} · {entry.source==='demo'?'Готовый пример':'AI'}</small><span>{entry.input}</span></button>)}</div><div className="modal-footer"><button className="secondary" onClick={()=>{if(window.confirm('Удалить всю локальную историю?')){setHistory([]);saveHistory([]);notify('Все обвинения уничтожены.');}}}><Trash2 size={14}/>Очистить историю</button></div></>:<div className="empty-history"><History size={30}/><p>Пока всё спокойно.<br/>Ваш первый перевод появится здесь.</p></div>}</Modal>}
  {modal==='share'&&result&&<Modal title="Открытка с уважением" subtitle="Сохраните для друга, который тоже держится." onClose={closeModal}><ShareCard result={result} onCopy={()=>copy(`С УВАЖЕНИЕМ.\n\n${result.input}\n\n${result.text}${isReverse?'\n\n'+satireNotice:''}`)} onShare={share}/></Modal>}
  {modal==='about'&&<Modal title="Серьёзный продукт. Несерьёзная жизнь." onClose={closeModal}><div className="about-body"><p><strong>С УВАЖЕНИЕМ.</strong> — сатирический переводчик для всех, кто знает разницу между «принято» и тем, что хочется написать на самом деле.</p><p>Выберите адресата, напишите честно и настройте тон. AI сохранит мысль и личные границы, подбирая слова для работы, семьи и повседневной жизни. Прежний корпоративный стиль доступен в рабочих настройках. В режиме «Я.БЛАН» переводчик меняет подачу рабочего события, не выдумывая фактов. Готовые примеры работают без AI и явно помечены.</p><p>Без подключённого AI смена уровня не меняет готовую пару. Для произвольных сообщений и альтернатив нужен серверный API-ключ.</p><p>{satireNotice} Перед отправкой проверьте результат: дипломатия не заменяет здравый смысл.</p><p>Быстрый перевод: <kbd>⌘ / Ctrl + Enter</kbd>.</p></div></Modal>}
  {modal==='privacy'&&<Modal title="Искренность — личное дело" onClose={closeModal}><div className="about-body"><p>История последних 30 переводов сохраняется локально в вашем браузере. Её можно удалить в разделе «История» режима «С УВАЖЕНИЕМ.». Отчёты туда не попадают. Регистрации, аналитических трекеров и базы пользовательских сообщений нет.</p><p>Готовые примеры в деморежиме обрабатываются прямо в браузере. Для AI-перевода текст передаётся нашему серверу и настроенному AI-провайдеру. У провайдера могут действовать собственные правила хранения. Не отправляйте пароли, персональные данные и коммерческие секреты.</p><p>Шрифт загружается из Google Fonts. При шаринге ничего не публикуется автоматически — только по вашему действию.</p></div></Modal>}
 </>;
}
