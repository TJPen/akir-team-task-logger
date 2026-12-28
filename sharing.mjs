import {b64,bytes} from './push.mjs';
import {centralDate,fail} from './domain.mjs';
import {patchTask,processRecurrences} from './workflows.mjs';
const person='Ms. Tay';
export async function shareHash(token){return b64(await crypto.subtle.digest('SHA-256',bytes(token)));}
export async function manageShare(req,env,user,body,now){
 if(user.name!=='TJ')fail('Only TJ can manage shared links.',403);
 if(req.method==='GET'){
  const link=await env.DB.prepare('SELECT created_at FROM task_share_links WHERE person=? AND revoked_at IS NULL').bind(person).first();
  return Response.json({person,active:!!link,created_at:link?.created_at??null});
 }
 if(req.method==='POST'){
  await body(req);const token=b64(crypto.getRandomValues(new Uint8Array(32))),id=await shareHash(token);
  await env.DB.batch([env.DB.prepare('UPDATE task_share_links SET revoked_at=? WHERE person=? AND revoked_at IS NULL').bind(now,person),env.DB.prepare('INSERT INTO task_share_links(id,person,created_by,created_at) VALUES(?,?,?,?)').bind(id,person,user.name,now)]);
  return Response.json({person,url:new URL('/shared.html',req.url).href+'#'+token}, {status:201});
 }
 if(req.method==='DELETE'){
  await body(req);await env.DB.prepare('UPDATE task_share_links SET revoked_at=? WHERE person=? AND revoked_at IS NULL').bind(now,person).run();
  return Response.json({ok:true});
 }
 fail('Method not allowed.',405);
}
export async function sharedRoute(req,env,ctx,helpers,now){
 const {body,jobStatements,processJobs}=helpers,path=new URL(req.url).pathname;
 const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
 if(!token)fail('This link is unavailable. Ask TJ for a new link.',401);
 const id=await shareHash(token),link=await env.DB.prepare('SELECT id,person FROM task_share_links WHERE id=? AND revoked_at IS NULL').bind(id).first();
 if(!link)fail('This link is unavailable. Ask TJ for a new link.',401);
 if(path==='/api/shared-tasks'&&req.method==='GET'){
  const {results:tasks}=await env.DB.prepare("SELECT id,company,category,description,due_date,status,progress,priority,version,tay_notes FROM tasks WHERE assignee=? AND deleted_at IS NULL AND EXISTS(SELECT 1 FROM task_share_links WHERE id=? AND revoked_at IS NULL) ORDER BY status,CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,due_date,created_at DESC LIMIT 2000").bind(link.person,id).all();
  return Response.json({person:link.person,today:centralDate(now),tasks});
 }
 const match=path.match(/^\/api\/shared-tasks\/([\w-]+)$/);
 if(match&&req.method==='PATCH'){
  const data=await body(req),keys=Object.keys(data);
  if(Object.hasOwn(data,'tay_notes')){
   // Use the previous note as an independent concurrency guard. Reminder jobs
   // track task version, so a note edit must never bump that version.
   if(keys.some(k=>!['version','tay_notes','previous'].includes(k))||
      !Number.isInteger(data.version)||typeof data.previous!=='string'||
      typeof data.tay_notes!=='string'||data.tay_notes.length>2000||data.tay_notes.includes('\0'))
     fail('Use a progress note of up to 2,000 characters.');
   const result=await env.DB.prepare(`UPDATE tasks SET tay_notes=?
    WHERE id=? AND assignee=? AND deleted_at IS NULL AND version=? AND tay_notes=?
    AND EXISTS(SELECT 1 FROM task_share_links WHERE id=? AND person=? AND revoked_at IS NULL)`)
    .bind(data.tay_notes,match[1],link.person,data.version,data.previous,id,link.person).run();
   if(!result.meta.changes)fail('The task or note changed. Review the latest version before saving.',409);
   return Response.json({ok:true});
  }
  if(keys.some(k=>!['version','progress','priority'].includes(k))||!keys.some(k=>k==='progress'||k==='priority'))fail('This link can only change status, priority and progress notes.');
  if(Object.hasOwn(data,'progress')&&typeof data.progress!=='string'||Object.hasOwn(data,'priority')&&typeof data.priority!=='string')fail('Choose a valid status or priority.');
  const task=await env.DB.prepare('SELECT id,blocked_reason FROM tasks WHERE id=? AND assignee=? AND deleted_at IS NULL').bind(match[1],link.person).first();if(!task)fail('Task not found.',404);
  if(data.progress==='blocked')data.blocked_reason=task.blocked_reason||'Marked blocked from the shared task list; follow up for details.';
  await patchTask(env,match[1],data,{name:link.person},now,jobStatements,{id:link.id});
  ctx.waitUntil((async()=>{await processRecurrences(env,jobStatements);await processJobs(env);})().catch(()=>console.error(JSON.stringify({event:'shared_task_automation_failed'}))));
  return Response.json({ok:true});
 }
 fail('Not found.',404);
}
