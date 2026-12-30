import catalog from './catalog.json' with {type:'json'};

const {drinks, sizes, sweetness, ice} = catalog;
const extras: Record<string,(string[] | number)[]> = catalog.extras;
type Receipt = { id:string, created:number, total:number, items:string, discount:number, method:string|null, cups:number, stage:number };
type MenuSetting = {id:string, price:number, available:number, revision:number};
export async function readMenu(db:D1Database) {
  const {results}=await db.prepare('SELECT id,price,available,revision FROM menu').bind().all<MenuSetting>();
  const menu=drinks.map(d=>{
    const change=results.find(row=>row.id===d.id);
    return {...d, price:change?.price??d.price, available:change?.available!==0, revision:change?.revision??0};
  });
  return {menu,version:results.reduce((v,row)=>v+row.revision,0)};
}
type Input = { id:string, size:number, sweet:number, ice:number, extra:string[], quantity:number };
export class Invalid extends Error {}
function check(condition:unknown, code='invalid'): asserts condition {
  if (!condition) throw new Invalid(code);
}
const index = (n:number, list:unknown[]) => Number.isInteger(n) && n >= 0 && n < list.length;
const unpack = (row:Receipt) => ({...row, items:JSON.parse(row.items)});

export function quote(input:unknown) {
  check(Array.isArray(input) && input.length > 0 && input.length <= 100);
  const items = input.map((row:Input) => {
    check(row && typeof row === 'object');
    const {id, size, sweet, extra, quantity} = row;
    const drink = drinks.find(d => d.id === id);
    check(drink && index(size, sizes) && index(sweet, sweetness) && (drink.hot || index(row.ice, ice)));
    check(Number.isInteger(quantity) && quantity > 0 && quantity <= 99);
    check(Array.isArray(extra) && new Set(extra).size === extra.length && extra.every(k => drink.extras.includes(k)));
    const unit = drink.price + Number(sizes[size][2]) + extra.reduce((s,k) => s + Number(extras[k][1]),0);
    return {id, name:drink.name, size, ml:sizes[size][1], sweet, ice:drink.hot ? null : row.ice, extra, quantity, unit};
  });
  return {items, total:items.reduce((sum,o) => sum + o.unit * o.quantity,0)};
}

const fields='id,created,total,items,discount,method,cups,coalesce(stage,3) AS stage';
export async function tracking(db:D1Database,owner:string,ids:string[]){
  check(ids.length>0 && ids.length<=50 && ids.every(id=>/^[a-f0-9-]{36}$/i.test(id)));
  const marks=ids.map(()=>'?').join(',');
  return (await db.prepare(`SELECT id,coalesce(stage,3) AS stage FROM orders WHERE owner=? AND id IN (${marks})`)
    .bind(owner,...ids).all()).results;
}
// Older receipts predate the cup counter. Count their quantities without rewriting them.
const countCups=`SELECT coalesce(sum(coalesce(cups,
  (SELECT sum(json_extract(value,'$.quantity')) FROM json_each(orders.items)))),0) AS count FROM orders WHERE owner=?`;
export async function account(db:D1Database, owner:string, offset=0, summary=false) {
  const profile=await db.prepare(`SELECT alias,avatar,favorites, (${countCups}) AS count FROM profiles WHERE owner=?`)
    .bind(owner,owner).first<{alias:string,avatar:string,favorites:string,count:number}>();
  if(!profile)return {alias:null,orders:[],more:false,count:0};
  const results=summary?[]:(await db.prepare(`SELECT ${fields} FROM orders WHERE owner=? ORDER BY created DESC,id DESC LIMIT 11 OFFSET ?`)
    .bind(owner,offset).all<Receipt>()).results;
  return {...profile,favorites:JSON.parse(profile.favorites),orders:results.slice(0,10).map(unpack),more:results.length>10};
}

