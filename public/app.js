import {dailyVerse} from './daily-verse.js';
import {celebrateCompletion,clearCelebration} from './celebration.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const companies={akir:'Akir Enterprises',xpress:'Xpress One Labs – Alabama'},people=['Ms. Tay','TJ'];
let state={tasks:[],devices:[]},taskView='default',detailGeneration=0,detailed=null,company='all',boardCategory='task',status='open',special='',editing=null,registration=null,toastTimer,openedDeepLink=false,viewGeneration=0;
const initials=p=>p==='Ms. Tay'?'MT':p==='TJ'?'TJ':'?';
const cls=p=>p==='Ms. Tay'?'':p==='TJ'?'tj':'';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function installCategoryControls(){
 const tabs=document.createElement('nav');tabs.className='category-tabs';tabs.setAttribute('aria-label','Board category');tabs.setAttribute('role','tablist');
 tabs.innerHTML=`<button type="button" id="task-category-tab" class="category-tab" data-category="task" role="tab" aria-selected="true" aria-controls="task-list" tabindex="0"><span class="category-icon task-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><path d="M14 17h6"/></svg></span><span class="category-copy"><strong>Tasks</strong><small>Work to move forward</small></span><span id="task-category-count" class="category-count">0</span></button><button type="button" id="reminder-category-tab" class="category-tab" data-category="reminder" role="tab" aria-selected="false" aria-controls="task-list" tabindex="-1"><span class="category-icon reminder-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg></span><span class="category-copy"><strong>Reminders for Ms. Tay</strong><small>Follow-ups for you to remember</small></span><span id="reminder-category-count" class="category-count">0</span></button>`;
 $('#task-list').setAttribute('role','tabpanel');$('#task-list').setAttribute('aria-labelledby','task-category-tab');
 tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const buttons=$$('[data-category]'),index=buttons.indexOf(e.target.closest('[data-category]'));if(index<0)return;e.preventDefault();const next=e.key==='Home'?buttons[0]:e.key==='End'?buttons.at(-1):buttons[(index+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length];next.focus();next.click();});
 $('.board .section-heading').after(tabs);
 const choice=document.createElement('div');choice.className='category-choice';
 choice.innerHTML='<label for="task-category">Board category</label><select id="task-category" required><option value="task">Tasks</option><option value="reminder">Reminders for Ms. Tay</option></select><p class="category-choice-note">A category change does not message Ms. Tay or change who can access this item. Phone notifications still follow the assigned teammate.</p>';
 $('#task-form').querySelector('.dialog-intro').after(choice);
}
installCategoryControls();
async function api(path,method='GET',data){const r=await fetch('/api'+path,{method,headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined,credentials:'same-origin'});const b=await r.json();if(!r.ok){if(r.status===401&&path!='/login')showLogin();throw Error(b.error||'Unable to save. Try again.');}return b;}
function toast(text,completed=false){$('#toast').classList.toggle('completion-toast',completed);$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,5000);}
function showLogin(){clearCelebration();detailGeneration++;detailed=null;taskView='default';viewGeneration++;state={tasks:[],devices:[]};editing=null;openedDeepLink=false;company='all';boardCategory='task';status='open';special='';$('#share-url').value='';$('#share-result').hidden=true;$('#task-list').replaceChildren();$('#task-form').reset();$('#search').value='';$('#person-filter').value='all';document.body.dataset.company='all';$('#login-view').hidden=false;$('#app-view').hidden=true;$$('dialog[open]').forEach(d=>d.close());}
async function load(){const generation=viewGeneration,view=taskView;const next=await api('/state?view='+encodeURIComponent(view));if(generation!==viewGeneration||view!==taskView)return;state=next;$('#login-view').hidden=true;$('#app-view').hidden=false;$('#today-label').textContent=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',year:'numeric'}).format(new Date());render();if(!openedDeepLink){openedDeepLink=true;const task=state.tasks.find(t=>t.id===new URLSearchParams(location.search).get('task'));if(task)openDetails(task.id);else if(new URLSearchParams(location.search).get('task'))openDetails(new URLSearchParams(location.search).get('task'));if(new URLSearchParams(location.search).get('view')==='summary')openSummary();}}
function tayNotes(t){
 return t.tay_notes?`<div class="tay-note"><strong>Ms. Tay’s notes</strong><div>${escape(t.tay_notes)}</div></div>`:'';
}
function render(){
 document.body.dataset.company=company;
 const admin=state.user.role==='admin';$('#share-open').hidden=!admin;$('#rail-avatar').textContent=initials(state.user.name);$('#rail-name').textContent=state.user.name;$('.rail-team').title=state.user.name;$('.rail-item[data-company=all]').title=admin?'All tasks':'My tasks';$('#account-label').textContent=state.user.name+(admin?' · Admin':'');$('#nav-task-label').textContent=admin?'All tasks':'My tasks';$('#person-filter').hidden=!admin;$('#person-filter').value=admin?$('#person-filter').value:'all';$('#phone-person').value=state.user.name;
 $$('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===taskView);b.setAttribute('aria-pressed',String(b.dataset.view===taskView));if(b.dataset.view==='default')b.textContent=admin?'All tasks':'Assigned to me';if(b.dataset.view==='mine')b.hidden=!admin;});$('#digest-enabled').checked=state.preferences?.digest_enabled!==false;
 const available=state.tasks.filter(t=>company==='all'||t.company===company),base=available.filter(t=>(t.category||'task')===boardCategory),open=base.filter(t=>t.status==='open'),done=base.filter(t=>t.status==='done');
 $('#task-category-count').textContent=available.filter(t=>(t.category||'task')==='task').length;$('#reminder-category-count').textContent=available.filter(t=>t.category==='reminder').length;
 $$('[data-category]').forEach(b=>{const selected=b.dataset.category===boardCategory;b.classList.toggle('selected',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});
 $('#task-list').setAttribute('aria-labelledby',boardCategory==='task'?'task-category-tab':'reminder-category-tab');
 $('.board .section-heading h2').textContent=boardCategory==='task'?'Task board':'Reminders for Ms. Tay';
 $('#new-task').lastChild.textContent=boardCategory==='task'?' New task':' New reminder';
 const categoryNoun=boardCategory==='task'?'tasks':'reminders';
 $('.board-hint').textContent=boardCategory==='task'?'Change a task below. Click its name for details, notes, and files.':'Follow-ups for you to raise with Ms. Tay. Category changes do not send a message; access and phone notifications still follow the assignee.';
 $('.open-stat > span').childNodes[1].nodeValue=boardCategory==='task'?' Open tasks':' Open reminders';
 $('.done-stat > span').childNodes[1].nodeValue=boardCategory==='task'?' Completed':' Completed reminders';
 $('.chart-key').lastChild.nodeValue=boardCategory==='task'?' Open tasks due':' Open reminders due';
 $('#stat-open').textContent=open.length;$('#stat-today').textContent=open.filter(t=>t.due_date===state.today).length;$('#stat-overdue').textContent=open.filter(t=>t.due_date<state.today).length;$('#stat-done').textContent=done.length;$('#open-count').textContent=open.length;$('#done-count').textContent=done.length;$('#all-count').textContent=state.tasks.filter(t=>(t.category||'task')==='task'&&t.status==='open').length;
 $('#board-title').textContent='Good morning, '+state.user.name+'.';
 const verse=dailyVerse(state.today);
 $('#daily-verse-text').textContent='“'+verse.text+'”';
 $('#daily-verse-reference').textContent=verse.reference+' · KJV';
 const viewLabel=taskView==='created'?'Assigned by me':taskView==='mine'||!admin?'My tasks':'All tasks';
 $('#breadcrumb').textContent=company==='all'?(boardCategory==='task'?viewLabel:'Reminders for Ms. Tay'):`${companies[company]}${boardCategory==='reminder'?' / Reminders for Ms. Tay':''}`;
 const percent=base.length?Math.round(done.length/base.length*100):0;
 $('#completion-label').textContent=percent+'% of '+base.length+' '+(base.length===1?categoryNoun.slice(0,-1):categoryNoun);
 $('#completion-segments').innerHTML=Array.from({length:10},(_,i)=>'<i class="'+(i<Math.round(percent/10)?'filled':'')+'"></i>').join('');
 const days=Array.from({length:7},(_,i)=>{const date=new Date(Date.parse(state.today+'T12:00:00Z')+i*86400000);const iso=date.toISOString().slice(0,10);return {count:open.filter(t=>t.due_date===iso).length,label:i===0?'Today':new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'}).format(date),date:iso.slice(5).replace('-','/')};});
 const max=Math.max(1,...days.map(d=>d.count));
 $('#week-chart').innerHTML=days.map(d=>'<div class="day-column" aria-label="'+d.label+' '+d.date+': '+d.count+' open '+categoryNoun+' due"><span class="day-count">'+d.count+'</span><div class="day-track"><i style="height:'+Math.max(6,d.count/max*100)+'%" class="'+(d.count?'has-tasks':'')+'"></i></div><strong>'+d.label+'</strong><small>'+d.date+'</small></div>').join('');
 const progressFilter=$('#progress-filter').value,priorityFilter=$('#priority-filter').value;
 const person=$('#person-filter').value,q=$('#search').value.trim().toLowerCase();
 const tasks=base.filter(t=>t.status===status&&(progressFilter==='all'||status==='done'||t.progress===progressFilter)&&(priorityFilter==='all'||t.priority===priorityFilter)&&(person==='all'||t.assignee===person)&&(!q||(t.description+' '+companies[t.company]+' '+t.assignee).toLowerCase().includes(q))&&(!special||(special==='today'?t.due_date===state.today:t.due_date<state.today)));
 $('#task-list').innerHTML=tasks.map(t=>{
 const due=t.due_date===state.today?'Today':t.due_date===tomorrow()?'Tomorrow':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(t.due_date+'T12:00:00Z'));
 const overdue=t.status==='open'&&t.due_date<state.today;
 const select=(field,label,options,value)=>`<label class="row-field">${label}<select data-task-field="${field}" data-task-id="${t.id}" class="row-select ${field}-${value}" aria-label="${label}: ${escape(t.description)}">${options.map(([v,name])=>`<option value="${v}" ${v===value?'selected':''}>${name}</option>`).join('')}</select></label>`;
 return `<article class="task-row ${t.status==='done'?'done-row':overdue?'overdue-row':''}" data-row-id="${t.id}"><div class="task-main"><button type="button" class="task-title task-link" data-detail="${t.id}">${escape(t.description)}</button><div class="task-meta">${t.category==='reminder'?'<span class="category-badge">Follow-up</span>':''}<span class="badge ${t.company}">${escape(companies[t.company])}</span><span class="due ${overdue?'overdue':t.due_date===state.today?'today':''}">${overdue?'Overdue · ':'Due '}${due}</span></div>${tayNotes(t)}${t.progress==='blocked'?`<p class="blocked-preview">Blocked: ${escape(t.blocked_reason)}</p>`:''}${t.recurrence?`<span class="row-note">Repeats ${escape(t.recurrence)}</span>`:''}${t.checklist_total||t.comment_count||t.attachment_count?`<span class="row-note">${[t.checklist_total?`Checklist ${t.checklist_done}/${t.checklist_total}`:'',t.comment_count?`${t.comment_count} ${t.comment_count===1?'comment':'comments'}`:'',t.attachment_count?`${t.attachment_count} ${t.attachment_count===1?'file':'files'}`:''].filter(Boolean).join(' · ')}</span>`:''}</div>${select('progress','Status',[['not_started','Not started'],['in_progress','In progress'],['blocked','Blocked'],['completed','Completed']],t.progress||'not_started')}${select('priority','Priority',[['normal','Normal'],['high','High'],['urgent','Urgent']],t.priority||'normal')}${select('assignee','Assigned to',people.map(p=>[p,p]),t.assignee)}<button type="button" class="delete-task" data-delete="${t.id}" aria-label="Delete task: ${escape(t.description)}">Delete</button></article>`;
 }).join('');
 $('#empty').hidden=tasks.length>0;$('#empty h2').textContent=state.tasks.length===0?(boardCategory==='reminder'?'No reminders yet.':'A clear desk. A fresh start.'):status==='done'?'Good work starts here.':'All clear in this view.';$('#empty p').innerHTML=state.tasks.length===0?(boardCategory==='reminder'?'Add a follow-up you want to bring up with Ms. Tay.':'Add your first task, pick a teammate,<br>and we’ll help keep it on track.'):status==='done'?'Completed items will appear here.':`No ${categoryNoun} match these filters.<br>Choose another view or add one.`;
 $('#result-count').textContent=tasks.length+' '+(tasks.length===1?categoryNoun.slice(0,-1):categoryNoun)+(special==='today'?' · Due today':special==='overdue'?' · Overdue':'');
 $$('[data-status]').forEach(b=>b.classList.toggle('active',b.dataset.status===status));$$('button[data-company]').forEach(b=>{b.classList.toggle('selected',b.dataset.company===company);b.setAttribute('aria-pressed',String(b.dataset.company===company));});$$('[data-stat]').forEach(b=>{const active=b.dataset.stat===special||(b.dataset.stat==='done'&&status==='done')||(b.dataset.stat==='open'&&status==='open'&&!special);b.setAttribute('aria-pressed',String(active));});
 $('#team-devices').innerHTML=people.map(p=>{const count=state.devices.find(d=>d.person===p)?.count||0;return `<div class="device-row"><span class="assignee"><span class="avatar ${cls(p)}">${initials(p)}</span>${p}</span><span>${count?count+' enabled '+(count===1?'device':'devices'):'Not set up yet'}</span></div>`;}).join('');
}
function tomorrow(){return new Date(Date.parse(state.today+'T12:00:00Z')+86400000).toISOString().slice(0,10);}
function notice(){const p=$('#assignee').value,count=state.devices.find(d=>d.person===p)?.count||0;$('#assignee-notice').textContent=!p?'Choose a teammate to check their phone setup.':count?`${p} has ${count} enabled ${count===1?'device':'devices'}. We’ll queue a phone notification when you save.`:`${p} hasn’t enabled phone notifications yet. You can save the task now; ask them to open Phone setup.`;}
function openTask(t=null,series=null){editing=t;const category=t?.category||boardCategory;$('#task-form').reset();$('#task-category').value=category;$('#task-dialog-title').textContent=t?(category==='reminder'?'Edit reminder':'Edit task'):(category==='reminder'?'New reminder':'Add a task');$('#save-task').textContent=t?'Save changes':category==='reminder'?'Create reminder':'Create task';$('#company').value=t?.company||(company==='all'?'akir':company);$('#assignee').value=t?.assignee||'';$('#due-date').value=t?.due_date||state.today;$('#description').value=t?.description||'';$('#char-count').textContent=$('#description').value.length+' / 2,000';$('#priority').value=t?.priority||'normal';$('#progress').value=t?.progress||(t?.status==='done'?'completed':'not_started');$('#blocked-reason').value=t?.blocked_reason||'';$('#recurrence').value=series?(series.active?series.cadence:'none'):(t?.recurrence||'none');$('#recurrence').disabled=!!(series&&series.current_task_id!==t.id);$('#new-checklist-field').hidden=!!t;$('#new-checklist').value='';updateBlockedField();$('#task-error').textContent='';notice();$('#task-dialog').showModal();}
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;$('#login-error').textContent='';try{await api('/login','POST',{password:$('#password').value});$('#password').value='';await load();}catch(e){$('#login-error').textContent=e.message;}finally{b.disabled=false;}});
$('#logout').onclick=async()=>{try{const sub=registration?await registration.pushManager.getSubscription().catch(()=>null):null;await api('/logout','POST',{endpoint:sub?.endpoint});showLogin();if(sub)await sub.unsubscribe().catch(()=>{});localStorage.removeItem('team-phone-person');toast('Signed out. Notifications on this device are disconnected.');}catch(e){toast(e.message);}};
$$('button[data-category]').forEach(b=>b.onclick=()=>{boardCategory=b.dataset.category;special='';render();});
$$('button[data-company]').forEach(b=>b.onclick=async()=>{company=b.dataset.company;special='';if(b.classList.contains('rail-item')&&company==='all'){taskView='default';status='open';$('#search').value='';for(const id of ['progress-filter','priority-filter','person-filter'])$('#'+id).value='all';try{await load();}catch(e){toast(e.message);}}else render();});
$$('[data-status]').forEach(b=>b.onclick=()=>{status=b.dataset.status;special='';render();});
$$('[data-stat]').forEach(b=>b.onclick=()=>{status=b.dataset.stat==='done'?'done':'open';special=['today','overdue'].includes(b.dataset.stat)?b.dataset.stat:'';render();});
$('#progress-filter').onchange=render;$('#priority-filter').onchange=render;$('#person-filter').onchange=render;$('#search').oninput=render;$('#new-task').onclick=()=>openTask();$('#empty-add').onclick=()=>openTask();$('#refresh').onclick=()=>load().then(()=>toast('Workspace refreshed.')).catch(e=>toast(e.message));
$$('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close());$('#assignee').onchange=notice;$('#description').oninput=()=>$('#char-count').textContent=$('#description').value.length+' / 2,000';
$('#task-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;$('#task-error').textContent='';try{const data={category:$('#task-category').value,company:$('#company').value,assignee:$('#assignee').value,due_date:$('#due-date').value,description:$('#description').value,priority:$('#priority').value,progress:$('#progress').value,blocked_reason:$('#blocked-reason').value};if(!$('#recurrence').disabled)data.recurrence=$('#recurrence').value;if(!editing)data.checklist=$('#new-checklist').value.split('\n').map(x=>x.trim()).filter(Boolean);if(editing)data.version=editing.version;await api(editing?'/tasks/'+editing.id:'/tasks',editing?'PATCH':'POST',data);$('#task-dialog').close();await load();toast(state.user.role!=='admin'&&data.assignee!==state.user.name?`Assigned to ${data.assignee}. You can follow it in Assigned by me.`:editing?'Task updated.':data.category==='reminder'?'Reminder created.':'Task created. Your team’s on it.');}catch(e){$('#task-error').textContent=e.message;}finally{b.disabled=false;}});
let pendingDelete=null,pendingBlocked=null;
async function updateRow(t,changes,source){
 const generation=viewGeneration,rect=source?.getBoundingClientRect();
 const row=source?.closest('.task-row');row?.querySelectorAll('button,select').forEach(el=>el.disabled=true);
 try{
  await api('/tasks/'+t.id,'PATCH',{version:t.version,...changes});
  if(generation!==viewGeneration)return;
  const completed=changes.progress==='completed'&&t.status!=='done';
  toast(completed?'Task complete. Nice work!':changes.assignee?`Assigned to ${changes.assignee}.`:'Task updated.',completed);
  if(completed){try{celebrateCompletion(rect);}catch{clearCelebration();}}
  await load();
 }catch(e){if(generation===viewGeneration){toast(e.message);await load().catch(()=>{});}}
 finally{row?.querySelectorAll('button,select').forEach(el=>el.disabled=false);}
}
$('#task-list').onchange=e=>{
 const control=e.target.closest('[data-task-field]');if(!control)return;
 const t=state.tasks.find(t=>t.id===control.dataset.taskId),field=control.dataset.taskField;
 if(!t||control.value===t[field])return;
 if(field==='progress'&&control.value==='blocked'){
  pendingBlocked={task:t,source:control};control.value=t.progress;
  $('#inline-blocked-reason').value=t.blocked_reason||'';$('#blocked-dialog').showModal();return;
 }
 updateRow(t,{[field]:control.value},control);
};
$('#task-list').onclick=e=>{
 const detail=e.target.closest('[data-detail]');if(detail){openDetails(detail.dataset.detail);return;}
 const remove=e.target.closest('[data-delete]');if(!remove)return;
 pendingDelete=state.tasks.find(t=>t.id===remove.dataset.delete);
 $('#delete-task-name').textContent=pendingDelete.description;
 $('#delete-repeat-note').hidden=!pendingDelete.recurrence;
 $('#delete-error').textContent='';$('#delete-dialog').showModal();
};
$('#blocked-form').onsubmit=async e=>{
 e.preventDefault();const pending=pendingBlocked;if(!pending)return;
 const reason=$('#inline-blocked-reason').value.trim();if(!reason){$('#inline-blocked-reason').focus();return;}
 $('#blocked-dialog').close();await updateRow(pending.task,{progress:'blocked',blocked_reason:reason},pending.source);
};
$('#blocked-dialog').addEventListener('close',()=>pendingBlocked=null);
$('#delete-form').onsubmit=async e=>{
 e.preventDefault();if(!pendingDelete)return;
 const t=pendingDelete,generation=viewGeneration,button=$('#confirm-delete');button.disabled=true;$('#delete-error').textContent='';
 try{await api('/tasks/'+t.id,'DELETE',{version:t.version});if(generation!==viewGeneration)return;$('#delete-dialog').close();toast('Task deleted. Its reminders have stopped.');await load();}
 catch(error){if(generation===viewGeneration){$('#delete-error').textContent=error.message;await load().catch(()=>{});}}
 finally{button.disabled=false;}
};
$('#delete-dialog').addEventListener('close',()=>pendingDelete=null);
async function setupWorker(){if('serviceWorker' in navigator){registration=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;}}
const ios=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
async function deviceStatus(){
 $('#phone-error').textContent='';$('#test-push').disabled=true;$('#disable-push').hidden=true;
 if(ios()&&!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone){$('#device-status').textContent='On this iPhone or iPad, add the app to your Home Screen first, then open that icon to enable notifications.';$('#enable-push').disabled=true;return;}
 if(!('PushManager' in window)||!('Notification' in window)||!registration){$('#device-status').textContent='This browser cannot enable push notifications. Open the app in Safari on iPhone (from your Home Screen), or Chrome on Android.';$('#enable-push').disabled=true;return;}
 $('#enable-push').disabled=false;
 const sub=await registration.pushManager.getSubscription();
 if(sub){const saved=localStorage.getItem('team-phone-person');$('#phone-person').value=state.user.name;$('#device-status').textContent=saved===state.user.name?`This device is set up for ${saved}. Save phone setup if you have not done so since the account update.`:`Enable notifications to connect this device to ${state.user.name}.`;$('#test-push').disabled=saved!==state.user.name;$('#disable-push').hidden=false;$('#enable-push').textContent='Save phone setup';}
 else{$('#device-status').textContent=Notification.permission==='denied'?'Notifications are blocked. Allow them in your browser or phone settings, then return here.':`Signed in as ${state.user.name}. Tap Enable notifications.`;$('#enable-push').textContent='Enable notifications';}
}
async function openPhone(){$('#phone-dialog').showModal();try{if(!registration)await setupWorker();await deviceStatus();}catch{$('#device-status').textContent='Unable to prepare notifications. Refresh this page and try again.';}}
$('#phone-open').onclick=openPhone;$('#phone-note').onclick=openPhone;
$('#enable-push').onclick=async()=>{const person=state.user.name;if(!person){$('#phone-error').textContent='Choose whose phone this is first.';return;}const btn=$('#enable-push');btn.disabled=true;$('#phone-error').textContent='';try{
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notifications were not allowed. You can enable them in your phone settings.');
 let sub=await registration.pushManager.getSubscription();if(sub&&localStorage.getItem('team-phone-person')!==person){await sub.unsubscribe();sub=null;}if(!sub){const key=Uint8Array.from(atob(state.vapid.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});}
 await api('/subscriptions','POST',{person,subscription:sub.toJSON()});localStorage.setItem('team-phone-person',person);await load();await deviceStatus();toast('Phone connected. Tap Send a test to check it.');
 }catch(e){$('#phone-error').textContent=e.message;}finally{btn.disabled=false;}};
$('#test-push').onclick=async()=>{const btn=$('#test-push');btn.disabled=true;try{const sub=await registration.pushManager.getSubscription();await api('/push-test','POST',{endpoint:sub?.endpoint});toast('Test accepted by your push service. Look for a notification.');}catch(e){$('#phone-error').textContent=e.message;}finally{btn.disabled=false;}};
$('#disable-push').onclick=async()=>{try{const sub=await registration.pushManager.getSubscription();if(sub){await api('/subscriptions/remove','POST',{endpoint:sub.endpoint});await sub.unsubscribe();}localStorage.removeItem('team-phone-person');await load();await deviceStatus();toast('This phone has been disconnected.');}catch(e){$('#phone-error').textContent=e.message;}};
$('#phone-logout').onclick=()=>$('#logout').click();
load().catch(()=>showLogin());setupWorker().catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearCelebration();if(document.visibilityState==='visible'&&!$('#app-view').hidden)load().catch(()=>{});});
setInterval(()=>{if(!$('#app-view').hidden&&!document.hidden&&!$$('dialog[open]').length)load().catch(()=>{});},60000);

function progressName(value){return ({not_started:'Not started',in_progress:'In progress',blocked:'Blocked',completed:'Completed'})[value]||'Not started';}
function updateBlockedField(){const blocked=$('#progress').value==='blocked';$('#blocked-field').hidden=!blocked;$('#blocked-reason').required=blocked;}
$('#progress').onchange=updateBlockedField;
$$('[data-view]').forEach(b=>b.onclick=async()=>{taskView=b.dataset.view;company='all';status='open';special='';$('#progress-filter').value='all';$('#priority-filter').value='all';$('#person-filter').value='all';$('#search').value='';$('#more-filters').open=false;try{await load();}catch(e){toast(e.message);}});
function stamp(time){return new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(time))+' CT';}
async function openDetails(id,edit=false){
 const generation=++detailGeneration,account=viewGeneration;$('#detail-error').textContent='';
 if(!edit){detailed=null;$('#detail-content').innerHTML='<p>Loading task…</p>';if(!$('#detail-dialog').open)$('#detail-dialog').showModal();}
 try{const data=await api('/tasks/'+encodeURIComponent(id));if(generation!==detailGeneration||account!==viewGeneration)return;detailed=data;
 if(edit){openTask({...data.task,recurrence:data.series?.active?data.series.cadence:'none'},data.series);return;}renderDetails();}
 catch(e){if(generation!==detailGeneration||account!==viewGeneration)return;if(edit)toast(e.message);else{$('#detail-content').replaceChildren();$('#detail-error').textContent=e.message;}}
}
function renderDetails(){
 const d=detailed,t=d.task,oldDraft=$('#comment-body')?.value||'';
 $('#detail-title').textContent=t.category==='reminder'?'Reminder details':'Task details';
 $('#detail-content').innerHTML=`<div class="detail-meta">${t.category==='reminder'?'<span class="category-badge">Reminder for Ms. Tay</span>':''}<span class="badge ${t.company}">${escape(companies[t.company])}</span><span class="priority-badge priority-${t.priority}">${escape(t.priority)} priority</span></div><p class="detail-description">${escape(t.description)}</p>${tayNotes(t)}<dl class="detail-facts"><div><dt>Assigned to</dt><dd>${escape(t.assignee)}</dd></div><div><dt>Created by</dt><dd>${escape(t.created_by||'Not recorded before this update')}</dd></div><div><dt>Due date</dt><dd>${escape(t.due_date)}</dd></div><div><dt>Repeat</dt><dd>${d.series?.active?escape(d.series.cadence)+' · Next '+escape(d.series.next_due_date):'Does not repeat'}</dd></div></dl><div class="detail-actions"><button type="button" class="secondary" data-detail-edit>${t.category==='reminder'?'Edit reminder':'Edit task'}</button><button type="button" class="text-button" data-detail-refresh>Refresh details</button></div>
 <section class="detail-section"><h3>Progress</h3><form id="detail-progress-form"><div class="progress-controls"><label class="sr-only" for="detail-progress">Task progress</label><select id="detail-progress">${['not_started','in_progress','blocked','completed'].map(v=>`<option value="${v}" ${v===t.progress?'selected':''}>${progressName(v)}</option>`).join('')}</select><button class="secondary" type="submit">Save progress</button></div><div id="detail-blocked-field" ${t.progress==='blocked'?'':'hidden'}><label for="detail-blocked">What is blocking this task?</label><textarea id="detail-blocked" rows="2" maxlength="1000" ${t.progress==='blocked'?'required':''}>${escape(t.blocked_reason)}</textarea></div></form></section>
 <section class="detail-section"><div class="detail-section-heading"><h3>Checklist</h3><span>${d.checklist.filter(i=>i.done).length} of ${d.checklist.length} complete</span></div><ul class="checklist-list">${d.checklist.map(i=>`<li><label><input type="checkbox" data-check="${i.id}" ${i.done?'checked':''}><span class="${i.done?'checked-text':''}">${escape(i.title)}</span></label><button type="button" class="text-button" data-check-remove="${i.id}" aria-label="Remove checklist item: ${escape(i.title)}">Remove</button></li>`).join('')}</ul><form id="checklist-add" class="inline-form"><label class="sr-only" for="checklist-title">New checklist item</label><input id="checklist-title" placeholder="Add a step…" maxlength="200" required><button type="submit" class="secondary">Add</button></form><p class="section-hint">Checklist steps carry forward unchecked to the next recurring task.</p></section>
 <section class="detail-section"><h3>Comments <span class="section-count">${d.comments.length}</span></h3><p class="section-hint">Visible to the assignee, task creator, and TJ.</p><div class="comment-list">${d.comments.length?d.comments.map(c=>`<article class="comment"><div><strong>${escape(c.author)}</strong><time>${stamp(c.created_at)}</time></div><p>${escape(c.body)}</p></article>`).join(''):'<p class="section-hint">Start the conversation about this task.</p>'}</div><form id="comment-form"><label class="sr-only" for="comment-body">Add a comment</label><textarea id="comment-body" rows="3" maxlength="2000" placeholder="Ask a question or share an update…" required>${escape(oldDraft)}</textarea><button type="submit" class="secondary">Post comment</button></form></section>
 <section class="detail-section"><h3>Files <span class="section-count">${d.attachments.length}</span></h3><ul class="file-list">${d.attachments.map(a=>`<li><div><a href="/api/tasks/${t.id}/attachments/${a.id}" download>${escape(a.name)}</a><small>${(a.size/1024).toFixed(0)} KB · ${escape(a.author)} · ${stamp(a.created_at)}</small></div>${state.user.name==='TJ'||a.author===state.user.name||t.created_by===state.user.name?`<button type="button" class="text-button" data-file-remove="${a.id}">Remove</button>`:''}</li>`).join('')}</ul><form id="attachment-form"><label for="task-file">Attach a file</label><input id="task-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.heic,.txt,.csv,.docx,.xlsx" required><p class="section-hint">Photos, PDFs, Word, Excel, CSV, or text · 5 MB per file · 20 files per task · 250 MB workspace storage.</p><button type="submit" class="secondary">Upload file</button></form></section>
 <details class="detail-section history-section"><summary>Activity history</summary><ol class="history-list">${d.history.map(a=>`<li><strong>${escape(a.actor)}</strong><time>${stamp(a.created_at)}</time><p>${escape(a.detail)}</p></li>`).join('')||'<li>Activity tracking starts with this update.</li>'}</ol>${d.history.length>=200?'<p class="section-hint">Showing the latest 200 entries.</p>':''}</details>`;
 $('#detail-progress').onchange=()=>{const blocked=$('#detail-progress').value==='blocked';$('#detail-blocked-field').hidden=!blocked;$('#detail-blocked').required=blocked;};
}
async function detailAction(button,action,success){
 const generation=detailGeneration,account=viewGeneration,id=detailed?.task.id;if(!id)return;button.disabled=true;$('#detail-error').textContent='';
 try{await action();if(generation!==detailGeneration||account!==viewGeneration)return;const draft=$('#comment-body')?.value||'';detailed=await api('/tasks/'+id);if(generation!==detailGeneration||account!==viewGeneration)return;renderDetails();if($('#comment-body'))$('#comment-body').value=draft;await load();if(success)toast(success);}
 catch(e){if(generation===detailGeneration&&account===viewGeneration)$('#detail-error').textContent=e.message;}
 finally{button.disabled=false;}
}
$('#detail-content').addEventListener('submit',e=>{
 e.preventDefault();const form=e.target,button=e.submitter,t=detailed.task;
 if(form.id==='comment-form'){const text=$('#comment-body').value;detailAction(button,async()=>{await api('/tasks/'+t.id+'/comments','POST',{body:text});$('#comment-body').value='';},'Comment posted.');}
 if(form.id==='checklist-add')detailAction(button,()=>api('/tasks/'+t.id+'/checklist','POST',{title:$('#checklist-title').value}),'Checklist item added.');
 if(form.id==='detail-progress-form'){
 const progress=$('#detail-progress').value,reason=$('#detail-blocked').value;
 detailAction(button,async()=>{await api('/tasks/'+t.id,'PATCH',{version:t.version,progress,blocked_reason:reason});if(progress==='completed'&&t.status!=='done'){toast('Task complete. Nice work!',true);celebrateCompletion(button.getBoundingClientRect());}},'Progress saved.');
 }
 if(form.id==='attachment-form'){
 const file=$('#task-file').files[0];if(!file)return;
 detailAction(button,async()=>{if(file.size>5*1024*1024)throw Error('Each file must be 5 MB or smaller.');const r=await fetch('/api/tasks/'+t.id+'/attachments',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name)},body:file});const data=await r.json();if(!r.ok)throw Error(data.error||'Unable to upload this file.');},'File attached.');
 }
});
$('#detail-content').addEventListener('change',e=>{const check=e.target.closest('[data-check]');if(!check)return;const item=detailed.checklist.find(i=>i.id===check.dataset.check);detailAction(check,()=>api('/tasks/'+detailed.task.id+'/checklist/'+item.id,'PATCH',{version:item.version,done:check.checked}));});
$('#detail-content').addEventListener('click',e=>{
 const edit=e.target.closest('[data-detail-edit]'),refresh=e.target.closest('[data-detail-refresh]'),remove=e.target.closest('[data-check-remove]'),file=e.target.closest('[data-file-remove]');
 if(edit){const d=detailed;$('#detail-dialog').close();openTask(d.task,d.series);}
 if(refresh)openDetails(detailed.task.id);
 if(remove){const item=detailed.checklist.find(i=>i.id===remove.dataset.checkRemove);detailAction(remove,()=>api('/tasks/'+detailed.task.id+'/checklist/'+item.id,'DELETE',{version:item.version}),'Checklist item removed.');}
 if(file&&confirm('Remove this file permanently?'))detailAction(file,()=>api('/tasks/'+detailed.task.id+'/attachments/'+file.dataset.fileRemove,'DELETE',{}),'File removed.');
});
$('#detail-dialog').addEventListener('close',()=>{detailGeneration++;detailed=null;});
async function openSummary(){
 const account=viewGeneration;$('#summary-content').innerHTML='<p>Loading your summary…</p>';if(!$('#summary-dialog').open)$('#summary-dialog').showModal();
 try{const data=await api('/summary');if(account!==viewGeneration)return;const group=(title,tasks)=>`<section class="summary-group"><h3>${title} <span>${tasks.length}</span></h3>${tasks.length?tasks.map(t=>`<button type="button" class="summary-task" data-summary-task="${t.id}"><strong>${escape(t.description)}</strong><small>${escape(companies[t.company])} · ${escape(t.assignee)} · ${escape(t.due_date)}</small></button>`).join(''):'<p class="section-hint">Nothing here. You’re on track.</p>'}</section>`;$('#summary-content').innerHTML=`<p class="section-hint">${escape(data.today)} · ${escape(data.scope)} · Morning notification at 9 AM Central</p>`+group('Due today',data.due_today)+group('Overdue',data.overdue);}
 catch(e){if(account===viewGeneration)$('#summary-content').textContent=e.message;}
}
$('#summary-open').onclick=openSummary;
$('#summary-content').onclick=e=>{const b=e.target.closest('[data-summary-task]');if(b){$('#summary-dialog').close();openDetails(b.dataset.summaryTask);}};
$('#digest-enabled').onchange=async e=>{const box=e.target,value=box.checked;box.disabled=true;try{await api('/preferences','PATCH',{digest_enabled:value});state.preferences={digest_enabled:value};$('#digest-status').textContent=value?'Daily summary enabled.':'Daily summary paused.';}catch(error){box.checked=!value;$('#digest-status').textContent=error.message;}finally{box.disabled=false;}};

