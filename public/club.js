let fulfillment='pickup',avatarVersion=Date.now(),clockOffset=0,heartBusy=false;
const saved=()=>load('guest-favorites',[]);
function favorites(){
  const ids=profile?.alias?profile.favorites:saved();
  return Array.isArray(ids)?drinks.filter(d=>ids.includes(d.id)):[];
}
function heart(){
  const active=favorites().some(d=>d.id===item().id);
  const title=active?t(['Remove from favorites','Прибрати з обраного']):t(['Save to favorites','Додати до обраного']);
  control('#like',title,icon('heart'));
  $('#like').setAttribute('aria-pressed',active);
  $('#like').title=title;
}
async function toggleHeart(){
  if(heartBusy)return;
  heartBusy=true;
  const id=item().id;
  try{
    if(!profile)profile=await api(null,0,true);
    const ids=new Set(favorites().map(d=>d.id)),remove=ids.has(id);
    if(remove)ids.delete(id);else ids.add(id);
    if(profile.alias){
      const state=await api({action:'favorites',favorites:[...ids]});
      if(profile)profile.favorites=state.favorites;
    }else save('guest-favorites',[...ids]);
    heart();
    announce(t(remove?['Removed from favorites','Прибрано з обраного']:['Saved to favorites','Додано до обраного']));
  }catch(e){announce(errorText(e));}
  finally{heartBusy=false;}
}
function favoriteList(){
  const fav=favorites();
  if(!fav.length)return '';
  return `<section class="saved-list"><h3>${t(['Favorites','Обрані напої'])}</h3>
    <div>${fav.map(d=>dataButton('choose',drinks.indexOf(d),d.name,
    `<img src="/img/${d.id}-sm.webp" alt=""><span>${d.name}</span>`)).join('')}</div></section>`;
}
const avatarSrc=avatar=>avatar==='photo'?'/api/avatar?v='+avatarVersion:'/img/'+avatar+'-sm.webp';
function avatarView(){
  return `<div class="me"><img class="avatar" src="${avatarSrc(profile.avatar)}" alt="">
    <div><strong>${escapeText(profile.alias)}</strong>
    <button data-act="avatars">${t(['Change avatar','Змінити аватар'])}</button></div></div>`;
}
function avatarForm(){
  return `<div class="avatars">${drinks.map((d,i)=>dataButton('preset',i,d.name,
    `<img class="avatar" style="background:${d.palette[5]}" src="${avatarSrc(d.id)}" alt="">`,profile.avatar===d.id)).join('')}</div>
    <input type="file" id="upload" accept="image/jpeg,image/png,image/webp" hidden>
    ${mainButton('upload',t(['Choose a photo','Вибрати фото']))}
    <p class="notice">${t(['JPG, PNG or WebP up to 10 MB. The cropped photo is saved to your profile.','JPG, PNG або WebP до 10 МБ. У профілі збережеться квадратне фото.'])}</p>
    <button data-act="back-profile">${t(['Back','Назад'])}</button>`;
}
async function uploadPhoto(file){
  if(!file || file.size>10*1024*1024 || !/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('avatar');
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error('avatar');});
  const canvas=document.createElement('canvas'),s=Math.min(bitmap.width,bitmap.height);
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,256,256);
  ctx.drawImage(bitmap,(bitmap.width-s)/2,(bitmap.height-s)/2,s,s,0,0,256,256);
  bitmap.close();
  const body=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
  if(!body)throw Error('avatar');
  const res=await fetch('/api/avatar',{method:'POST',headers:{'X-Bloop':'demo'},body,signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error('avatar');
  avatarVersion=Date.now();
  profile.avatar='photo';
  showProfile();
}
function showProfile(){
  $('#drawer').dataset.mode='account';
  drawPanel();renderHeader();$('#drawer').scrollTop=0;
}
function loyaltyCard(){
  const stamps=profile.count%10;
  return `<section class="rewards">
    <strong>${t(['Every 10th drink is free','Кожен 10-й напій безкоштовний'])}</strong>
    <div class="stamps" aria-hidden="true">${Array.from({length:10},(_,i)=>
      `<span class="${i<stamps?'earned':''}">${i<stamps?icon('check'):i===9?icon('gift'):i+1}</span>`).join('')}</div>
    <small>${stamps===9?t(['Your next drink is on us!','Наступний напій за наш рахунок!']):
    t(['Drinks collected','Зібрано напоїв'])+' · '+stamps+'/10'}</small></section>`;
}
function savings(){
  if(!profile?.alias)return {discount:0,free:0};
  let count=profile.count,discount=0,free=0;
  for(const row of cart){
    const gifts=Math.floor((count%10+row.quantity)/10);
    free+=gifts;count+=row.quantity;
    discount+=gifts*price({...row,quantity:1});
  }
  return {discount,free};
}
function bill(){
  if(!cart.length)return '';
  const {discount,free}=savings();
  return (discount?`<div class="saving">${icon('gift')} ${t(['Free drinks','Безкоштовні напої'])} × ${free}<b>−${money(discount)}</b></div>`:'')+
    `<div class="row-total">${t(['Total','Разом'])}<strong>${money(cartTotal()-discount)}</strong></div>`;
}
const methodLabel=key=>t(key==='delivery'?['Delivery','Доставка']:['Pickup','Самовивіз']);
function serviceView(){
  return `<div class="service"><h3>${t(['How to get it','Як отримати'])}</h3>
    <div class="segments">${['pickup','delivery'].map((key,i)=>dataButton('service',i,methodLabel(key),
      icon(i?'delivery':'bag')+methodLabel(key),fulfillment===key)).join('')}</div></div>`;
}
function stepLabels(method){
  return [t(['Received','Прийнято']),t(['Mixing','Готуємо']),
    ...(method==='delivery'?[t(['On the way','У дорозі']),t(['Delivered','Доставлено'])]:
      [t(['Ready for pickup','Можна забрати']),t(['Picked up','Отримано'])])];
}
function statusStep(created){
  const seconds=Math.max(0,(Date.now()+clockOffset-created)/1000);
  return seconds<10?0:seconds<30?1:seconds<65?2:3;
}
function statusView(step,method,full){
  const labels=stepLabels(method);
  const heading=`<span class="status-text">${methodLabel(method)} · ${labels[step]}</span>`;
  if(!full)return heading;
  return heading+`<ol class="timeline">${labels.map((label,i)=>
    `<li class="${i<=step?'reached':''}" ${i===step?'aria-current="step"':''}><i></i>${label}</li>`).join('')}</ol>`;
}
function tracker(row,full=false){
  if(!row.method)return '';
  const step=row.stage??statusStep(row.created);
  return `<div class="tracking" aria-live="polite" data-id="${row.stage==null?'':row.id}" data-step="${step}" data-created="${row.created}" data-method="${row.method}" data-full="${+full}">${statusView(step,row.method,full)}</div>`;
}
function lastOrder(){
  if(!receipt)return '';
  return `<button class="last" data-act="receipt">${icon('boxStatus')} ${t(['Track demo order','Статус демозамовлення'])} #${receipt.receipt.id.slice(0,6).toUpperCase()}</button>`;
}
let trackingBusy=false, nextPoll=0;
async function updateStatus(){
  if(document.hidden)return;
  const rows=[...document.querySelectorAll('#drawer[open] .tracking:not([data-step="3"])')];
  const draw=(el,step)=>{
    if(step===+el.dataset.step)return;
    el.dataset.step=step;
    el.innerHTML=statusView(step,el.dataset.method,el.dataset.full==='1');
  };
  for(const el of rows)if(!el.dataset.id)draw(el,statusStep(+el.dataset.created));
  const ids=rows.map(el=>el.dataset.id).filter(Boolean);
  if(!ids.length||trackingBusy||Date.now()<nextPoll)return;
  trackingBusy=true;
  try{
    for(let i=0;i<ids.length;i+=50){
      const response=await fetch('/api/account?track='+ids.slice(i,i+50).join(','),{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!response.ok)break;
      for(const {id,stage} of await response.json()){
        if(receipt?.receipt.id===id)receipt.receipt.stage=stage;
        const order=profile?.orders?.find(o=>o.id===id);
        if(order)order.stage=stage;
        for(const el of rows)if(el.dataset.id===id)draw(el,stage);
      }
    }
  }catch{
    // Keep the last confirmed state while offline.
  }finally{
    nextPoll=Date.now()+5000;
    trackingBusy=false;
  }
}
document.addEventListener('visibilitychange',updateStatus);
setInterval(updateStatus,2000);