function favoriteIds(input:unknown) {
  check(Array.isArray(input)&&input.length<=drinks.length&&input.every(id=>drinks.some(d=>d.id===id)));
  return JSON.stringify([...new Set(input)]);
}
export async function register(db:D1Database, owner:string, name:unknown, favorites:unknown=[]) {
  check(typeof name==='string','alias');
  const alias=name.trim().normalize('NFC');
  check(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._’'-]{0,31}$/u.test(alias),'alias');
  await db.prepare('INSERT INTO profiles(owner,alias,created,favorites) VALUES(?,?,?,?) ON CONFLICT(owner) DO NOTHING')
    .bind(owner,alias,Date.now(),favoriteIds(favorites)).run();
  return account(db,owner);
}
export async function preferences(db:D1Database, owner:string, body:Record<string,unknown>) {
  if(body.action==='avatar'){
    check(drinks.some(d=>d.id===body.avatar));
    await db.prepare('UPDATE profiles SET avatar=? WHERE owner=?').bind(body.avatar,owner).run();
  }else{
    await db.prepare('UPDATE profiles SET favorites=? WHERE owner=?').bind(favoriteIds(body.favorites),owner).run();
  }
  const state=await account(db,owner,0,true);
  check(state.alias,'signin');
  return state;
}
export function reward(items: {quantity:number,unit:number}[],previous:number) {
  let cups=0,discount=0;
  for(const item of items){
    const start=previous+cups;
    cups+=item.quantity;
    discount+=(Math.floor((previous+cups)/10)-Math.floor(start/10))*item.unit;
  }
  return {cups,discount};
}
export async function checkout(db:D1Database, owner:string | undefined, body:Record<string,unknown>) {
  const {items}=quote(body.items);
  const method=body.method??'pickup';
  check(method==='pickup'||method==='delivery');
  const created=Date.now(), id=crypto.randomUUID();
  const {menu,version}=await readMenu(db);
  let available=true;
  for(const item of items){
    const index=drinks.findIndex(d=>d.id===item.id);
    item.unit+=menu[index].price-drinks[index].price;
    if(!menu[index].available)available=false;
  }
  const subtotal=items.reduce((sum,o)=>sum+o.unit*o.quantity,0);
  if(body.guest===true){
    check(available,'soldout');
    check(subtotal===body.total,'price');
    return {guest:true,receipt:{id,items,total:subtotal,discount:0,method,created}};
  }
  check(owner && body.guest===false,'signin');
  const key=body.request;
  check(typeof key==='string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(key));
  const snapshot=JSON.stringify(items);
  const lookUp=()=>db.prepare(`SELECT ${fields} FROM orders WHERE owner=? AND request=?`).bind(owner,key);
  const cached=await lookUp().first<Receipt>();
  const validate=(row:Receipt)=>{
    // A retry after a price edit must return the original receipt.
    const withoutPrice=(lines:typeof items)=>JSON.stringify(lines.map(({unit,...rest})=>rest));
    check(withoutPrice(JSON.parse(row.items))===withoutPrice(items) && row.method===method && row.total===body.total,'price');
    return {guest:false,receipt:unpack(row)};
  };
  if(cached)return validate(cached);
  check(available,'soldout');
  const current=await db.prepare(countCups).bind(owner).first<{count:number}>();
  const previous=current?.count??0;
  const {cups,discount}=reward(items,previous);
  const total=subtotal-discount;
  check(body.total===total,'price');
  // Check the count again during the atomic write, including concurrent requests.
  const [,read]=await db.batch<Receipt>([
    db.prepare(`INSERT INTO orders(id,owner,request,created,total,items,cups,discount,method,stage)
      SELECT ?,owner,?,?,?,?,?,?,?,0 FROM profiles WHERE owner=? AND (${countCups})=?
      AND (SELECT coalesce(sum(revision),0) FROM menu)=?
      ON CONFLICT(owner,request) DO NOTHING`)
      .bind(id,key,created,total,snapshot,cups,discount,method,owner,owner,previous,version),
    lookUp()
  ]);
  if(!read.results[0]){
    const member=await db.prepare('SELECT owner FROM profiles WHERE owner=?').bind(owner).first();
    throw new Invalid(member?'price':'signin');
  }
  return validate(read.results[0]);
}
