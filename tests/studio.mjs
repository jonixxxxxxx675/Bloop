import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import catalog from '../lib/catalog.json' with {type:'json'};
import {quote,reward} from '../lib/accounts.ts';

const {drinks,sizes,sweetness,extras}=catalog;
const ctx={
  ...catalog, setInterval(){},document:{addEventListener(){}},
  t:pair=>pair[ctx.language],item:()=>drinks[ctx.order.i],
  price:row=>quote([{...row,id:drinks[row.i].id}]).total,
  Date:{now:()=>100000}
};
for(const script of ['studio','club'])runInNewContext(readFileSync('public/'+script+'.js','utf8'),ctx);
const specials=runInNewContext('specials',ctx);
let tested=0;
for(const [i,d] of drinks.entries()){
  const {extra}=specials[i];
  assert.ok(extra.length&&extra.every(k=>d.extras.includes(k)));
  for(const key of d.extras)assert.ok(statSync('public/toppings/'+key+'.webp').size>1000);
  for(const language of [0,1])for(const size of sizes.keys())for(const sweet of sweetness.keys()){
    ctx.language=language;
    ctx.order={i,size,sweet,extra:[]};
    const base=ctx.nutrition();
    for(let mask=0;mask<2**d.extras.length;mask++){
      const selected=d.extras.filter((_,index)=>mask&(1<<index));
      ctx.order.extra=selected;
      const {kcal,names,list}=ctx.nutrition();
      assert.ok(kcal>0&&(mask?kcal>base.kcal:kcal===base.kcal));
      assert.ok([...names,...list].every(Boolean));
      for(const key of selected)assert.ok(list.includes(extras[key][0][language].toLowerCase()));
      tested++;
    }
  }
}
ctx.language=1;
for(const [s,step] of [[0,0],[9,0],[10,1],[29,1],[30,2],[64,2],[65,3]]){
  assert.equal(ctx.statusStep(100000-s*1000),step);
  for(const method of ['pickup','delivery']){
    const view=ctx.tracker({method,created:100000-s*1000},true);
    assert.ok(view.includes('data-step="'+step+'"'));
    assert.equal(view.match(/aria-current="step"/g).length,1);
    if(step===3)assert.ok(view.includes(method==='pickup'?'Отримано':'Доставлено'));
  }
}
ctx.cart=drinks.map((d,i)=>({i,id:d.id,size:i%3,sweet:1,ice:1,extra:d.extras,quantity:i*2+1}));
const {items}=quote(ctx.cart);
for(let count=0;count<=25;count++){
  ctx.profile={alias:'Demo',count};
  assert.equal(ctx.savings().discount,reward(items,count).discount);
}
ctx.profile={alias:null};
assert.equal(ctx.savings().discount,0);
console.log('PASS',tested,'recipe combinations, topping images, both timelines and cart rewards');
