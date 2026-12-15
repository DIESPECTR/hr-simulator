// Мобильное e2e-прохождение всей игры (390x844, touch).
// Запуск: node tests/e2e/mobile_playthrough.mjs [url] [choiceOffset]
// Проверяет: старт, входящие, выбор обращения, реплики по очереди без зависаний,
// уведомление о новом обращении, переполнение по горизонтали, размер тап-зон, ошибки консоли, финал.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const { chromium } = require(`${os.homedir()}/.npm/_npx/fd3bca3c548369c0/node_modules/playwright`);

const URL_ = process.argv[2] || 'http://localhost:3000/hr';
const OFFSET = Number(process.argv[3] || 0);
// REPLY: 'continue' — всегда идём по основной ветке; 'exit0'/'exit1' — в первой развилке реплик берём альтернативный ответ №0/№1.
const REPLY = process.argv[4] || 'continue';
const LABEL = process.env.LABEL || `${OFFSET}_${REPLY}`;
const SHOTS = new URL('../../.temp/e2e/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU' });
const page = await ctx.newPage();
const errors = [], issues = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));

await page.goto(URL_);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.welcome-start');
await page.screenshot({ path: SHOTS + '00_welcome.png' });
await page.tap('.welcome-start');
await page.waitForSelector('.inbox-screen');
await page.screenshot({ path: SHOTS + '01_inbox.png' });

const layoutCheck = async label => {
  const r = await page.evaluate(() => {
    const out = { overflowX: document.documentElement.scrollWidth > innerWidth + 1, small: [], panelRatio: 0 };
    for (const b of document.querySelectorAll('button,a')) {
      const rc = b.getBoundingClientRect();
      if (rc.width && rc.height && rc.bottom > 0 && rc.top < innerHeight && (rc.height < 36 || rc.width < 36)) out.small.push((b.getAttribute('aria-label') || b.textContent).trim().slice(0, 30) + ` ${Math.round(rc.width)}x${Math.round(rc.height)}`);
    }
    const p = document.querySelector('.decision-panel'); if (p) out.panelRatio = +(p.getBoundingClientRect().height / innerHeight).toFixed(2);
    return out;
  });
  if (r.overflowX) issues.push(`${label}: горизонтальный скролл`);
  if (r.panelRatio > 0.6) issues.push(`${label}: панель решений занимает ${Math.round(r.panelRatio * 100)}% экрана`);
  return r;
};

const firstLayout = await layoutCheck('inbox');
const intro = await page.$('.intro-note button');
if (intro) await intro.tap();

