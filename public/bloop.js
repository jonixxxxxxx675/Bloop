const {brand,sizes,sweetness,ice,categories,extras,drinks}=JSON.parse(document.getElementById("catalog").textContent);
const soldOut=()=>t(['Sold out','Немає в наявності']);
const $ = selector => document.querySelector(selector);
const icon = id => `<svg aria-hidden="true" class="icon"><use href="#${id}"/></svg>`;
const money = cents => '$' + (cents / 100).toFixed(2);
const save = (key, value) => {
  try { localStorage.setItem('bloop.' + key, JSON.stringify(value)); } catch {}
};
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('bloop.' + key)) ?? fallback; }
  catch { return fallback; }
}
const query = new URLSearchParams(location.search);
const initial=drinks.findIndex(d=>d.id===(query.get('drink')||location.hash.slice(1)));
const sample=initial===3;
let lang = load('language',0) === 1 ? 1 : 0;
const t = pair => pair[lang];
const base = i => ({i, size:0, sweet:2, ice:1, extra:[], quantity:1});
let order = sample ? {...base(3), size:1, extra:['tapioca'], quantity:2} : base(Math.max(0,initial));
let filter=0, editing=null, toastTimer;
function validRow(o) {
  return o && Number.isInteger(o.i) && drinks[o.i] &&
    Number.isInteger(o.size) && sizes[o.size] &&
    Number.isInteger(o.sweet) && sweetness[o.sweet]!==undefined &&
    Number.isInteger(o.ice) && ice[o.ice] &&
    Array.isArray(o.extra) && o.extra.every(key=>drinks[o.i].extras.includes(key)) &&
    Number.isSafeInteger(o.quantity) && o.quantity>0 && o.quantity<=99 && new Set(o.extra).size===o.extra.length;
}
const storedCart=load('cart-v1',[]);
let cart=Array.isArray(storedCart)?storedCart.filter(validRow).slice(0,100):[];
const item = () => drinks[order.i];
const price = o => (drinks[o.i].price + sizes[o.size][2] +
   o.extra.reduce((sum,key)=>sum+extras[key][1],0)) * o.quantity;
const equal = (a,b) => a.i===b.i && a.size===b.size && a.sweet===b.sweet &&
   a.ice===b.ice && a.extra.join()===b.extra.join();
const dataButton = (action,n,title,content,active) =>
   `<button data-act="${action}" data-value="${n}" aria-label="${title}"${active==null?'':` aria-pressed="${active}"`}>${content}</button>`;