let shareActive=false;
async function loadShare(){const generation=viewGeneration,data=await api('/share-links');if(generation!==viewGeneration)return;shareActive=data.active;$('#share-status').textContent=data.active?'A shared link is active. Creating a replacement disables the previous link.':'No shared link is active.';$('#share-create').textContent=data.active?'Replace link':'Create link';$('#share-revoke').hidden=!data.active;}
$('#share-open').onclick=async()=>{$('#share-dialog').showModal();$('#share-error').textContent='';$('#share-create').disabled=true;$('#share-revoke').disabled=true;try{await loadShare();}catch(e){$('#share-error').textContent=e.message;}finally{$('#share-create').disabled=false;$('#share-revoke').disabled=false;}};
$('#share-create').onclick=async()=>{
 if(shareActive&&!confirm('Replace the current link? The old link will stop working.'))return;
 const generation=viewGeneration;$('#share-create').disabled=true;$('#share-revoke').disabled=true;$('#share-error').textContent='';
 try{const data=await api('/share-links','POST',{});if(generation!==viewGeneration)return;$('#share-url').value=data.url;$('#share-result').hidden=false;await loadShare();}catch(e){$('#share-error').textContent=e.message;}finally{$('#share-create').disabled=false;$('#share-revoke').disabled=false;}
};
$('#share-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#share-url').value);toast('Link copied. Send it directly to Ms. Tay.');}catch{$('#share-url').focus();$('#share-url').select();toast('Select and copy the link above.');}};
$('#share-revoke').onclick=async()=>{
 if(!confirm('Revoke Ms. Tay’s shared link? It will stop working immediately.'))return;
 $('#share-create').disabled=true;$('#share-revoke').disabled=true;
 try{await api('/share-links','DELETE',{});$('#share-url').value='';$('#share-result').hidden=true;await loadShare();toast('Shared link revoked.');}catch(e){$('#share-error').textContent=e.message;}finally{$('#share-create').disabled=false;$('#share-revoke').disabled=false;}
};
