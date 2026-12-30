import page from './store.html?raw';
import catalog from '@/lib/catalog.json';
import {env} from 'cloudflare:workers';
import {readMenu} from '@/lib/accounts';
export const dynamic='force-dynamic';
export async function GET() {
  const {menu}=await readMenu(env.DB);
  const data={...catalog,drinks:menu};
  const site=page.replace('BLOOP_CATALOG_JSON',()=>JSON.stringify(data).replace(/</g,'\\u003c'));
  return new Response(site, {headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff'
  }});
}
