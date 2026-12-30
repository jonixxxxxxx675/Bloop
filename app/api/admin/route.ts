import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {BadInput,isAdmin,listOrders,update} from '@/lib/operations';
import {readMenu} from '@/lib/accounts';

export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const allowed=async()=>isAdmin(await getChatGPTUser(),env.BLOOP_ADMIN_EMAIL);
const failure=(error:unknown)=>error instanceof BadInput || error instanceof SyntaxError
  ? json({error:'invalid'},400):json({error:'unavailable'},503);
export async function GET(req:Request){
  if(!await allowed())return json({error:'forbidden'},403);
  const p=new URL(req.url).searchParams;
  try {
    if(p.has('menu'))return json((await readMenu(env.DB)).menu);
    return json(await listOrders(env.DB,{
      since:Number(p.get('since')),until:Number(p.get('until')??Date.now()+1),
      stage:Number(p.get('stage')??-1),limit:Number(p.get('limit')??30),offset:Number(p.get('offset')),q:p.get('q')??''
    }));
  }catch(e){return failure(e);}
}
export async function POST(req:Request){
  const h=req.headers;
  if(!await allowed() || h.get('x-bloop')!=='admin' || h.get('content-type')!=='application/json' ||
    !['same-origin',null].includes(h.get('sec-fetch-site')))return json({error:'forbidden'},403);
  if(Number(h.get('content-length'))>1024)return json({error:'size'},413);
  try{
    const raw=await req.text();
    if(raw.length>1024)throw new BadInput();
    const result=await update(env.DB,JSON.parse(raw));
    return result?json(result):json({error:'changed'},409);
  }catch(e){return failure(e);}
}
