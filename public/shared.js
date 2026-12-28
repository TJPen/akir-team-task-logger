import {celebrateCompletion,clearCelebration} from './celebration.js';
const $=s=>document.querySelector(s),companies={akir:'Akir Enterprises',xpress:'Xpress One Labs – Alabama'};
const token=location.hash.slice(1),escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data=null,view='open',saving=false,noticeTimer;
async function api(path='',method='GET',body){
 const res=await fetch('/api/shared-tasks'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},credentials:'omit',cache:'no-store',body:body?JSON.stringify(body):undefined});
 const value=await res.json();if(!res.ok){const error=Error(value.error||'Unable to save. Please try again.');error.status=res.status;throw error;}return value;
}
function notice(message){$('#notice').textContent=message;$('#notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').hidden=true,5000);}
function unavailable(message){for(const d of drafts.values())clearTimeout(d.timer);drafts.clear();data=null;clearCelebration();$('#shared-list').replaceChildren();$('#shared-board').hidden=true;$('#loading').hidden=true;$('#shared-error').textContent=message;$('#shared-error').hidden=false;}
const drafts=new Map();
let requestId=0;
function noteBox(t){
 const draft=drafts.get(t.id),value=draft?.text??t.tay_notes??'';
 return `<div class="notes" data-note="${t.id}">
 <div class="notes-head"><label for="note-${t.id}">Notes</label><span class="note-state" role="status">${draft?'Unsaved':value?'Saved':''}</span></div>
 <textarea id="note-${t.id}" rows="1" maxlength="2000" aria-label="Notes for ${escape(t.description)}" placeholder="Add a progress update…">${escape(value)}</textarea>
 <div class="note-conflict" hidden></div>
 <div class="note-buttons" hidden><button class="save-note" type="button">Save note</button><button class="discard" type="button">Use saved note</button></div></div>`;
}
function sizeNote(input){
 input.style.height='auto';
 input.style.height=Math.min(310,input.scrollHeight+2)+'px';
}
function paintNote(id,message){
 const box=document.querySelector('[data-note="'+id+'"]');if(!box)return;
 const d=drafts.get(id),task=data?.tasks.find(t=>t.id===id);
 box.querySelector('.note-state').textContent=message;
 box.querySelector('.note-buttons').hidden=!d||!!d.pending;
 box.querySelector('.save-note').textContent=d?.conflict?'Save my version':'Save note';
 const warning=box.querySelector('.note-conflict');
 warning.hidden=!d?.conflict;
 warning.textContent=d?.conflict?'This task changed. Review the saved note before replacing it.\n'+(task?.tay_notes||'No saved note.'):'';
}
async function saveNote(id,confirm=false){
 const d=drafts.get(id),task=data?.tasks.find(t=>t.id===id);
 if(!d||!task)return true;
 clearTimeout(d.timer);
 if(d.pending){try{await d.pending;}catch{return false;}return !drafts.has(id);}
 if(d.conflict&&!confirm)return false;
 if(confirm){d.conflict=false;d.previous=task.tay_notes;}
 if(d.text===task.tay_notes){drafts.delete(id);paintNote(id,'Saved');return true;}
 const value=d.text;
 d.pending=api('/'+id,'PATCH',{version:task.version,tay_notes:value,previous:d.previous});
 paintNote(id,'Saving…');
 try{
  await d.pending;
  task.tay_notes=value;
  const current=data?.tasks.find(t=>t.id===id);
  if(current)current.tay_notes=value;
  d.previous=value;d.pending=null;
  if(d.text!==value)return saveNote(id);
  drafts.delete(id);paintNote(id,'Saved');return true;
 }catch(error){
  d.pending=null;
  if(error.status===401){unavailable(error.message);return false;}
  if(error.status===409){
   d.conflict=true;
   try{await load(true);}catch{}
  }
  paintNote(id,'Not saved');notice(error.message);return false;
 }
}
$('#shared-list').addEventListener('input',e=>{
 const input=e.target;if(input.tagName!=='TEXTAREA')return;
 const id=input.closest('.notes').dataset.note,task=data.tasks.find(t=>t.id===id);
 const d=drafts.get(id)||{previous:task.tay_notes};
 d.text=input.value;drafts.set(id,d);clearTimeout(d.timer);
 sizeNote(input);paintNote(id,'Unsaved');
 if(!d.conflict&&!d.pending)d.timer=setTimeout(()=>saveNote(id),900);
});
$('#shared-list').addEventListener('click',e=>{
 const box=e.target.closest('.notes');if(!box)return;
 const id=box.dataset.note,d=drafts.get(id);if(!d||d.pending)return;
 if(e.target.matches('.save-note'))saveNote(id,true);
 if(e.target.matches('.discard')){
  clearTimeout(d.timer);drafts.delete(id);
  const input=box.querySelector('textarea');input.value=data.tasks.find(t=>t.id===id).tay_notes;
  sizeNote(input);paintNote(id,'Saved');
 }
});
window.addEventListener('beforeunload',event=>{if(drafts.size){event.preventDefault();event.returnValue=true;}});

