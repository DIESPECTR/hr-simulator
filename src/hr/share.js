const wrap=(ctx,text,x,y,width,lineHeight)=>{
 let line='';for(const word of text.split(/\s+/)){const next=line?`${line} ${word}`:word;if(ctx.measureText(next).width>width&&line){ctx.fillText(line,x,y);y+=lineHeight;line=word;}else line=next;}if(line){ctx.fillText(line,x,y);y+=lineHeight;}return y;
};
export async function createResultCard({title,text,metrics}){
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
 const c=canvas.getContext('2d');if(!c)throw new Error('Экспорт недоступен в этом браузере.');
 c.fillStyle='#111d2e';c.fillRect(0,0,1080,1350);c.fillStyle='#8faed9';c.font='500 27px system-ui';c.fillText('СИМУЛЯТОР HR / PEOPLE',72,94);
 c.fillStyle='#fff';c.font='700 68px system-ui';let y=wrap(c,'СИМУЛЯТОР HR',72,210,936,82);
 c.fillStyle='#9cb6d9';c.font='500 36px system-ui';y=wrap(c,title,72,y+60,936,48);
 c.fillStyle='#e2e8f0';c.font='400 32px system-ui';y=wrap(c,text,72,y+35,936,48);
 y=Math.max(y+55,930);c.fillStyle='#70ddba';c.font='700 57px system-ui';c.fillText(`${metrics.happiness}% счастья`,72,y);c.fillStyle='#c1cbd9';c.font='400 28px system-ui';c.fillText(`${metrics.closed} обращений закрыто · ${metrics.initiatives} инициатив`,72,y+60);
 c.fillStyle='#8191a8';c.font='400 25px system-ui';wrap(c,'Мы вас услышали. Лучше бы вы молчали.',72,1240,936,36);c.fillText('Сатирическая игра · Все персонажи вымышлены',72,1290);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Не удалось создать изображение.');
 return {url:URL.createObjectURL(blob),filename:'otdel-zaboty.png'};
}