const control = (selector,label,html) => {
  const button=$(selector);
  button.setAttribute('aria-label',label);
  button.innerHTML=html;
};
const mixLabel=()=>t(['Mix your Bloop','Змішай свій Bloop']);
const brandCopy=()=>t([
  'At <b>Bloop</b>, we make bubble tea, smoothies, coffee and hot chocolate. <span>Less ice? Extra boba? Your call.</span>',
  'У <b>Bloop</b> готуємо бабл-ті, смузі, каву й гарячий шоколад. <span>Менше льоду? Більше тапіоки? Вирішуєш ти.</span>'
]);
function renderHeader() {
  $('#brand-copy').innerHTML=brandCopy();
  control('#mix',mixLabel(),mixLabel()+icon('sliders'));
  document.documentElement.lang=lang?'uk':'en';
  document.title=brand+' · Demo · '+item().name;
  $('#categories').ariaLabel=t(['Drink categories','Категорії напоїв']);
  $('#categories').innerHTML=categories.map((label,i)=>
    dataButton('filter',i,t(label),t(label),filter===i)).join('');
  control('#language',t(['Українська','English']),(lang?'UA':'EN')+icon('chevron'));
  control('#track',profileLabel(),(profile?.alias?'<img class="avatar" alt="" src="'+avatarSrc(profile.avatar)+'">':icon('person'))+profileLabel());
  heart();
  const random=t(['Surprise me','Здивуй мене']);
  control('#surprise',random,icon('dice')+'<span>'+random+'</span>');
  $('#surprise').title=random;
  control('#hamburger',t(['Drinks menu','Меню напоїв']),icon('menu'));
  const count=cart.reduce((n,o)=>n+o.quantity,0), bag=t(['Cart','Кошик']);
  control('#basket',bag+' · '+count,icon('bag')+`<span>${bag}</span><b>${count}</b>`);
  control('#enlarge',t(['Enlarge drink','Збільшити фото']),icon('zoom'));
  control('#dismiss',t(['Close','Закрити']),icon('cross'));
  control('#close',t(['Close','Закрити']),icon('cross'));
}
let activeShot;
async function imageReady(image) {
  try { await image.decode(); }
  catch { return image.complete && image.naturalWidth>0; }
  return true;
}
async function renderScene(animate=false, direction=1) {
  const d=item(), scene=$('#scene');
  if(activeShot?.dataset.drink===d.id)return;
  const next=document.createElement('div');
  activeShot=next;
  next.dataset.drink=d.id;
  $('#enlarge').disabled=true;
  ['edge','middle','glow','accent','wine','tint'].forEach((key,i)=>
    document.documentElement.style.setProperty('--'+key,d.palette[i]));
  const word=d.id.toUpperCase();
  next.className='shot';
  next.style.setProperty('--side',direction);
  next.innerHTML=`
    <svg class="word" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">
      <text x="0" y="215" textLength="640" lengthAdjust="spacingAndGlyphs">${word}</text>
    </svg>
    ${d.garnish.map((image,i)=>`<img class="garnish g${i}" alt="" src="/img/${image}.webp" draggable="false">`).join('')}
    <div class="splash" aria-hidden="true"></div>
    <div class="rig"><div class="cup ${d.id}">
      <img alt="${d.name}" src="/img/${d.id}.webp" width="1122" height="1402" draggable="false" fetchpriority="high">
      <div class="tastes" aria-hidden="true"></div><i class="glint"></i>
      <svg class="print" viewBox="0 0 174 72" aria-hidden="true"><use href="#bloop"/></svg>
    </div></div>`;
  // Keep the entire cup, including the print, off screen until its pixels are ready.
  const image=next.querySelector('.cup > img');
  let ready=await imageReady(image);
  if(activeShot!==next)return;
  if(!ready){
    image.src='/img/'+d.id+'-sm.webp';
    ready=await imageReady(image);
    if(activeShot!==next)return;
  }
  document.body.classList.remove('opening');
  if(!ready){
    activeShot=null;
    scene.replaceChildren();
    announce(t(['Photo unavailable. Tap the drink again.','Фото недоступне. Вибери напій ще раз.']));
    return;
  }
  if(animate && scene.firstElementChild && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    next.classList.add('arriving');
  scene.replaceChildren(next);
  $('#enlarge').disabled=false;
}
async function enlarge(){
  const photo=$('#photo'), shot=activeShot;
  if(!shot?.isConnected || $('dialog[open]'))return;
  const cup=shot.querySelector('.cup').cloneNode(true);
  const closeup=$('.closeup');
  closeup.replaceChildren(cup);
  const ready=await imageReady(cup.querySelector('img'));
  if(!ready || shot!==activeShot || cup!==closeup.firstElementChild || $('dialog[open]'))return;
  $('#photo-title').textContent=item().name;
  photo.showModal();
}
$('#photo').addEventListener('click',()=>$('#photo').close());
$('#photo').addEventListener('close',()=>$('.closeup').replaceChildren());
function renderDetails(animate=false) {
  const d=item(), details=$('#details');
  const [first,second]=d.name.split(' ');
  const roll=$('#surprise');
  details.innerHTML=`
    <div class="eyebrow"><b>0${order.i+1}</b><i></i>${t(categories[d.category])}<button id="food" data-act="info" aria-haspopup="dialog"></button></div>
    <h1>${first} <span>${second}${icon('spark')}</span></h1>
    <p class="tagline">${t(d.tagline)}</p>
    <p class="description">${t(d.description)}</p>
    <div class="ingredients">${d.ingredients.map(label=>`<span>${t(label)}</span>`).join('')}</div>
    <div class="from"><span>${t(['From','Від'])}</span> ${money(d.price)}</div>`;
  $(mobile.matches?'#visual':'.from').append(roll);
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    details.animate([{opacity:.18,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:420,easing:'ease-out'});
}
function renderPicker() {
  $('#flavours').ariaLabel=t(['Choose a drink','Вибрати напій']);
  $('#flavours').innerHTML=dataButton('prev',-1,t(['Previous drink','Попередній напій']),icon('chevron'))+
    drinks.map((d,i)=>dataButton('select',i,d.name,`<span style="--swatch:${d.palette[5]}"><img src="/img/${d.id+'-sm'}.webp" alt="" draggable="false"></span>`,i===order.i)).join('')+
    dataButton('next',1,t(['Next drink','Наступний напій']),icon('chevron'));
}
function stepper(o,index='') {
  return `<div class="stepper" data-index="${index}">
    <button data-act="less" aria-label="${t(['Decrease quantity','Зменшити кількість'])}" ${o.quantity<=1?'disabled':''}>${icon('minus')}</button>
    <b>${o.quantity}</b>
    <button data-act="more" ${o.quantity>=99?'disabled':''} aria-label="${t(['Increase quantity','Збільшити кількість'])}">${icon('plus')}</button>
  </div>`;
}
function renderTotal() {
  syncDrink();
  const size=sizes[order.size], amount=size[0]+' · '+size[1]+t([' ml',' мл']);
  const change=t(['Customize','Налаштувати']);
  control('.customize',change+' '+amount,icon('sliders')+change+'<span>'+amount+'</span>');
  $('#quantity').innerHTML=stepper(order);
  const total=money(price(order));
  const txt=editing===null?t(['Add to cart','У кошик']):t(['Update','Оновити']);
  $('#buy').disabled=!item().available;
  if(!item().available){
    control('#buy',soldOut(),'<span>'+soldOut()+'</span>');
    return;
  }
  const showCount=!document.body.classList.contains('expanded') && order.quantity>1;
  $('#sum-label').textContent=t(['Total','Разом'])+(showCount?' × '+order.quantity:'');
  $('#sum').textContent=total;
  control('#buy',txt+' '+total,icon('bag')+`<span>${txt}</span><strong>${total}</strong>`);
}
function choices(title,key,values) {
  return `<div class="group" role="group" aria-label="${title}">
    <h3>${title}</h3><div class="segments ${key}">${values.map((label,n)=>
      dataButton(key,n,label.replace(/<[^>]+>/g,' ').trim(),label,n===order[key])).join('')}</div></div>`;
}
function renderOptions() {
  const d=item();
  $('#builder-title').innerHTML=`<span>${t(['Make it yours','Твій напій'])}</span><span class="short-name">${d.name}</span>`;
  control('#reset',t(['Reset options','Скинути параметри']),icon('undo'));
  control('#collapse',t(['Close options','Закрити налаштування']),icon('cross'));
  $('#options').innerHTML=choices(t(['Size','Розмір']),'size',sizes.map(([label,ml])=>
    `<b>${label}</b><small>${ml} ${t(['ml','мл'])}</small>`))+
    choices(t(['Sweetness','Солодкість']),'sweet',sweetness.map(n=>n+'%'))+
    (d.hot?'':choices(t(['Ice','Лід']),'ice',ice.map(t)))+
    `<div class="add-ons"><h3>${t(['Add-ons','Добавки'])}</h3>${d.extras.map(key=>{
      const [label,cost]=extras[key];
      return `<label><input type="checkbox" value="${key}" ${order.extra.includes(key)?'checked':''}>
        <span class="tick">${icon('check')}</span>${t(label)}<span class="extra-price">+${money(cost)}</span></label>`;
    }).join('')}</div>`;
  renderTotal();
}
function render(animate=false,direction=1) {
  renderHeader(); renderDetails(animate); renderPicker();
  renderScene(animate,direction); renderOptions();
}
function expand(value) {
  document.body.classList.toggle('expanded',value);
  renderTotal();
  if(matchMedia('(max-width: 939px)').matches)$('main').scrollTo(0,0);
}
function select(i,dir=1,category=0) {
  const changed=order.i!==i;
  filter=category;
  if(changed) { order=base(i); editing=null; }
  render(changed,dir);
}
function step(dir) {
  select((order.i+dir+drinks.length)%drinks.length,dir);
}
function announce(msg) {
  const toast=$('#toast');
  toast.textContent=msg;toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.remove('visible'),2200);
}
function addToCart() {
  if(!item().available)return;
  const wasEdit=editing!==null;
  if(!wasEdit&&cart.length>=100){announce(t(['Cart is full','Кошик заповнений']));return;}
  if(wasEdit)cart.splice(editing,1);
  const match=cart.find(o=>equal(order,o));
  if(match&&match.quantity+order.quantity<=99)match.quantity+=order.quantity;
  else cart.push({...order,extra:[...order.extra]});
  editing=null;
  save('cart-v1',cart);
  expand(false);
  renderHeader();renderTotal();
  if(wasEdit)openDrawer('cart');
  else announce(item().name+t([' added to cart',' додано в кошик']));
}
function cartRows() {
  if(!cart.length)return `<p>${t(['Your cart is empty.','Кошик поки порожній.'])}</p>`;
  return cart.map((o,i)=>{
    const d=drinks[o.i];
    const spec=[sizes[o.size][0]+' '+sizes[o.size][1]+t([' ml',' мл']),sweetness[o.sweet]+t(['% sugar','% цукру']),
      ...(d.hot?[]:[t(['Ice','Лід'])+' · '+t(ice[o.ice])]),...o.extra.map(k=>t(extras[k][0]))];
    return `<article class="row"><div><b>${d.name}</b><strong>${money(price(o))}</strong></div>
      <p>${spec.join(' · ')}</p><div>${stepper(o,i)}
      ${dataButton('edit',i,t(['Edit','Змінити']),t(['Edit','Змінити']))}
      ${dataButton('delete',i,t(['Remove','Видалити']),t(['Remove','Видалити']))}</div></article>`;
  }).join('')+bill();
}
let profile,receipt,busy=false,fromCart=false,revision=0;
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const cartTotal=()=>cart.reduce((sum,o)=>sum+price(o),0);
const mainButton=(act,label)=>`<button class="primary" data-act="${act}">${label}</button>`;
const profileLabel=()=>t(profile?.alias?['My orders','Мої замовлення']:['Profile','Профіль']);
const buttons={
  profile:()=>`<button class="access" data-act="account">${icon('person')} ${t(['Create a profile','Створити профіль'])}</button>`,
  cart:()=>mainButton('cart',t(['Back to cart','До кошика'])),
  more:()=>profile.more?`<button data-act="older">${t(['Earlier orders','Попередні замовлення'])}</button>`:''
};
async function api(body,offset=0,summary=false){
  const res=await fetch('/api/account?offset='+offset+(summary?'&summary=1':''),{
    method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:body?{'Content-Type':'application/json','X-Bloop':'demo'}:{},
    body:body?JSON.stringify(body):undefined
  });
  const now=Number(res.headers.get('X-Bloop-Time'));
  if(now)clockOffset=now-Date.now();
  const result=await res.json();
  if(!res.ok)throw Error(result.error);
  return result;
}
function errorText(e){
  const errors={
    avatar:['Choose a JPG, PNG or WebP under 10 MB.','Вибери JPG, PNG або WebP до 10 МБ.'],
    alias:['Use 1–32 characters. Start with a letter or number.','Введи від 1 до 32 символів. Почни з літери або цифри.'],
    price:['The price has changed. Refresh the page.','Ціна змінилася. Онови сторінку.'],
    soldout:['A drink is no longer available. Refresh the page.','Напій закінчився. Онови сторінку.'],
    signin:['Reopen your profile to sign in.','Відкрий профіль ще раз, щоб увійти.'],
    invalid:['Check the items in your cart.','Перевір напої в кошику.']
  };
  return t(errors[e.message]||['Couldn’t connect. Please try again.','Помилка з’єднання. Спробуй ще раз.']);
}
function historyRow(row,n){
  const when=new Date(row.created).toLocaleString(lang?'uk-UA':'en-US',{dateStyle:'medium',timeStyle:'short'});
  const drinksList=row.items.map(o=>{
    const spec=[o.ml+t([' ml',' мл']),sweetness[o.sweet]+t(['% sugar','% цукру']),
      ...(o.ice==null?[]:[t(['Ice','Лід'])+' · '+t(ice[o.ice])]),...o.extra.map(k=>t(extras[k][0]))];
    return `<div class="history-item"><img src="/img/${o.id}-sm.webp" alt="">
      <div><b>${escapeText(o.name)} × ${o.quantity}</b><p>${spec.join(' · ')}</p></div></div>`;
  }).join('');
  return `<article class="history"><div class="order-head"><span>#${row.id.slice(0,6).toUpperCase()} · ${when}</span>
    <strong>${money(row.total)}</strong></div>${tracker(row,n==null)}
    ${row.discount?'<p class="discount">'+t(['Bloop reward','Бонус Bloop'])+' −'+money(row.discount)+'</p>':''}${drinksList}
    ${n==null?'':dataButton('repeat',n,t(['Add to cart again','Повторити замовлення']),icon('bag')+t(['Order again','Повторити']))}</article>`;
}
function profileView(){
  if(profile.alias)return `${avatarView()}${loyaltyCard()}${favoriteList()}
    ${fromCart?buttons.cart():''}
    <h3 class="orders-heading">${t(['Order history','Історія замовлень'])}</h3>
    ${profile.orders.length?profile.orders.map(historyRow).join('')+buttons.more():
      '<p class="notice">'+t(['Your first demo order will appear here.','Тут з’явиться твоє перше демозамовлення.'])+'</p>'}`;
  const intro=favoriteList()+lastOrder()+'<p>'+t(['Save your orders, repeat your favorites and get every 10th drink free.','Зберігай замовлення, повторюй улюблені й отримуй кожен десятий напій безкоштовно.'])+'</p>';
  if(profile.signin)return intro+`<a class="primary" href="${escapeText(profile.signin)}" target="_top">${t(['Sign in with ChatGPT','Увійти через ChatGPT'])}</a>`;
  return intro+`<form id="signup">
    <label for="alias">${t(['Nickname','Псевдонім'])}</label>
    <input required id="alias" maxlength="32" autocomplete="nickname" placeholder="${t(['Your nickname','Твій псевдонім'])}">
    <p class="notice">${t(['Linked to your ChatGPT account. No extra password.','Профіль буде прив’язано до твого акаунта ChatGPT. Окремий пароль не потрібен.'])}</p>
    <button class="primary" type="submit">${t(['Create profile','Створити профіль'])}</button>
  </form>`;
}
function checkoutView(){
  if(!cart.length)return lastOrder()+mainButton('menu',t(['Choose a drink','Вибрати напій']));
  const missing=cart.filter(o=>!drinks[o.i].available);
  if(missing.length)return '<p role="alert">'+soldOut()+' · '+missing.map(o=>drinks[o.i].name).join(', ')+'. '+
    t(['Remove these drinks to continue.','Прибери ці напої з кошика, щоб продовжити.'])+'</p>';
  const note=(profile.alias?t(['Saved to your profile.','Збережеться у профілі.']):
    t(['Guest orders aren’t saved.','Гостьові замовлення не зберігаються.']))+
    t([' Demo only. No payment or real fulfillment.',' Це демо без оплати й реальної видачі напоїв.']);
  return serviceView()+`<p class="notice">${note}</p>`+mainButton('place',t(profile.alias?['Place demo order','Оформити демозамовлення']:['Order as guest','Замовити як гість']))+
    (profile.alias?'':buttons.profile());
}
function drawPanel(){
  const mode=$('#drawer').dataset.mode;
  const titles={avatars:t(['Avatar','Аватар']),info:t(['Ingredients & allergens','Склад та алергени']),cart:t(['Cart','Кошик']),account:profileLabel(),menu:mixLabel(),mix:mixLabel(),receipt:t(['Demo order','Демозамовлення'])};
  $('#drawer-title').textContent=titles[mode];
  const content=$('#contents');
  if(mode==='avatars')content.innerHTML=avatarForm();
  if(mode==='info')content.innerHTML=infoView();
  if(mode==='cart')content.innerHTML=cartRows()+(profile||!cart.length?checkoutView():'');
  if(mode==='account')content.innerHTML=profile?profileView():'';
  if(mode==='menu'||mode==='mix')content.innerHTML=
    (mode==='menu'?'<p class="menu-intro">'+brandCopy()+'</p>'+lastOrder()+
      (mobile.matches?`<button class="roll" data-act="surprise">${icon('dice')} ${t(['Surprise me','Здивуй мене'])}</button>`:'')+favoriteList():'')+drinks.map((d,i)=>dataButton('choose',i,d.name,
    `<img src="/img/${d.id}-sm.webp" alt=""><b>${d.name}</b><span>${d.available?money(d.price):soldOut()}</span>`)).join('')+
    `<button data-act="account">${icon('person')} ${profileLabel()}</button>`;
  if(mode==='receipt')content.innerHTML=`<p class="confirmation">${icon('check')} ${t(receipt.guest?['Guest demo complete','Гостьове демо завершено']:['Saved to your profile','Збережено у профілі'])}</p>`+
    historyRow(receipt.receipt)+`<p class="notice">${t(receipt.guest?['Simulated status · No payment or real delivery.','Симуляція статусу · Без оплати та реальної доставки.']:['Demo only. Status updated by the barista.','Демозамовлення без оплати. Статус оновлює бариста.'])}</p>`+
    (receipt.guest?mainButton('close',t(['Done','Готово'])):mainButton('account',profileLabel()));
}
async function openDrawer(mode,refresh=false) {
  const dlg=$('#drawer'), content=$('#contents'), ticket=++revision;
  const same=dlg.open && mode===dlg.dataset.mode;
  if(mode==='account'&&!same)fromCart=dlg.open&&dlg.dataset.mode==='cart';
  dlg.dataset.mode=mode;
  if(refresh || (mode==='account'&&!same))profile=null;
  drawPanel();
  if(!dlg.open)dlg.showModal();
  if(!same)dlg.scrollTop=0;
  if(profile || !(mode==='account'||(mode==='cart'&&cart.length)))return;
  content.insertAdjacentHTML('beforeend',`<p class="notice" role="status">${t(['Loading…','Завантаження…'])}</p>`);
  try{
    const result=await api();
    if(ticket!==revision||!dlg.open)return;
    profile=result;drawPanel();renderHeader();
  }catch(e){
    if(ticket!==revision||!dlg.open)return;
    content.lastElementChild.textContent=errorText(e);
    content.insertAdjacentHTML('beforeend',mainButton('retry',t(['Try again','Спробувати ще раз'])));
  }
}
async function submit(task){
  if(busy)return;
  busy=true;
  const dlg=$('#drawer');
  dlg.setAttribute('aria-busy','true');
  $('#problem')?.remove();
  try{await task();}
  catch(e){
    const p=document.createElement('p');
    p.id='problem';p.role='alert';p.textContent=errorText(e);
    if(['price','soldout'].includes(e.message)){
      const link=document.createElement('a');
      link.href='/';link.textContent=t(['Refresh menu','Оновити меню']);link.className='refresh-menu';p.append(link);
    }
    $('#contents').append(p);p.scrollIntoView({block:'nearest'});
  }finally{busy=false;dlg.removeAttribute('aria-busy');}
}
function placeOrder(){
  return submit(async()=>{
    const items=cart.map(({i,...o})=>({id:drinks[i].id,...o}));
    const signature=JSON.stringify([items,fulfillment,profile.alias]), pending=load('pending',null);
    const request=pending?.signature===signature?pending.request:crypto.randomUUID();
    save('pending',{signature,request});
    try{
      receipt=await api({action:'order',items,request,method:fulfillment,guest:!profile.alias,total:cartTotal()-savings().discount});
    }catch(error){
      if(error.message==='price'){
        profile=await api();drawPanel();
        throw Error('price');
      }
      throw error;
    }
    if(!receipt.guest)profile.count+=receipt.receipt.cups;
    save('pending',null);
    cart=[];editing=null;save('cart-v1',cart);
    renderHeader();renderTotal();openDrawer('receipt');
  });
}
function repeatOrder(n){
  const rows=profile.orders[n].items.map(o=>({i:drinks.findIndex(d=>d.id===o.id),size:o.size,
    sweet:o.sweet,ice:o.ice??1,quantity:o.quantity,extra:[...o.extra]}));
  if(!rows.every(validRow)||cart.length+rows.length>100)throw Error('invalid');
  cart.push(...rows);save('cart-v1',cart);renderHeader();openDrawer('cart');
}
$('#drawer').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('#drawer').addEventListener('submit',e=>{
  e.preventDefault();
  const alias=$('#alias').value;
  submit(async()=>{
    profile=await api({action:'register',alias,favorites:favorites().map(d=>d.id)});
    save('guest-favorites',[]);
    renderHeader();openDrawer(fromCart?'cart':'account');
  });
});
function restoreFocus(button) {
  if(button.isConnected || !button.dataset.act)return;
  const {act,value}=button.dataset;
  const container=button.closest('.stepper');
  const row=container?.dataset.index;
  const prefix=container?`[data-index="${row}"] `:'';
  const suffix=value===undefined?'':`[data-value="${value}"]`;
  const target=$(prefix+`[data-act="${act}"]`+suffix);
  if(target&&!target.disabled)target.focus({preventScroll:true});
}
document.addEventListener('click',event=>{
  if(busy){event.preventDefault();return;}
  const button=event.target.closest('button');
  const dialog=$('#drawer');
  if(event.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) dialog.close();
  }
  if(!button)return;
  const action=button.dataset.act, n=Number(button.dataset.value);
  const keyboard=event.detail===0;
  switch(action) {
    case 'language': lang=1-lang;save('language',lang);renderHeader();renderDetails();renderPicker();renderOptions();break;
    case 'cart':case 'mix':case 'menu':case 'account':case 'info':case 'avatars':case 'receipt':openDrawer(action);break;
    case 'back-profile':showProfile();break;
    case 'upload':$('#upload').click();break;
    case 'preset':submit(async()=>{
      const result=await api({action:'avatar',avatar:drinks[n].id});
      profile.avatar=result.avatar;showProfile();
    });break;
    case 'favorite':toggleHeart();break;
    case 'surprise':
      if(dialog.open){dialog.close();expand(false);}
      surprise();break;
    case 'service':
      fulfillment=n?'delivery':'pickup';
      button.parentElement.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===button));
      break;
    case 'place':placeOrder();break;
    case 'zoom':enlarge();break;
    case 'repeat':submit(()=>repeatOrder(n));break;
    case 'retry':openDrawer(dialog.dataset.mode,true);break;
    case 'older':
      submit(async()=>{
        const result=await api(null,profile.orders.length);
        profile.orders.push(...result.orders);profile.more=result.more;
        drawPanel();
      });break;
    case 'close':dialog.close();break;
    case 'home':expand(false);select(0);break;
    case 'filter':
      if(n===0)openDrawer('menu');
      else {
        const choices=drinks.flatMap((d,i)=>d.category===n?[i]:[]);
        const next=(choices.indexOf(order.i)+1)%choices.length;
        select(choices[next],1,n);
      }
      break;
    case 'choose':{
      const mix=dialog.dataset.mode==='mix';
      dialog.close();expand(mix&&mobile.matches);select(n);
      if(mix){
        $('#builder').scrollIntoView({block:'nearest'});
        $('.size button[aria-pressed=true]').focus({preventScroll:true});
      }else if(!mobile.matches){
        $('#visual').scrollIntoView({block:'nearest'});
      }
      break;
    }
    case 'prev':case 'next':step(n);break;
    case 'select':select(n,n>order.i?1:-1);break;
    case 'customize': expand(true);if(keyboard)$('#collapse').focus();break;
    case 'collapse':expand(false);if(keyboard)$('.customize').focus();break;
    case 'size':case 'sweet':case 'ice':
      order[action]=n;
      button.parentElement.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===button));
      renderTotal();break;
    case 'less':case 'more':{
      const index=button.closest('.stepper').dataset.index;
      const chosen=index===''?order:cart[index];
      chosen.quantity=Math.min(99,Math.max(1,chosen.quantity+(action==='more'?1:-1)));
      if(index==='')renderTotal();
      else{save('cart-v1',cart);renderHeader();openDrawer('cart');}
      break;
    }
    case 'add':addToCart();break;
    case 'reset':order=base(order.i);renderOptions();break;
    case 'delete':
      cart.splice(n,1);
      if(editing===n)editing=null;
      else if(editing!==null&&editing>n)editing--;
      save('cart-v1',cart);renderHeader();renderTotal();openDrawer('cart');break;
    case 'edit':
      order={...cart[n],extra:[...cart[n].extra]}; editing=n;filter=0;
      dialog.close();expand(true);render();break;
  }
  if(keyboard)restoreFocus(button);
});
$('#options').addEventListener('change',()=>{
  order.extra=Array.from($('#options').querySelectorAll('input:checked'),el=>el.value);
  renderTotal();
});
document.addEventListener('keydown',event=>{
  if($('dialog[open]')||event.altKey||event.metaKey||event.ctrlKey)return;
  if(event.key==='Escape'){expand(false);return;}
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    event.preventDefault();
    const refocus=event.target.closest('#flavours');
    step(event.key==='ArrowLeft'?-1:1);
    if(refocus)$('#flavours [aria-pressed=true]').focus({preventScroll:true});
  }
});
let start,tap;
const stage=$('.stage');
stage.addEventListener('pointerdown',e=>{
  start=tap=null;
  if(e.target.closest('button')||e.button!==0||!e.isPrimary)return;
  start={id:e.pointerId,x:e.clientX,y:e.clientY,cup:e.target.closest('.cup')};
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
  if(start?.id===e.pointerId && Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)start.cup=null;
});
stage.addEventListener('pointercancel',()=>start=tap=null);
stage.addEventListener('pointerup',e=>{
  if(start?.id!==e.pointerId)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  tap=Math.hypot(dx,dy)<=10?start.cup:null;
  start=null;
  if(Math.abs(dx)>38 && Math.abs(dx)>Math.abs(dy)*1.3)step(dx<0?1:-1);
});
// Wait for the click so the same tap cannot also dismiss the new dialog.
stage.addEventListener('click',e=>{
  if(tap?.isConnected && !e.target.closest('button'))enlarge();
  tap=null;
});
const mobile=matchMedia('(max-width:939px)');
function placeCheckout(){
  if($('.from'))$(mobile.matches?'#visual':'.from').append($('#surprise'));
  $(mobile.matches?'.page':'#builder').append($('.checkout'));
}
placeCheckout();
mobile.addEventListener('change',placeCheckout);
document.body.classList.toggle('expanded',sample);
render();
setupMotion();
$('#drawer').addEventListener('change',e=>{
  if(e.target.id==='upload' && e.target.files[0]){
    const file=e.target.files[0];e.target.value='';
    submit(()=>uploadPhoto(file));
  }
});
if(query.get('profile')==='1')openDrawer('account');
else api(null,0,true).then(state=>{
  if(!profile&&!revision&&!heartBusy){profile=state;renderHeader();}
}).catch(()=>{});

