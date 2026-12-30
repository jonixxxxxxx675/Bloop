import catalog from './catalog.json' with {type:'json'};

export function isAdmin(user:{userId:string,email:string}|null,owner?:string){
  return !!user?.userId && !!owner?.trim() && user.email.toLowerCase()===owner.trim().toLowerCase();
}
export class BadInput extends Error {}
type Params={since:number,until:number,stage:number,limit:number,q:string,offset?:number};
export async function listOrders(db:D1Database,{since,until,stage,limit,q,offset=0}:Params){
  if(![since,until,stage,limit,offset].every(Number.isSafeInteger) || since<0 || until<=since || offset<0 ||
      stage< -1 || stage>3 || limit<1 || limit>200 || q.length>64)throw new BadInput();
  const match=`FROM orders o JOIN profiles p ON p.owner=o.owner
    WHERE o.created>=? AND o.created<? AND (?='' OR instr(lower(o.id),lower(?))=1
    OR instr(lower(p.alias),lower(?))>0 OR instr(p.alias,?)>0 OR instr(p.alias,?)>0 OR instr(p.alias,?)>0 OR EXISTS
      (SELECT 1 FROM json_each(o.items) WHERE instr(lower(json_extract(value,'$.name')),lower(?))>0))`;
  const term=q.trim().replace(/^#/,'');
  const lower=term.toLocaleLowerCase('uk');
  const args=[since,until,term,term,term,lower,term.toLocaleUpperCase('uk'),lower.slice(0,1).toUpperCase()+lower.slice(1),term];
  const [counts,list]=await db.batch<Record<string,unknown>>([
    db.prepare(`SELECT coalesce(o.stage,3) AS step,count(*) AS n,sum(o.total) AS total,
      sum(coalesce(o.cups,(SELECT sum(json_extract(value,'$.quantity')) FROM json_each(o.items)))) AS cups
      ${match} GROUP BY coalesce(o.stage,3)`).bind(...args),
    db.prepare(`SELECT o.id,o.created,o.total,o.discount,o.method,o.items,p.alias,coalesce(o.stage,3) AS stage
      ${match} AND (?=-1 OR coalesce(o.stage,3)=?)
      ORDER BY o.created DESC,o.id DESC LIMIT ? OFFSET ?`).bind(...args,stage,stage,limit,offset)
  ]);
  return {counts:counts.results,orders:list.results.map(row=>({...row,items:JSON.parse(String(row.items))}))};
}
export async function update(db:D1Database,body:Record<string,unknown>){
  if(!body || typeof body.id!=='string')throw new BadInput();
  if(body.action==='advance'){
    const {id,stage}=body;
    if(!/^[a-f0-9-]{36}$/i.test(id) || typeof stage!=='number' || ![0,1,2].includes(stage))throw new BadInput();
    return db.prepare('UPDATE orders SET stage=stage+1 WHERE id=? AND stage=? RETURNING id,stage')
      .bind(id,stage).first();
  }
  if(body.action==='menu'){
    const {id,price,available,revision}=body;
    if(!catalog.drinks.some(d=>d.id===id) || typeof available!=='boolean' ||
       typeof price!=='number'|| !Number.isInteger(price)||price<1||price>99999||
       typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0)throw new BadInput();
    // Reject edits made against a stale copy, including a simultaneous first edit.
    const statement=revision===0?
      'INSERT INTO menu(id,price,available,revision) VALUES(?,?,?,1) ON CONFLICT(id) DO NOTHING RETURNING revision':
      'UPDATE menu SET price=?,available=?,revision=revision+1 WHERE id=? AND revision=? RETURNING revision';
    const params=revision===0?[id,price,+available]:[price,+available,id,revision];
    return db.prepare(statement).bind(...params).first();
  }
  throw new BadInput();
}
