import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';

export const dynamic='force-dynamic';
const key=(owner:string)=>'avatars/'+encodeURIComponent(owner)+'.jpg';
const fail=(status:number)=>Response.json({error:'avatar'},{status});

export async function GET(){
  const user=await getChatGPTUser();
  if(!user)return fail(401);
  const object=await env.BUCKET.get(key(user.userId));
  if(!object)return fail(404);
  return new Response(object.body,{headers:{
    'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff',
    'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'"
  }});
}
export async function POST(request:Request){
  const user=await getChatGPTUser(), h=request.headers;
  if(!user || h.get('x-bloop')!=='demo' || h.get('sec-fetch-site')==='cross-site')return fail(403);
  const length=Number(h.get('content-length'));
  if(!request.body||h.get('content-type')!=='image/jpeg'||length>98304)return fail(413);
  const buffer=new Uint8Array(98304);
  let used=0;
  const reader=request.body.getReader();
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    if(used+value.length>buffer.length){await reader.cancel();return fail(413);}
    buffer.set(value,used);used+=value.length;
  }
  const photo=buffer.subarray(0,used);
  if((length&&used!==length)||photo[0]!==255||photo[1]!==216||photo[2]!==255||
    photo.at(-2)!==255||photo.at(-1)!==217)return fail(400);
  const owner=user.userId;
  if(!await env.DB.prepare('SELECT owner FROM profiles WHERE owner=?').bind(owner).first())return fail(403);
  await env.BUCKET.put(key(owner),photo);
  await env.DB.prepare("UPDATE profiles SET avatar='photo' WHERE owner=?").bind(owner).run();
  return Response.json({avatar:'photo'});
}
