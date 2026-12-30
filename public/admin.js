'use strict';
const $=q=>document.querySelector(q);
const {drinks,ice,sweetness,extras}=JSON.parse($('#data').textContent);
const money=n=>'$'+(n/100).toFixed(2);
const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const icon=id=>`<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const code=row=>'#'+row.id.slice(0,6).toUpperCase();
const stamp=ms=>new Date(ms).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const small=matchMedia('(max-width: 899px)');
const labels=['Нові','Готуємо','Готові / у дорозі','Завершені'];
const detail=$('#detail');
const limit=30;
let view='orders',stage=-1,offset=0,selected='',rows=[],sequence=0,writing=false,searchTimer,toastTimer;
let products=[],lastResult='',loading=false;

async function request(query='',body){
  const res=await fetch('/api/admin'+query,{cache:'no-store',signal:AbortSignal.timeout(14000),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json','X-Bloop':'admin'},body:JSON.stringify(body)}:{})});
  if(!res.ok)throw new Error(String(res.status));
  return res.json();
}
function failure(e){
  const message=({'409':'Дані вже змінилися. Перевір оновлену версію.','403':'Доступ має лише власник сайту.',
    '400':'Перевір введені дані.'})[e.message]||'Не вдалося з’єднатися. Спробуй ще раз.';
  if(detail.open){$('#detail .feedback').textContent=message;return;}
  $('#error').hidden=false;
  $('#error').innerHTML=message+' <button id="retry">Оновити</button>';
}
function notify(text){
  clearTimeout(toastTimer);
  $('#toast').textContent=text;
  toastTimer=setTimeout(()=>$('#toast').textContent='',2500);
}
function range(){
  const period=$('#when').value;
  const start=new Date();
  start.setHours(0,0,0,0);
  const until=period==='yesterday'?+start:period==='all'?8640000000000000:+new Date(+start).setDate(start.getDate()+1);
  if(period==='week')start.setDate(start.getDate()-6);
  if(period==='yesterday')start.setDate(start.getDate()-1);
  return {since:period==='all'?0:+start,until};
}
function summary(counts){
  const sum=key=>counts.reduce((s,r)=>s+r[key],0);
  $('#count').textContent=sum('n');
  $('#cups').textContent=sum('cups');
  $('#sum').textContent=money(sum('total'));
  const current=document.activeElement?.dataset.filter;
  $('#filters').innerHTML=['Усі',...labels].map((label,i)=>{
    const count=i===0?sum('n'):counts.find(c=>c.step===i-1)?.n||0;
    return `<button data-filter="${i-1}" aria-pressed="${stage===i-1}">${label} <small>${count}</small></button>`;
  }).join('');
  if(current)$('[data-filter="'+current+'"]').focus({preventScroll:true});
  const count=stage===-1?sum('n'):counts.find(c=>c.step===stage)?.n||0;
  $('#pages').hidden=count<=limit;
  $('#prev').disabled=!offset;
  $('#more').disabled=offset+limit>=count;
  $('#page').textContent=(offset/limit+1)+' / '+Math.ceil(count/limit);
}
const delivery=row=>row.method==='delivery';
const method=row=>delivery(row)?'Доставка':'Самовивіз';
function status(row){
  const label=['Нове','Готуємо',delivery(row)?'У дорозі':'До видачі',delivery(row)?'Доставлено':'Видано'][row.stage];
  return `<span class="badge s${row.stage}">${label}</span>`;
}
function thumb(id){
  const drink=drinks.find(d=>d.id===id);
  if(!drink)return '';
  return `<span class="thumb" style="--tint:${drink.palette[5]}"><img alt="" src="/img/${id}-sm.webp"></span>`;
}
function empty(){
  const filtered=stage!==-1||$('#query').value||$('#when').value!=='all';
  return `<div class="empty">
    <div><img src="/img/matcha-sm.webp" alt=""><img src="/img/lychee-sm.webp" alt=""><img src="/img/mango-sm.webp" alt=""></div>
    <h2>${filtered?'Збігів немає':'Замовлень поки немає'}</h2>
    ${filtered?'<button id="clear">Скинути фільтри</button>':
    '<p>Створи профіль на вітрині й оформи перше демозамовлення.</p><a href="/">Вибрати напій</a>'}
    </div>`;
}
function list(){
  if(!rows.some(r=>r.id===selected)){
    selected=rows[0]?.id||'';
    if(detail.open)detail.close();
  }
  $('.workspace').classList.toggle('blank',!rows.length);
  const focused=document.activeElement?.dataset.select;
  $('#rows').innerHTML=rows.length?rows.map(r=>{
    const count=r.items.reduce((n,i)=>n+i.quantity,0);
    return `<button class="row" data-select="${r.id}" aria-pressed="${r.id===selected}">
      ${thumb(r.items[0].id)}
      <span class="who"><b>${safe(r.alias)}</b><small>${code(r)} · ${stamp(r.created)}</small></span>
      <span class="how">${method(r)}<small>${count} шт.</small></span>
      ${status(r)}<b class="cost">${money(r.total)}</b>${icon('chevron')}
    </button>`;
  }).join(''):empty();
  if(focused)$('[data-select="'+focused+'"]')?.focus({preventScroll:true});
  showDetail();
}
function recipe(o){
  const spec=[o.ml+' мл','Цукор '+sweetness[o.sweet]+'%'];
  if(o.ice!=null)spec.push('Лід · '+ice[o.ice][1].toLowerCase());
  return `<div class="recipe">${thumb(o.id)}<div><b>${safe(o.name)} × ${o.quantity}</b>
    <small>${spec.join(' · ')}</small>${o.extra.map(k=>'<small>+ '+safe(extras[k][0][1])+'</small>').join('')}</div>
    <b>${money(o.unit*o.quantity)}</b></div>`;
}
function showDetail(open=false){
  const row=rows.find(r=>r.id===selected);
  if(!row)return;
  const container=small.matches?detail:$('#side');
  if(small.matches&&!open&&!detail.open)return;
  const next=['Почати готувати',delivery(row)?'Передати кур’єру':'Готово до видачі',delivery(row)?'Доставлено':'Видано'][row.stage];
  const focused=container.querySelector('[data-advance]:focus');
  container.innerHTML=`<div class="detailTop"><h2>${code(row)}</h2>${status(row)}
    ${small.matches?'<button id="dismiss" aria-label="Закрити">'+icon('cross')+'</button>':''}</div>
    <div class="person"><strong>${safe(row.alias)}</strong><small>${stamp(row.created)} · ${method(row)}</small></div>
    <div class="recipes">${row.items.map(recipe).join('')}</div>
    ${row.discount?'<div class="total bonus">Бонус Bloop <b>−'+money(row.discount)+'</b></div>':''}
    <div class="total">Разом <b>${money(row.total)}</b></div>
    <p class="feedback" role="alert"></p>
    ${next?'<button class="primary" data-advance="'+row.id+'">'+icon('check')+next+'</button>':
      '<p class="done">'+icon('check')+'Замовлення завершено</p>'}`;
  if(focused)container.querySelector('[data-advance]')?.focus({preventScroll:true});
  if(open&&small.matches&&!detail.open)detail.showModal();
}
function product(d){
  return `<form class="product" data-product="${d.id}" style="--base:${d.palette[0]};--glow:${d.palette[2]}">
    <div class="poster"><h2>${safe(d.name)}</h2><img src="/img/${d.id}-sm.webp" alt=""></div>
    <div class="edit"><label>Ціна, $ <input name="price" type="text" inputmode="decimal" maxlength="6" required
      pattern="[0-9]{1,3}([.,][0-9]{1,2})?" value="${(d.price/100).toFixed(2)}"></label>
    <label class="switch"><input type="checkbox" name="available" ${d.available?'checked':''}><i></i>
      <span>${d.available?'У наявності':'Недоступний'}</span></label>
    <button class="primary" disabled>Зберегти</button></div></form>`;
}
async function refresh(force=false){
  const ticket=++sequence;
  loading=true;
  try{
    if(view==='menu'){
      const data=await request('?menu');
      if(ticket!==sequence)return;
      products=data;
      $('#products').innerHTML=data.map(product).join('');
    }else{
      const data=await request('?'+new URLSearchParams({...range(),stage,limit,offset,q:$('#query').value}));
      if(ticket!==sequence)return;
      if(offset&&!data.orders.length){resetList();return;}
      const key=JSON.stringify([stage,offset,data]);
      if(force||key!==lastResult){
        rows=data.orders;lastResult=key;
        summary(data.counts);list();
      }
    }
    $('#error').hidden=true;
  }catch(e){if(ticket===sequence)failure(e);}
  finally{if(ticket===sequence)loading=false;}
}
function resetList(){offset=0;refresh(true);}
async function advance(btn){
  const row=rows.find(r=>r.id===btn.dataset.advance);
  if(writing||!row)return;
  writing=true;btn.disabled=true;++sequence;
  try{
    await request('',{action:'advance',id:row.id,stage:row.stage});
    if(detail.open)detail.close();
    notify('Статус оновлено · '+code(row));
    await refresh(true);
  }catch(e){
    if(e.message==='409')await refresh(true);
    failure(e);
  }finally{writing=false;loading=false;btn.disabled=false;}
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(e.target===detail && e.clientY<detail.getBoundingClientRect().top)detail.close();
  if(!button||button.type==='submit'&&button.form)return;
  const {filter,select,advance:id,view:next}=button.dataset;
  if(button.id==='dismiss')detail.close();
  if(writing)return;
  if(next && next!==view){
    view=next;
    for(const el of document.querySelectorAll('[data-view]'))el.setAttribute('aria-pressed',el.dataset.view===view);
    $('#orders').hidden=$('#period').hidden=view==='menu';
    $('#menuPanel').hidden=view!=='menu';
    $('h1').textContent=button.textContent;
    document.title=button.textContent+' · Bloop';
    clearTimeout(searchTimer);
    refresh(true);
  }
  if(filter!==undefined){stage=+filter;resetList();}
  if(select){selected=select;list();showDetail(true);}
  if(id)advance(button);
  if(button.id==='clear'){$('#query').value='';stage=-1;$('#when').value='all';resetList();}
  if(button.id==='refresh'||button.id==='retry')refresh(true);
  if(button.id==='more'||button.id==='prev'){
    offset+=button.id==='more'?limit:-limit;
    refresh(true);
    $('.tools').scrollIntoView({block:'start'});
  }
});
$('#query').addEventListener('input',()=>{
  clearTimeout(searchTimer);
  searchTimer=setTimeout(resetList,230);
});
$('#when').addEventListener('change',resetList);
$('#products').addEventListener('input',e=>{
  const form=e.target.form;
  const d=products.find(d=>d.id===form.dataset.product);
  const available=form.elements.available.checked;
  form.querySelector('.switch span').textContent=available?'У наявності':'Недоступний';
  form.elements.price.setCustomValidity('');
  form.querySelector('button').disabled=available===d.available&&Number(form.elements.price.value.replace(',','.'))===d.price/100;
});
$('#products').addEventListener('submit',async e=>{
  e.preventDefault();
  if(writing)return;
  const form=e.target,field=form.elements.price;
  const d=products.find(d=>d.id===form.dataset.product);
  const price=Math.round(Number(field.value.replace(',','.'))*100);
  if(!(price>=1&&price<=99999)){field.setCustomValidity('Введи ціну від 0,01 до 999,99');field.reportValidity();return;}
  const available=form.elements.available.checked;
  writing=true;
  for(const el of form.elements)el.disabled=true;
  try{
    const result=await request('',{action:'menu',id:d.id,price,available,revision:d.revision});
    Object.assign(d,{price,available,revision:result.revision});
    field.value=(price/100).toFixed(2);
    $('#error').hidden=true;
    notify(d.name+' · Збережено');
  }catch(error){
    if(error.message==='409')await refresh(true);
    failure(error);
    form.querySelector('button').disabled=false;
  }finally{field.disabled=form.elements.available.disabled=writing=false;}
});
small.addEventListener('change',()=>{detail.close();showDetail();});
function poll(){
  if(!document.hidden&&view==='orders'&&!loading&&!writing)refresh();
}
setInterval(poll,12000);
document.addEventListener('visibilitychange',poll);
refresh();
