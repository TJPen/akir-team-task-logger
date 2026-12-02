import {celebrateCompletion,clearCelebration} from './celebration.js';
const $=s=>document.querySelector(s),companies={akir:'Akir Enterprises',xpress:'Xpress One Labs – Alabama'};
const token=location.hash.slice(1),escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data=null,view='open',saving=false,noticeTimer;
async function api(path='',method='GET',body){
 const res=await fetch('/api/shared-tasks'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},credentials:'omit',cache:'no-store',body:body?JSON.stringify(body):undefined});
 const value=await res.json();if(!res.ok){const error=Error(value.error||'Unable to save. Please try again.');error.status=res.status;throw error;}return value;
}
function notice(message){$('#notice').textContent=message;$('#notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').hidden=true,5000);}
function unavailable(message){data=null;clearCelebration();$('#shared-list').replaceChildren();$('#shared-board').hidden=true;$('#loading').hidden=true;$('#shared-error').textContent=message;$('#shared-error').hidden=false;}
async function load(){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token)){unavailable('This link is incomplete. Ask TJ to send you the full shared link.');return;}
 try{data=await api();$('#loading').hidden=true;$('#shared-error').hidden=true;$('#shared-board').hidden=false;render();}
 catch(e){if(e.status===401||!data)unavailable(e.message);else notice('Could not refresh. Check your connection and try again.');}
}
function render(){
 if(!data)return;
 const completed=data.tasks.filter(t=>t.status==='done').length,total=data.tasks.length;
 $('#progress-text').textContent=completed+' of '+total+' completed';$('#remaining').textContent=(total-completed)+' to go';$('#completion-progress').value=total?completed/total*100:0;
 $('#open-count').textContent=total-completed;$('#done-count').textContent=completed;
 $('#show-open').setAttribute('aria-pressed',String(view==='open'));$('#show-done').setAttribute('aria-pressed',String(view==='done'));
 const q=$('#find-task').value.trim().toLowerCase();const tasks=data.tasks.filter(t=>t.status===view&&(!q||(t.description+' '+companies[t.company]).toLowerCase().includes(q)));
 $('#shared-list').innerHTML=tasks.map(t=>{
 const overdue=t.status==='open'&&t.due_date<data.today;
 const due=t.due_date===data.today?'Today':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(t.due_date+'T12:00:00Z'));
 const select=(field,label,options)=>`<label class="field">${label}<select data-field="${field}" data-id="${t.id}" class="${field}-${t[field]}" aria-label="${label}: ${escape(t.description)}">${options.map(([value,name])=>`<option value="${value}" ${t[field]===value?'selected':''}>${name}</option>`).join('')}</select></label>`;
 return `<article class="task ${overdue?'overdue':''} ${t.status==='done'?'done':''}"><div class="task-copy"><h2>${escape(t.description)}</h2><div class="meta"><span class="company ${t.company}">${companies[t.company]}</span><span class="due">${overdue?'Overdue · ':'Due '}${due}</span></div></div>${select('progress','Status',[['not_started','Not started'],['in_progress','In progress'],['blocked','Blocked'],['completed','Completed']])}${select('priority','Priority',[['normal','Normal'],['high','High'],['urgent','Urgent']])}</article>`;
 }).join('');
 $('#result-count').textContent=tasks.length+' '+(tasks.length===1?'task':'tasks');$('#empty').hidden=tasks.length>0;
 $('#empty').textContent=q?'No matching tasks.':view==='done'?'Completed tasks will appear here.':'Your list is clear. Nice work!';
}
$('#shared-list').onchange=async e=>{
 const el=e.target.closest('select[data-field]');if(!el||saving||!data)return;
 const task=data.tasks.find(t=>t.id===el.dataset.id),field=el.dataset.field,value=el.value,rect=el.getBoundingClientRect();if(!task||task[field]===value)return;
 saving=true;document.querySelectorAll('#shared-list select').forEach(s=>s.disabled=true);
 try{await api('/'+task.id,'PATCH',{version:task.version,[field]:value});
 if(field==='progress'&&value==='completed'){notice('Task complete. Nice work!');try{celebrateCompletion(rect);}catch{clearCelebration();}}
 else notice(field==='priority'?'Priority saved.':'Status saved.');
 await load();
 }catch(error){if(error.status===401)unavailable(error.message);else{notice(error.message);await load();}}
 finally{saving=false;document.querySelectorAll('#shared-list select').forEach(s=>s.disabled=false);}
};
$('#show-open').onclick=()=>{if(!saving){view='open';render();}};$('#show-done').onclick=()=>{if(!saving){view='done';render();}};
$('#find-task').oninput=()=>{if(!saving)render();};$('#shared-refresh').onclick=()=>{if(!saving)load();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearCelebration();else if(!saving)load();});
setInterval(()=>{if(!document.hidden&&!saving&&document.activeElement?.tagName!=='SELECT')load();},60000);
load();
