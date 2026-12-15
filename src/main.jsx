import React from 'react';
import {createRoot} from 'react-dom/client';
const translator=location.pathname.startsWith('/translator');
async function boot(){
 const [{default:App}]=await Promise.all([
  translator?import('./App.jsx'):import('./hr/Game.jsx'),
  translator?import('./styles.css'):import('./hr/game.css')
 ]);
 if(translator){
  document.title='С УВАЖЕНИЕМ. — переводчик для всех';
  document.querySelector('meta[name="description"]').content='Переводчик для всех, кого заебали. Пишите как чувствуете. Отправляйте как положено.';
 }
 createRoot(document.getElementById('root')).render(<App/>);
}
boot();
