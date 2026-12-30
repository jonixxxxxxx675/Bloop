import {env} from 'cloudflare:workers';
import {getChatGPTUser, chatGPTSignInPath} from '../../chatgpt-auth';
import {account, register, checkout, preferences, tracking, Invalid} from '@/lib/accounts';

export const dynamic = 'force-dynamic';
const json = (body:unknown, status=200) => Response.json(body, {status,headers:{'Cache-Control':'private, no-store','X-Bloop-Time':String(Date.now())}});

export async function GET(request:Request) {
  const user = await getChatGPTUser();
  const track=new URL(request.url).searchParams.get('track');
  if(track!==null){
    if(!user)return json({error:'signin'},401);
    try {return json(await tracking(env.DB,user.userId,track.split(',')));}
    catch(e){return json({error:'tracking'},e instanceof Invalid?400:503);}
  }
  if (!user) return json({alias:null,orders:[],signin:chatGPTSignInPath('/?profile=1')});
  const offset = Number(new URL(request.url).searchParams.get('offset'));
  if (!Number.isSafeInteger(offset) || offset < 0) return json({error:'invalid'},400);
  return json(await account(env.DB,user.userId,offset,new URL(request.url).searchParams.has('summary')));
}

export async function POST(request:Request) {
  const h = request.headers;
  if (h.get('x-bloop') !== 'demo' || h.get('sec-fetch-site') === 'cross-site' ||
      h.get('content-type')?.split(';')[0] !== 'application/json') return json({error:'forbidden'},403);
  if (Number(h.get('content-length')) > 32768) return json({error:'size'},413);
  const raw = await request.text();
  if (raw.length > 32768) return json({error:'size'},413);
  try {
    const body = JSON.parse(raw);
    const user = await getChatGPTUser();
    if (body?.action === 'register') {
      if (!user) return json({error:'signin'},401);
      return json(await register(env.DB,user.userId,body.alias,body.favorites));
    }
    if (body?.action === 'favorites' || body?.action === 'avatar') {
      if (!user) return json({error:'signin'},401);
      const updated=await preferences(env.DB,user.userId,body);
      if(body.action==='avatar')await env.BUCKET.delete('avatars/'+encodeURIComponent(user.userId)+'.jpg');
      return json(updated);
    }
    if (body?.action === 'order') return json(await checkout(env.DB,user?.userId,body));
    return json({error:'invalid'},400);
  } catch (e) {
    if (e instanceof SyntaxError) return json({error:'invalid'},400);
    if (e instanceof Invalid) return json({error:e.message},e.message === 'signin' ? 401 : 400);
    return json({error:'unavailable'},503);
  }
}
