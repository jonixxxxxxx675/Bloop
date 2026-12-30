// Illustrative demo recipes. Energy values are per 350 ml base or single add-on.
const recipes={
  lychee:[105,[],['Tea, lychee, lime, mint, popping pearls','Чай, лічі, лайм, м’ята, фруктові кульки']],
  matcha:[154,['milk'],['Matcha, milk, tapioca pearls','Матча, молоко, кульки тапіоки']],
  mango:[182,['milk'],['Mango, yogurt, mango purée','Манго, йогурт, мангове пюре']],
  berry:[198,['milk'],['Blueberries, banana, milk, whipped cream','Чорниця, банан, молоко, збиті вершки']],
  cookie:[240,['milk','wheat','soy'],['Espresso, milk, chocolate cookies, whipped cream','Еспресо, молоко, шоколадне печиво, збиті вершки']],
  cocoa:[275,['milk','soy'],['Dark chocolate, milk, whipped cream, chocolate shavings','Темний шоколад, молоко, збиті вершки, шоколадна стружка']]
};
const toppings={
  tapioca:[85,[]],jelly:[45,[]],mint:[2,[]],cream:[70,['milk']],fruit:[16,[]],
  mango:[30,[]],choc:[48,['milk','soy']],cookie:[70,['milk','soy','wheat']],marshmallow:[50,[]],oat:[36,['oats']]
};
const allergenNames={milk:['Milk','Молоко'],wheat:['Wheat (gluten)','Пшениця (глютен)'],soy:['Soy','Соя'],oats:['Oats','Овес']};
function nutrition(){
  const [baseKcal,allergens,ingredients]=recipes[item().id];
  const kcal=Math.round((baseKcal+sweetness[order.sweet]*.56)*sizes[order.size][1]/350+
    order.extra.reduce((sum,key)=>sum+toppings[key][0],0));
  const names=[...new Set([...allergens,...order.extra.flatMap(k=>toppings[k][1])])].map(a=>t(allergenNames[a]));
  const list=[t(ingredients)];
  if(order.sweet)list.push(t(['sugar syrup','цукровий сироп']));
  if(!item().hot)list.push(t(['ice','лід']));
  list.push(...order.extra.map(k=>t(extras[k][0]).toLowerCase()));
  return {kcal,names,list};
}
function infoView(){
  const {kcal,names,list}=nutrition(),d=item();
  return `<div class="food-preview"><img src="./img/${d.id}-sm.webp" alt=""><div><strong>${d.name}</strong>
    <p>${sizes[order.size][1]} ${t(['ml','мл'])} · ≈ ${kcal} ${t(['kcal','ккал'])}</p></div></div>
    <h3>${t(['Ingredients','Склад'])}</h3><p>${list.join(', ')}.</p>
    <h3>${t(['Allergens','Алергени'])}</h3><p>${names.join(' · ')||t(['Not specified for this recipe','Для рецепта не вказані'])}</p>
    <p class="notice">${t(['Demo recipe for one drink. Calories are estimates. Ingredients, allergens and traces are unverified.','Деморецепт одного напою. Калорійність орієнтовна. Склад, алергени та можливі сліди інших продуктів не перевірені.'])}</p>
    ${mainButton('close',t(['Back to drink','До напою']))}`;
}
const specials=[
  {extra:['jelly','mint'],sweet:1,ice:2},{extra:['cream'],sweet:1,ice:0},
  {extra:['mango','tapioca'],sweet:2,ice:1},{extra:['fruit','cream'],sweet:1,ice:0},
  {extra:['oat','choc'],sweet:2,ice:2},{extra:['choc','marshmallow'],sweet:2,ice:1}
];
function surprise(){
  const i=(order.i+1+Math.floor(Math.random()*(drinks.length-1)))%drinks.length;
  const {extra,sweet,ice}=specials[i];
  order={...base(i),size:1,sweet,ice,extra:drinks[i].extras.filter(key=>extra.includes(key))};
  filter=0;editing=null;
  render(true);
  announce(item().name+' · '+order.extra.map(k=>t(extras[k][0])).join(' + '));
}
function syncDrink(){
  const cup=activeShot?.querySelector('.cup');
  if(cup)styleCup(cup);
  $('.shadow').style.scale=[.90,.98,1.05][order.size];
  const kcal='≈ '+nutrition().kcal+t([' kcal',' ккал']);
  const title=t(['Ingredients & allergens','Склад та алергени']);
  for(const selector of ['#food','#food-small']){
    control(selector,title+' · '+kcal,icon('info')+(selector==='#food'?'<span>'+t(['Ingredients','Склад'])+' · </span>':'')+kcal);
  }
}
function styleCup(cup){
  cup.dataset.size=order.size;
  const layer=cup.querySelector('.tastes');
  for(const image of [...layer.children])if(!order.extra.includes(image.dataset.key))image.remove();
  for(const key of order.extra){
    if(layer.querySelector('[data-key="'+key+'"]'))continue;
    const image=new Image();
    image.src='./toppings/'+key+'.webp';image.alt='';image.dataset.key=key;
    layer.append(image);
  }
}
function setupMotion(){
  const area=$('#visual'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0;
  function tilt(x=0,y=0){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      area.style.setProperty('--tilt-x',(-y*6)+'deg');
      area.style.setProperty('--tilt-y',(x*11)+'deg');
      area.style.setProperty('--shine-x',(x*18)+'%');
      area.style.setProperty('--shadow-x',(-x*9)+'px');
    });
  }
  $('.stage').addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||e.buttons||reduce.matches)return;
    const r=area.getBoundingClientRect();
    const clamp=n=>Math.min(1,Math.max(-1,n));
    tilt(clamp(2*(e.clientX-r.left)/r.width-1),clamp(2*(e.clientY-r.top)/r.height-1));
  },{passive:true});
  for(const ev of ['pointerleave','pointercancel'])$('.stage').addEventListener(ev,e=>{
    if(e.pointerType==='mouse')tilt();
  });
  reduce.addEventListener('change',()=>tilt());
  setTimeout(()=>document.body.classList.remove('opening'),1800);
  $('main').addEventListener('scroll',()=>$('.stage').classList.toggle('pinned',$('main').scrollTop>16),{passive:true});
}