const timings = [];
for (let n = 0; n < 25; n++) {
  const inboxCount = await page.$$eval('.inbox-card', els => els.length);
  if (!inboxCount) { issues.push(`шаг ${n}: пустые входящие`); break; }
  const cards = await page.$$('.inbox-card');
  await cards[(n + OFFSET) % cards.length].tap();
  await page.waitForSelector('.chat-header');
  if (n === 0) await page.screenshot({ path: SHOTS + '02_chat.png' });
  const lay = await layoutCheck('chat#' + n);
  if (n === 0) Object.assign(firstLayout, { chatSmall: lay.small, chatPanel: lay.panelRatio });
  const choices = await page.$$('.decision-panel .choices button');
  // Ветка зависит от номера обращения, а не от порядка: прогоны с OFFSET 0/1/2 покрывают все 75 веток.
  const caseNo = await page.$eval('.case-id', e => parseInt(e.textContent.replace(/\D/g, ''), 10));
  const branch = (caseNo + OFFSET) % choices.length;
  const t0 = Date.now();
  await choices[branch].tap();
  let last = -1, lastChange = Date.now(), firstLine = null, steps = 0;
  const picks = [];
  while (true) {
    const st = await page.evaluate(() => ({
      n: document.querySelectorAll('.conversation-updates > *').length,
      done: !!document.querySelector('.resolution-actions .primary'),
      opts: document.querySelectorAll('.decision-panel .choices button').length,
      typing: !!document.querySelector('.typing'),
    }));
    if (st.n !== last) { if (last >= 0 && firstLine === null) firstLine = Date.now() - t0; last = st.n; lastChange = Date.now(); }
    if (st.done) break;
    if (st.opts) {
      const o = await page.$$('.decision-panel .choices button');
      const labels = await page.$$eval('.decision-panel .choices button', bs => bs.map(b => b.textContent.trim()));
      // Развилка follow-up (Малые Пиздюлины) — по OFFSET; реплики — 0 = продолжить, 1.. = альтернативы.
      const isFollowup = await page.$eval('.decision-panel', p => !!p.querySelector('[data-kind="followup"]') || p.textContent.includes('СОТРУДНИК ВОЗРАЖАЕТ'));
      let idx = 0;
      if (isFollowup || !REPLY.startsWith('exit')) idx = isFollowup ? OFFSET % o.length : 0;
      else if (steps === 0) idx = Math.min(o.length - 1, 1 + Number(REPLY.slice(4)));
      picks.push(labels[idx]?.slice(0, 50));
      await o[idx].tap(); steps++; lastChange = Date.now(); await page.waitForTimeout(150); continue;
    }
    if (Date.now() - lastChange > 4000) { issues.push(`шаг ${n}: переписка зависла на ${st.n} репликах (typing=${st.typing})`); break; }
    if (steps > 60) { issues.push(`шаг ${n}: бесконечный цикл`); break; }
    await page.waitForTimeout(100);
  }
  const caseTime = Date.now() - t0;
  const name = await page.$eval('.chat-header h1', e => e.textContent);
  const tail = await page.evaluate(() => {
    const ms = [...document.querySelectorAll('.conversation-updates > *')];
    const empty = ms.filter(m => !m.textContent.trim()).length;
    const clipped = ms.filter(m => m.scrollWidth > m.clientWidth + 2).length;
    return { lines: ms.length, empty, clipped, last: ms.at(-1)?.textContent.trim().slice(0, 90), text: ms.map(m => m.textContent.trim().replace(/\s+/g, ' ')) };
  });
  // бабл не должен уходить за правый край экрана
  const offscreen = await page.evaluate(() => [...document.querySelectorAll('.conversation-updates > *')].filter(m => m.getBoundingClientRect().right > innerWidth + 1).length);
  if (offscreen) issues.push(`шаг ${n} ${name}: ${offscreen} сообщений за краем экрана`);
  if (tail.empty) issues.push(`шаг ${n} ${name}: пустых сообщений ${tail.empty}`);
  if (tail.clipped) issues.push(`шаг ${n} ${name}: текст вылезает в ${tail.clipped} сообщениях`);
  await page.screenshot({ path: SHOTS + `case_${LABEL}_${String(caseNo).padStart(2, '0')}.png` });
  timings.push({ n, caseNo, name, branch, ms: caseTime, firstLine, replies: steps, picks, ...tail });
  if (n === 0) await page.screenshot({ path: SHOTS + '03_resolved.png' });
  // после первого обращения ускоряем темп, как сделал бы повторный игрок
  if (n === 0) await page.tap('.game-footer button');
  await page.tap('.resolution-actions .primary');
  await page.waitForTimeout(200);
  const toast = await page.$eval('.toast', e => e.textContent).catch(() => null);
  if (n < 22 && !toast?.includes('Новое обращение')) issues.push(`шаг ${n}: нет уведомления о новом обращении (${toast})`);
  if (n === 0) await page.screenshot({ path: SHOTS + '04_toast.png' });
  if (n === 24) break;
  if (!(await page.$('.inbox-screen'))) issues.push(`шаг ${n}: после закрытия не вернулись во входящие`);
}
await page.waitForSelector('.ending-screen', { timeout: 3000 }).catch(() => issues.push('финал не показан'));
const ending = await page.$eval('.ending-screen h1', e => e.textContent).catch(() => null);
await page.screenshot({ path: SHOTS + '05_ending.png' });
// перезагрузка сохраняет финал; сейв кладём рядом со скринами для разбора
const saveDump = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
(await import('node:fs')).writeFileSync(SHOTS + `save_${LABEL}.json`, saveDump);
await page.reload();
await page.waitForSelector('.ending-screen h1', { timeout: 8000 }).catch(() => {});
const endingAfterReload = await page.$eval('.ending-screen h1', e => e.textContent).catch(() => null);
// кнопки финала: поделиться и новая игра
const endButtons = await page.$$eval('.ending-screen button', bs => bs.map(b => b.textContent.trim()));
await page.screenshot({ path: SHOTS + `ending_${LABEL}.png` });
const newGame = await page.$('.ending-screen button:has-text("Нов"), .ending-screen button:has-text("Заново"), .ending-screen button:has-text("ещё")');
if (newGame) { await newGame.tap(); await page.waitForSelector('.welcome-start, .inbox-screen', { timeout: 5000 }).catch(() => issues.push('новая игра не стартует')); }
else issues.push('на финале нет кнопки новой игры: ' + endButtons.join(' | '));
if (endingAfterReload !== ending) issues.push('после перезагрузки финал потерян');

console.log(JSON.stringify({ ending, endButtons, errors, issues, layout: firstLayout, timings }, null, 1));
await browser.close();
