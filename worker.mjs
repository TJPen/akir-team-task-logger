import {ASSETS} from './assets.mjs';
import {bytes,b64,unb64,validEndpoint,sendPush} from './push.mjs';
import {PEOPLE,COMPANIES,DAY,fail,centralDate,morning,validateTask} from './domain.mjs';
import {workflowRoute,processRecurrences,processDigests} from './workflows.mjs';
import {sharedRoute,manageShare} from './sharing.mjs';
export {centralDate,morning,validateTask} from './domain.mjs';
const json=(data,status=200,headers={})=>Response.json(data,{status,headers});
async function hash(s){return b64(await crypto.subtle.digest('SHA-256',bytes(s)));}
async function hmac(s,secret){const k=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64(await crypto.subtle.sign('HMAC',k,bytes(s)));}
async function passwordMatches(s,secret){const k=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);const sig=await crypto.subtle.sign('HMAC',k,bytes(secret));return crypto.subtle.verify('HMAC',k,sig,bytes(s));}
async function body(req){
 if(!req.headers.get('content-type')?.startsWith('application/json')) fail('JSON required.',415);
 const reader=req.body?.getReader();if(!reader)fail('Request body required.');let n=0,chunks=[];
 while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>20000){await reader.cancel();fail('Request is too large.',413);}chunks.push(value);}
 const all=new Uint8Array(n);let i=0;for(const x of chunks){all.set(x,i);i+=x.length;}
 try{const value=JSON.parse(new TextDecoder().decode(all));if(!value||typeof value!=='object'||Array.isArray(value))fail('JSON object required.');return value;}catch{fail('Invalid JSON object.');}
}
function cookie(req){return req.headers.get('cookie')?.match(/(?:^|;\s*)team_session=([A-Za-z0-9_-]+)/)?.[1];}
async function session(req,env){const token=cookie(req);if(!token)return false;const row=await env.DB.prepare('SELECT person FROM sessions WHERE id=? AND expires_at>?').bind(await hash(token),Date.now()).first();return row&&PEOPLE.includes(row.person)?{name:row.person,role:row.person==='TJ'?'admin':'member'}:null;}
export function jobStatements(env,t,kind,now,expectedVersion=t.version){
 const before=new Date(Date.parse(t.due_date+'T12:00:00Z')-DAY).toISOString().slice(0,10);
 const specs=[...(kind==='silent'?[]:[[kind,now,now+DAY]]),['before',morning(before),morning(before)+DAY],['due',morning(t.due_date),morning(t.due_date)+DAY]];
 return specs.filter(([k,at])=>k===kind||at>now).map(([k,at,expiry])=>env.DB.prepare("INSERT OR IGNORE INTO jobs(id,task_id,version,kind,run_at,expires_at) SELECT ?,id,version,?,?,? FROM tasks WHERE id=? AND version=? AND deleted_at IS NULL AND status='open'").bind(`${t.id}:${expectedVersion}:${k}`,k,at,expiry,t.id,expectedVersion));
}
export async function processJobs(env,now=Date.now(),limit=2){
 await env.DB.batch([
 env.DB.prepare("UPDATE jobs SET state='expired',last_error=COALESCE(last_error,'No enabled phone before reminder expired') WHERE state='pending' AND expires_at<=?").bind(now),
 env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now),env.DB.prepare('DELETE FROM login_limits WHERE expires_at<?').bind(now)]);
 const {results:jobs}=await env.DB.prepare("SELECT * FROM jobs WHERE state='pending' AND run_at<=? AND expires_at>? AND lease_until<? ORDER BY run_at LIMIT ?").bind(now,now,now,limit).all();
 for(const job of jobs){
 const claim=await env.DB.prepare("UPDATE jobs SET lease_until=?,attempts=attempts+1 WHERE id=? AND state='pending' AND lease_until<?").bind(now+120000,job.id,now).run();if(!claim.meta.changes)continue;
 const t=await env.DB.prepare('SELECT * FROM tasks WHERE id=? AND deleted_at IS NULL').bind(job.task_id).first();
 if(!t||!PEOPLE.includes(t.assignee)||t.status!=='open'||t.version!==job.version){await env.DB.prepare("UPDATE jobs SET state='cancelled' WHERE id=?").bind(job.id).run();continue;}
 const {results:subs}=await env.DB.prepare('SELECT * FROM subscriptions WHERE person=? AND verified=1 LIMIT 10').bind(t.assignee).all();
 const {results:delivered}=await env.DB.prepare('SELECT subscription_id FROM deliveries WHERE job_id=?').bind(job.id).all();
 const remaining=subs.filter(s=>!delivered.some(d=>d.subscription_id===s.id));
 let pending=subs.length===0||remaining.length>2,error=subs.length===0?'Waiting for an enabled phone':null;
 for(const sub of remaining.slice(0,2)){
 const current=await env.DB.prepare("SELECT id FROM tasks WHERE id=? AND version=? AND deleted_at IS NULL AND status='open'").bind(t.id,t.version).first();if(!current)break;
 try{
 const heading={assigned:'New task for you',updated:'Your task was updated',before:'Due tomorrow',due:'Due today'}[job.kind];
 const res=await sendPush(sub,{title:heading,body:`${COMPANIES[t.company]} · ${t.description.slice(0,180)} · Due ${t.due_date}`,tag:job.id,url:`/?task=${t.id}`},env);
 if(res.ok){await env.DB.prepare('INSERT OR IGNORE INTO deliveries(job_id,subscription_id,accepted_at) VALUES(?,?,?)').bind(job.id,sub.id,Date.now()).run();}
 else if(res.status===404||res.status===410){await env.DB.prepare('DELETE FROM subscriptions WHERE id=?').bind(sub.id).run();pending=true;error='Phone subscription expired';}
 else{pending=true;error=`Push service HTTP ${res.status}`;}
 }catch{pending=true;error='Push service temporarily unavailable';}
 }
 await env.DB.prepare("UPDATE jobs SET state=?,lease_until=?,last_error=? WHERE id=? AND state='pending'").bind(pending?'pending':'accepted',pending?now+Math.min(3600000,300000*2**Math.min(job.attempts,4)):0,error,job.id).run();
 }
}
async function route(req,env,ctx){
 const url=new URL(req.url),path=url.pathname,now=Date.now();
 if(req.method==='GET'&&ASSETS[path]){const a=ASSETS[path];return new Response(a.base64?unb64(a.body):a.body,{headers:{'Content-Type':a.type,'Cache-Control':path==='/sw.js'||path==='/'?'no-cache':'public, max-age=300'}});}
 if(!path.startsWith('/api/'))return json({error:'Not found'},404);
 if(req.method!=='GET'&&req.headers.get('origin')!==url.origin)fail('Request origin not allowed.',403);
 if(path==='/api/login'&&req.method==='POST'){
 const b=await body(req);if(typeof b.password!=='string'||b.password.length>256)fail('Enter your password.');
 const bucket=Math.floor(now/900000),ip=req.headers.get('cf-connecting-ip')||'unknown';const id=await hmac(`${ip}:${bucket}`,env.LOGIN_PEPPER);
 const lim=await env.DB.prepare('INSERT INTO login_limits(id,count,expires_at) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count').bind(id,(bucket+1)*900000).first();
 if(lim.count>10)return json({error:'Too many attempts. Please try again in 15 minutes.'},429,{'Retry-After':'900'});
 const accounts=[['TJ',env.TJ_PASSWORD],['Ms. Tay',env.MSTAY_PASSWORD]];
 const matches=await Promise.all(accounts.map(([,password])=>passwordMatches(b.password,password)));
 const account=accounts.find((_,i)=>matches[i]);if(!account)fail('That password does not match. Try again.',401);
 const person=account[0];
 const token=b64(crypto.getRandomValues(new Uint8Array(32)));await env.DB.prepare('INSERT INTO sessions(id,expires_at,person) VALUES(?,?,?)').bind(await hash(token),now+30*DAY,person).run();
 return json({ok:true},200,{'Set-Cookie':`team_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`});
 }
 if(path==='/api/shared-tasks'||path.startsWith('/api/shared-tasks/'))return sharedRoute(req,env,ctx,{body,jobStatements,processJobs},now);
 const user=await session(req,env);if(!user)fail('Sign in with your password.',401);
 if(path==='/api/share-links')return manageShare(req,env,user,body,now);
 if(path==='/api/logout'&&req.method==='POST'){const b=await body(req);await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(await hash(cookie(req))),env.DB.prepare('DELETE FROM subscriptions WHERE id=? AND person=?').bind(await hash(typeof b.endpoint==='string'?b.endpoint:''),user.name)]);return json({ok:true},200,{'Set-Cookie':'team_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'});}
 if(path==='/api/state'&&req.method==='GET'){
 const view=url.searchParams.get('view')||'default';
 if(!['default','mine','created'].includes(view))fail('Unknown task view.');
 const where=view==='created'?'t.created_by=?':view==='mine'||user.name!=='TJ'?'t.assignee=?':"?='TJ'";
 const [tasks,devices,preferences]=await env.DB.batch([env.DB.prepare(`SELECT t.*,
 (SELECT state FROM jobs WHERE task_id=t.id AND version=t.version ORDER BY CASE kind WHEN 'assigned' THEN 0 WHEN 'updated' THEN 0 ELSE 1 END,run_at DESC LIMIT 1) AS notification_state,
 (SELECT COUNT(*) FROM checklist_items c WHERE c.task_id=t.id) checklist_total,
 (SELECT COUNT(*) FROM checklist_items c WHERE c.task_id=t.id AND c.done=1) checklist_done,
 (SELECT COUNT(*) FROM comments c WHERE c.task_id=t.id) comment_count,
 (SELECT COUNT(*) FROM attachments a WHERE a.task_id=t.id) attachment_count,
 (SELECT cadence FROM recurring_series s WHERE s.id=t.series_id AND s.active=1) recurrence
 FROM tasks t WHERE t.deleted_at IS NULL AND (${where}) ORDER BY status,CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,due_date,created_at DESC LIMIT 2000`).bind(user.name),env.DB.prepare('SELECT person,COUNT(*) AS count FROM subscriptions WHERE verified=1 GROUP BY person'),env.DB.prepare('SELECT digest_enabled FROM user_preferences WHERE person=?').bind(user.name)]);
 return json({user,tasks:tasks.results,devices:devices.results.filter(d=>PEOPLE.includes(d.person)),preferences:{digest_enabled:preferences.results[0]?.digest_enabled!==0},today:centralDate(now),vapid:env.VAPID_PUBLIC,view});
 }
 const workflowResponse=await workflowRoute(req,env,ctx,user,{body,jobStatements,processJobs},now);
 if(workflowResponse)return workflowResponse;
 if(path==='/api/subscriptions'&&req.method==='POST'){
 const b=await body(req),s=b.subscription;if(b.person&&b.person!==user.name)fail('You can only enable notifications for yourself.',403);b.person=user.name;if(!s||typeof s.endpoint!=='string'||s.endpoint.length>2048||!validEndpoint(s.endpoint))fail('This phone’s push service is not supported.');
 try{if(unb64(s.keys.p256dh).length!==65||unb64(s.keys.auth).length!==16)throw Error();await crypto.subtle.importKey('raw',unb64(s.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]);}catch{fail('Invalid phone subscription. Please enable notifications again.');}
 const id=await hash(s.endpoint),existing=await env.DB.prepare('SELECT id,person,verified FROM subscriptions WHERE id=?').bind(id).first();
 if(existing&&existing.verified&&existing.person!==user.name)fail('This browser is connected to another person. Disconnect it before enabling your notifications.',409);
 if(!existing&&(await env.DB.prepare('SELECT COUNT(*) AS n FROM subscriptions WHERE person=?').bind(b.person).first()).n>=10)fail('This person already has 10 enabled devices.');
 const savedSubscription=await env.DB.prepare('INSERT INTO subscriptions(id,person,endpoint,p256dh,auth,created_at,verified) VALUES(?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET person=excluded.person,p256dh=excluded.p256dh,auth=excluded.auth,verified=1 WHERE subscriptions.person=excluded.person OR subscriptions.verified=0').bind(id,b.person,s.endpoint,s.keys.p256dh,s.keys.auth,now).run();
 if(!savedSubscription.meta.changes)fail('This browser is connected to another person.',409);
 await env.DB.prepare("UPDATE jobs SET lease_until=0 WHERE state='pending' AND last_error='Waiting for an enabled phone' AND task_id IN(SELECT id FROM tasks WHERE assignee=?)").bind(b.person).run();
 ctx.waitUntil(processJobs(env).catch(()=>console.error(JSON.stringify({event:'push_processing_failed'}))));return json({ok:true});
 }
 if(path==='/api/subscriptions/remove'&&req.method==='POST'){const b=await body(req);if(typeof b.endpoint!=='string')fail('Invalid subscription.');await env.DB.prepare('DELETE FROM subscriptions WHERE id=? AND person=?').bind(await hash(b.endpoint),user.name).run();return json({ok:true});}
 if(path==='/api/push-test'&&req.method==='POST'){
 const b=await body(req);if(typeof b.endpoint!=='string')fail('Enable notifications first.');const s=await env.DB.prepare('SELECT * FROM subscriptions WHERE id=? AND person=? AND verified=1').bind(await hash(b.endpoint),user.name).first();if(!s)fail('Enable notifications first.');
 const res=await sendPush(s,{title:'You’re connected',body:`${s.person}, this phone is ready for team task reminders.`,tag:'setup-test',url:'/'},env);
 if(!res.ok)fail('The push service did not accept this test. Try enabling notifications again.',502);return json({ok:true});
 }
 return json({error:'Not found'},404);
}
export default {
 async fetch(req,env,ctx){
 let response;try{response=await route(req,env,ctx);}catch(e){if(!e.status)console.error(JSON.stringify({event:'request_error',path:new URL(req.url).pathname,message:e.message}));response=json({error:e.status?e.message:'Something went wrong. Please try again.'},e.status||500);}
 const h=new Headers(response.headers);h.set('X-Content-Type-Options','nosniff');h.set('Referrer-Policy','no-referrer');h.set('X-Frame-Options','DENY');h.set('Strict-Transport-Security','max-age=31536000');
 if(!h.has('Content-Security-Policy'))h.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 if(new URL(req.url).pathname.startsWith('/api/')||new URL(req.url).pathname==='/shared.html')h.set('Cache-Control','no-store');
 h.set('X-Robots-Tag','noindex, nofollow, noarchive');
 return new Response(response.body,{status:response.status,headers:h});
 },
 async scheduled(event,env){await processRecurrences(env,jobStatements,event.scheduledTime);await processJobs(env,event.scheduledTime,1);await processDigests(env,event.scheduledTime);}
};
