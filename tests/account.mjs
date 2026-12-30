import {DatabaseSync} from 'node:sqlite';
import {readdirSync, readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {account, register, quote, checkout, preferences, reward,readMenu,tracking} from '../lib/accounts.ts';
import {isAdmin,listOrders,update} from '../lib/operations.ts';
const sql = new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()) sql.exec(readFileSync('drizzle/'+f,'utf8'));
const db={
  prepare(text) {
    return {bind(...args){
      const stmt=sql.prepare(text);
      return {first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})};
    }};
  },
  batch(stmts){ return stmts.map(stmt=>stmt.all()); }
};
const hot={id:'cocoa',size:1,sweet:3,ice:1,extra:[],quantity:1};
const cold={id:'berry',size:0,sweet:1,ice:1,extra:['tapioca'],quantity:2};
const body={action:'order',items:[hot,cold],total:1625,request:crypto.randomUUID(),guest:false};
assert.equal(quote(body.items).total,body.total);
assert.equal(quote([hot]).items[0].ice,null);
for (const row of [{size:-1},{id:'missing'},{quantity:0},{sweet:'2'},{extra:['mint']},{extra:['choc','choc']}])
  assert.throws(()=>quote([{...hot,...row}]));
await assert.rejects(register(db,'a','<img>'),/alias/);
await assert.rejects(checkout(db,undefined,body),/signin/);
await assert.rejects(checkout(db,'a',body),/signin/);
assert.equal((await register(db,'a',' Юра ')).alias,'Юра');
assert.equal((await register(db,'a','Other')).alias,'Юра');
await register(db,'b','Bea');
await assert.rejects(checkout(db,'a',{...body,total:1}),/price/);
assert.equal((await checkout(db,undefined,{...body,guest:true})).guest,true);
assert.equal((await account(db,'a')).orders.length,0);
const [a,b]=await Promise.all([checkout(db,'a',body),checkout(db,'a',body)]);
assert.deepEqual(a,b);
assert.equal((await account(db,'a')).orders.length,1);
assert.deepEqual((await account(db,'a')).orders[0],a.receipt);
assert.equal((await account(db,'b')).orders.length,0);
assert.notEqual((await checkout(db,'b',body)).receipt.id,a.receipt.id);
await assert.rejects(checkout(db,'a',{...body,items:[{...hot,sweet:0},cold]}),/price/);
for(let i=1;i<=11;i++){
  const discount=[1,2].some(pos=>(3*i+pos+1)%10===0)?550:(3*i+1)%10===0?525:0;
  const bill=await checkout(db,'a',{...body,total:1625-discount,request:crypto.randomUUID()});
  assert.equal(bill.receipt.discount,discount);
}
assert.equal((await account(db,'a')).more,true);
assert.equal((await account(db,'a',10)).orders.length,2);
assert.equal((await account(db,'b')).orders.length,1);
assert.equal((await account(db,'a')).count,36);
assert.equal((await account(db,'b')).count,3);
assert.deepEqual((await preferences(db,'a',{favorites:['matcha','cookie']})).favorites,['matcha','cookie']);
assert.equal((await preferences(db,'a',{action:'avatar',avatar:'berry'})).avatar,'berry');
assert.equal((await account(db,'b')).avatar,'lychee');
assert.deepEqual((await account(db,'b')).favorites,[]);
await assert.rejects(preferences(db,'a',{favorites:['bad']}),/invalid/);
await assert.rejects(preferences(db,'a',{action:'avatar',avatar:'<img>'}),/invalid/);
await assert.rejects(checkout(db,'a',{...body,method:'invalid'}),/invalid/);
const bulk={...body,method:'delivery',items:[{...cold,quantity:24}],total:21*550,request:crypto.randomUUID()};
await assert.rejects(checkout(db,'a',{...bulk,total:24*550}),/price/);
const {receipt}=await checkout(db,'a',bulk);
assert.equal(receipt.discount,3*550);
assert.equal(receipt.method,'delivery');
assert.equal((await checkout(db,'a',bulk)).receipt.id,receipt.id);
assert.equal((await account(db,'a')).count,60);
assert.deepEqual(reward([{unit:500,quantity:1}],9),{cups:1,discount:500});
sql.exec("UPDATE orders SET cups=NULL WHERE owner='b'");
assert.equal((await account(db,'b')).count,3);
console.log('PASS profile, favorites, avatar, isolation, guest, old receipts, rewards, delivery, deduplication and pagination');
const owner={email:'owner@example.test',userId:'admin'};
assert.ok(isAdmin(owner,'Owner@example.test'));
assert.ok(!isAdmin(null,owner.email)&&!isAdmin(owner,'')&&!isAdmin(owner,'staff@example.test'));
const filters={since:0,until:Date.now()+10000,stage:-1,q:'',limit:30};
const orders=await listOrders(db,filters);
assert.equal(orders.orders.length,14);
assert.equal(orders.counts[0].cups,63);
assert.ok(orders.orders.every(r=>r.stage===0&&!('owner' in r)&&!('request' in r)));
assert.equal((await listOrders(db,{...filters,q:'#'+receipt.id.slice(0,6)})).orders[0].id,receipt.id);
assert.equal((await listOrders(db,{...filters,q:'berry'})).orders.length,14);
assert.equal((await listOrders(db,{...filters,q:'Bea'})).orders.length,1);
assert.equal((await listOrders(db,{...filters,q:'юра'})).orders.length,13);
assert.equal((await listOrders(db,{...filters,limit:10,offset:10})).orders.length,4);
assert.equal((await listOrders(db,{...filters,q:"' OR 1=1"})).orders.length,0);
assert.equal((await tracking(db,'b',[receipt.id])).length,0);
for(let stage=0;stage<3;stage++){
  const op={action:'advance',id:receipt.id,stage};
  assert.equal((await update(db,op)).stage,stage+1);
  assert.ok(!await update(db,op));
  assert.equal((await tracking(db,'a',[receipt.id]))[0].stage,stage+1);
}
assert.equal((await listOrders(db,{...filters,stage:3})).orders.length,1);
await assert.rejects(update(db,{action:'advance',id:receipt.id,stage:3}));
sql.prepare("UPDATE orders SET stage=NULL WHERE owner=?").run('b');
assert.equal((await account(db,'b')).orders[0].stage,3);
const edit={action:'menu',id:'berry',price:630,available:false,revision:0};
for(const changes of [{price:-1},{id:'missing'},{available:'true'},{price:1.9},{revision:1.1}])
  await assert.rejects(update(db,{...edit,...changes}));
assert.equal((await update(db,edit)).revision,1);
assert.ok(!await update(db,edit));
assert.equal((await readMenu(db)).menu.find(d=>d.id==='berry').available,false);
assert.equal((await checkout(db,'a',bulk)).receipt.id,receipt.id);
const fresh={...body,request:crypto.randomUUID()};
await assert.rejects(checkout(db,'a',fresh),/soldout/);
await assert.rejects(checkout(db,undefined,{...fresh,guest:true}),/soldout/);
assert.equal((await update(db,{...edit,revision:1,available:true})).revision,2);
await assert.rejects(checkout(db,'a',fresh),/price/);
assert.equal((await checkout(db,'a',{...fresh,total:1885})).receipt.total,1885);
console.log('PASS owner check, queue, search, transitions, history, isolation, inventory and pricing');
