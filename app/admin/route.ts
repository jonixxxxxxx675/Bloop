import {env} from 'cloudflare:workers';
import {getChatGPTUser,chatGPTSignInPath} from '../chatgpt-auth';
import {isAdmin} from '@/lib/operations';
import catalog from '@/lib/catalog.json';
import admin from './admin.html?raw';
import store from '../store.html?raw';

export const dynamic='force-dynamic';
const symbols=store.slice(store.indexOf('<svg class="definitions"'),store.indexOf('<div id="backdrop"'));
const {ice,extras,sweetness,drinks}=catalog;
const page=admin.replace('<!--symbols-->',()=>symbols).replace('BLOOP_JSON',()=>
  JSON.stringify({ice,extras,sweetness,drinks}).replace(/</g,'\\u003c'));
export async function GET(){
  const user=await getChatGPTUser();
  const headers={'Cache-Control':'private, no-store','Content-Type':'text/html; charset=utf-8',
    'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
  if(!isAdmin(user,env.BLOOP_ADMIN_EMAIL)){
    const link=user?'<a href="/">До меню</a>':`<a target="_top" href="${chatGPTSignInPath('/admin')}">Увійти через ChatGPT</a>`;
    return new Response(`<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Bloop · Доступ</title><link rel="stylesheet" href="/admin.css?v=1">
      <main class="locked"><h1>Bloop</h1><p>Панель доступна лише власнику сайту.</p>${link}</main></html>`,
      {headers,status:user?403:401});
  }
  return new Response(page,{headers});
}