async function load(force=false){
 const seq=++requestId;
 if(!/^[A-Za-z0-9_-]{43}$/.test(token)){unavailable('This link is incomplete. Ask TJ to send you the full shared link.');return;}
 try{const fresh=await api();
 if(seq!==requestId||(!force&&data&&(saving||drafts.size||document.activeElement?.matches('textarea,select'))))return;
 data=fresh;
 for(const [id,d] of drafts){
  const t=data.tasks.find(t=>t.id===id);
  if(!t){clearTimeout(d.timer);drafts.delete(id);notice('A task is no longer shared.');}
  else if(t.tay_notes!==d.previous&&!d.pending)d.conflict=true;
 }
 $('#loading').hidden=true;$('#shared-error').hidden=true;$('#shared-board').hidden=false;render();}
 catch(e){if(e.status===401||!data)unavailable(e.message);else notice('Could not refresh. Check your connection and try again.');}
}
function render(){
 if(!data)return;
 const completed=data.tasks.filter(t=>t.status==='done').length,total=data.tasks.length;
 $('#progress-text').textContent=completed+' of '+total+' completed';$('#remaining').textContent=(total-completed)+' to go';$('#completion-progress').value=total?completed/total*100:0;
 $('#open-count').textContent=total-completed;$('#done-count').textContent=completed;
 $('#show-open').setAttribute('aria-pressed',String(view==='open'));$('#show-done').setAttribute('aria-pressed',String(view==='done'));
 const q=$('#find-task').value.trim().toLowerCase();const tasks=data.tasks.filter(t=>t.status===view&&(!q||(t.description+' '+companies[t.company]+' '+t.tay_notes).toLowerCase().includes(q)));
 $('#shared-list').innerHTML=tasks.map(t=>{
 const overdue=t.status==='open'&&t.due_date<data.today;
 const due=t.due_date===data.today?'Today':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(t.due_date+'T12:00:00Z'));
 const select=(field,label,options)=>`<label class="field">${label}<select data-field="${field}" data-id="${t.id}" class="${field}-${t[field]}" aria-label="${label}: ${escape(t.description)}">${options.map(([value,name])=>`<option value="${value}" ${t[field]===value?'selected':''}>${name}</option>`).join('')}</select></label>`;
 return `<article class="task ${overdue?'overdue':''} ${t.status==='done'?'done':''}"><div class="task-copy"><h2>${escape(t.description)}</h2><div class="meta">${t.category==='reminder'?'<span class="category">Reminder for Ms. Tay</span>':''}<span class="company ${t.company}">${companies[t.company]}</span><span class="due">${overdue?'Overdue · ':'Due '}${due}</span></div></div>${select('progress','Status',[['not_started','Not started'],['in_progress','In progress'],['blocked','Blocked'],['completed','Completed']])}${select('priority','Priority',[['normal','Normal'],['high','High'],['urgent','Urgent']])}${noteBox(t)}</article>`;
 }).join('');
 document.querySelectorAll('.notes textarea').forEach(input=>{
  const id=input.closest('.notes').dataset.note;
  input.value=drafts.get(id)?.text??data.tasks.find(t=>t.id===id).tay_notes??'';
  sizeNote(input);
  if(drafts.has(id))paintNote(id,drafts.get(id).pending?'Saving…':'Unsaved');
 });
 $('#result-count').textContent=tasks.length+' '+(tasks.length===1?'task':'tasks');$('#empty').hidden=tasks.length>0;
 $('#empty').textContent=q?'No matching tasks.':view==='done'?'Completed tasks will appear here.':'Your list is clear. Nice work!';
}
$('#shared-list').onchange=async e=>{
 const el=e.target.closest('select[data-field]');if(!el||saving||!data)return;
 const task=data.tasks.find(t=>t.id===el.dataset.id),field=el.dataset.field,value=el.value,rect=el.getBoundingClientRect();if(!task||task[field]===value)return;
 saving=true;document.querySelectorAll('#shared-list select').forEach(s=>s.disabled=true);
 try{
 if(!await saveNote(task.id)){el.value=task[field];notice('Save or review this note first.');return;}
 await api('/'+task.id,'PATCH',{version:task.version,[field]:value});
 if(field==='progress'&&value==='completed'){notice('Task complete. Nice work!');try{celebrateCompletion(rect);}catch{clearCelebration();}}
 else notice(field==='priority'?'Priority saved.':'Status saved.');
 await load(true);
 }catch(error){if(error.status===401)unavailable(error.message);else{notice(error.message);await load(true);}}
 finally{saving=false;document.querySelectorAll('#shared-list select').forEach(s=>s.disabled=false);}
};
$('#show-open').onclick=()=>{if(!saving){view='open';render();}};$('#show-done').onclick=()=>{if(!saving){view='done';render();}};
$('#find-task').oninput=()=>{if(!saving)render();};$('#shared-refresh').onclick=()=>{if(!saving)load(true);};
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearCelebration();for(const id of drafts.keys())saveNote(id);}else if(!saving&&!drafts.size)load();});
setInterval(()=>{if(!document.hidden&&!saving&&!drafts.size&&!document.activeElement?.matches('textarea,select'))load();},60000);
load();
