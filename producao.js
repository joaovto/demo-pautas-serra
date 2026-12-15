const tracked=t=>t.list>=4&&t.list<=17||t.list>=18&&t.started;
function material(t){
 const title=t.name.trim(),separator=title.indexOf(':');
 // Older cards used the first word without a separator.
 const prefix=separator>=0?title.slice(0,separator):title.match(/^[\p{L}\p{N}]+/u)?.[0];
 return prefix?.trim().replace(/\s+/g,' ').normalize('NFC').toLocaleUpperCase('pt-BR')||'Sem tipo';
}
const phase=t=>{
 if(!tracked(t))return 'Referência';
 if(t.completed||t.list===16)return 'Concluída';
 if(t.list<=5)return 'A fazer';
 if([13,17].includes(t.list))return 'Retorno externo';
 if([14,15].includes(t.list))return 'A despachar / programada';
 return 'Em curso';
};
const overdue=t=>['A fazer','Em curso'].includes(phase(t))&&t.due&&new Date(t.due)<new Date();
const nowLocal=()=>today()+'T'+new Date().toTimeString().slice(0,5);
const authors=t=>t.credits??(state.lists[t.list]?.owner?[state.lists[t.list].owner]:[]);
function move(t,next){
 const old=t.list;
 const people=new Set(authors(t));
 const owner=state.lists[next].owner;
 if(owner){if(!t.manualMembers)people.add(owner);t.person=owner}
 t.credits=[...people];
 if(next!==old){
  const returned=old!=null&&((next===12)||(old>=13&&old<=17&&next>=4&&next<=11));
  (t.history??=[]).push({at:nowLocal(),from:old,to:next,revision:returned,actor:currentActor()});
  if(returned)t.revisions=(t.revisions||0)+1;
  if(next===14&&!t.approved)t.approved=today();
  t.completed=next===16;
 }
 if(next>=4&&next<=17||old>=4&&old<=17){
  if(!t.started&&!t.received&&(old==null||old<4||old>=18))t.received=today();
  t.started=true;
 }
 t.list=next;
}
function linkify(value){
  return String(value??'').split(/((?:https?:\/\/|www\.)[^\s<>"']+)/gi).map(s=>{
  if(!/^(?:https?:\/\/|www\.)/i.test(s))return esc(s);
  let url=s.replace(/[.,;:!?]+$/,'');
  while(url.endsWith(')')&&(url.match(/\)/g)||[]).length>(url.match(/\(/g)||[]).length)url=url.slice(0,-1);
  return '<a target="_blank" rel="noopener noreferrer" href="'+esc(/^www\./i.test(url)?'https://'+url:url)+'">'+esc(url)+'</a>'+esc(s.slice(url.length));
 }).join('');
}
let filesDB;
function database(){
 if(!filesDB)filesDB=new Promise((resolve,reject)=>{
  const request=indexedDB.open('serra-pauta-anexos',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('files');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>{filesDB=null;reject(new Error('O navegador bloqueou o armazenamento de anexos.'))};
 });
 return filesDB;
}
async function storeFiles(files){
 if(!files.length)return [];
 if(files.some(f=>f.size>25*1024*1024))throw new Error('Cada arquivo pode ter até 25 MB.');
 if(shared)return uploadShared(files);
 const db=await database();
 const entries=files.map(f=>({id:uid(),name:f.name,size:f.size,type:f.type}));
 await new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readwrite');
  files.forEach((file,i)=>tx.objectStore('files').add(file,entries[i].id));
  tx.oncomplete=resolve;
  tx.onabort=()=>reject(new Error('Não foi possível guardar os anexos. Verifique o espaço disponível no navegador.'));
 });
 return entries;
}
function externalAttachment(file){
 try{const u=new URL(file.externalUrl);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}
}
async function download(file){
 const external=externalAttachment(file);
 if(external){window.open(external,'_blank','noopener,noreferrer');return}
 try{
  const blob=await readFile(file.id);
  if(!blob)throw Error();
  const a=document.createElement('a');a.download=file.name;a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }catch{alert('Não foi possível abrir o anexo neste navegador.')}
}
const secretarias='SEAP SEMAS SECOM CGM CG SEDES SEDEC SEDUR SEDIR SEDU SEFA SEGEPLAN SEHAB SEICIT IPS SEMMA SEOB SEPPOM PROGER SESA SESE SETER SETUR CERIMONIAL'.split(' ').concat('GABINETE DO PREFEITO').sort((a,b)=>a.localeCompare(b,'pt-BR'));
const labelColors={Azul:'#9cc5ff',Verde:'#91dbb0',Amarelo:'#f5da80',Laranja:'#ffb784',Vermelho:'#ffa6a8',Rosa:'#f2aaca',Roxo:'#c8adf4',Cinza:'#c7d0dc'};
function labelChips(labels=[]){
 if(!labels.length)return '';
 return '<span class="label-chips">'+labels.map(l=>'<span class="piece-label" style="background:'+ (Object.hasOwn(labelColors,l.color)?labelColors[l.color]:labelColors.Cinza)+'">'+esc(l.name)+'<button type="button" class="remove-label" data-label="'+esc(l.id)+'" aria-label="Remover etiqueta '+esc(l.name)+'" title="Remover etiqueta">×</button></span>').join('')+'</span>';
}
const labelKey=l=>JSON.stringify([l.name.trim().normalize('NFC').toLocaleLowerCase('pt-BR'),l.color]);
function initLabelCatalog(){
 const catalog=new Map();
 for(const l of [...(state.labelCatalog||[]),...state.tasks.flatMap(t=>t.labels||[])]){
  const key=labelKey(l);if(!catalog.has(key))catalog.set(key,l);
 }
 state.labelCatalog=[...catalog.values()];
 for(const t of state.tasks)if(t.labels)t.labels=[...new Set(t.labels.map(l=>catalog.get(labelKey(l))))];
}
function labelEditor(original,onSave){
 const dialog=document.createElement('dialog');
 dialog.innerHTML='<form><h2>'+(original?'Editar etiqueta do quadro':'Nova etiqueta do quadro')+'</h2><label>Nome da etiqueta<input name="labelName" required maxlength="60" autofocus value="'+esc(original?.name||'')+'"></label><fieldset class="label-palette"><legend>Cor</legend>'+
 Object.entries(labelColors).map(([name,color])=>'<label><input type="radio" name="color" value="'+name+'" '+(name===(original?.color||'Azul')?'checked':'')+'><span style="--swatch:'+color+'">'+name+'</span></label>').join('')+
 '</fieldset><div class="row"><button type="button">Cancelar</button><button class="primary">Salvar etiqueta</button></div></form>';
 document.body.append(dialog);
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const fields=e.currentTarget.elements,name=fields.labelName.value.trim();
  if(!name){fields.labelName.value='';fields.labelName.reportValidity();return}
  const updated={id:original?.id||uid(),name,color:fields.color.value};
  const match=state.labelCatalog.find(l=>labelKey(l)===labelKey(updated));
  if(original&&match&&match.id!==original.id){alert('Já existe outra etiqueta com esse nome e essa cor.');return}
  const label=original||match||updated;
  if(original)Object.assign(original,updated);
  else if(!match)state.labelCatalog.push(updated);
  if(!await save())return;
  onSave(label);
  dialog.close();
 };
 dialog.showModal();
}
function openMedia(blob,name,video){
 const dialog=document.createElement('dialog'),url=URL.createObjectURL(blob);
 dialog.className='media-viewer';dialog.setAttribute('aria-label',name);
 dialog.innerHTML='<div class="dialog-heading"><h2>'+esc(name)+'</h2><button type="button" aria-label="Fechar visualização">×</button></div>';
 const media=document.createElement(video?'video':'img');
 if(video){media.controls=true;media.playsInline=true}else media.alt=name;
 media.src=url;dialog.append(media);document.body.append(dialog);
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>{if(video)media.pause();media.removeAttribute('src');if(video)media.load();URL.revokeObjectURL(url);dialog.remove()};
 dialog.showModal();if(video)media.play().catch(()=>{});
}
function edit(id=null,destination=null){
 const existing=state.tasks.find(t=>t.id===id);
 const t=existing||{id:uid(),name:'',person:'',list:null};
 const selected=destination??t.list??5;
 const labels=[...(t.labels||[])];
 const input=(name,label,attrs='',wide=false)=>field(name,label,'<input @ '+attrs+' value="'+esc(t[name]||'')+'">',wide);
 const choices=state.lists.map((l,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(l.name)+'</option>').join('');
 const people=[...new Set([...state.people,...authors(t)])];
 const checks=people.map((n,i)=>'<label><input type="checkbox" value="'+i+'" class="credit" '+(authors(t).includes(n)?'checked':'')+'>'+esc(n)+'</label>').join('');
 const attachments=(t.files||[]).map(f=>({...f}));
 const removed=new Set();
 let cover=t.coverId||'',hideCover=!!t.hideCover;
 const comments=(t.comments||[]).map((c,i)=>linkedField('comment'+i,'Comentário · '+fmt(c.at)+(c.actor?' · '+c.actor:''),c.text,c.styles)).join('');
 const discussion='<section class="wide" aria-labelledby="discussionTitle"><h3 id="discussionTitle">Briefing / Comentários</h3>'+
  (t.brief?linkedField('brief','Texto inicial',t.brief,t.briefStyles):'')+
  comments+linkedField('comment','Adicionar texto','')+'</section>';
 openForm(existing?'Editar cartão':'Novo cartão',
  input('name','Título · tipo da peça antes dos dois-pontos','required maxlength="160" placeholder="STORY: Campanha de vacinação"',true)+
  field('list','Lista','<select @>'+choices+'</select>',true)+discussion+
  field('org','Secretaria solicitante','<select @><option value="">Selecione a secretaria</option>'+options([...new Set([...secretarias,...(t.org?[t.org]:[])])].sort((a,b)=>a.localeCompare(b,'pt-BR')),t.org)+'</select>')+input('person','Responsável atual','list="persons" maxlength="80"')+
  '<datalist id="persons">'+options(people,'')+'</datalist>'+input('due','Prazo da equipe','type="datetime-local"')+
  input('approved','Aprovação da assessoria','type="date" max="'+today()+'"')+
  '<details class="wide member-picker"><summary>Membros · crédito da produção</summary>'+checks+'</details>'+
  '<section class="wide"><h3>Etiquetas</h3><div id="cardLabels"></div><details id="labelOptions"><summary>Adicionar etiqueta</summary><div class="label-choices"></div><button type="button" id="createLabel">Nova etiqueta</button></details></section>'+
  '<section class="wide"><div class="linked-heading"><h3>Anexos</h3><button type="button" id="removeCover">Remover capa</button></div><div id="attachmentList"></div><label>Adicionar arquivos · até 25 MB cada<input type="file" name="files" multiple></label><div id="pendingMedia"></div></section>'+

  (t.checklists||[]).map(l=>'<section class="wide"><h3>'+linkify(l.name)+'</h3><ul>'+l.items.map(i=>'<li>'+(i.done?'☑ ':'☐ ')+linkify(i.name)+'</li>').join('')+'</ul></section>').join('')+activitySection(t,!!existing),
  async v=>{
   if(!v.name.trim())return false;
   const fields=el('form').elements;
   const list=Number(v.list);
   const kept=attachments.filter(f=>!removed.has(f.id));
   if(kept.some(f=>!f.name.trim())){alert('Informe um nome para cada anexo.');return false}
   const files=await storeFiles([...fields.files.files]);
   const pendingIndex=[...fields.files.files].indexOf(cover);
   const coverId=pendingIndex>=0?files[pendingIndex].id:kept.some(f=>f.id===cover)?cover:'';
   const task=structuredClone(t);
   move(task,list);
   if(el('form').dataset.membersEdited==='yes')task.manualMembers=true;
   Object.assign(task,{labels,coverId:hideCover?'':coverId,hideCover,name:v.name.trim(),org:v.org.trim(),due:v.due,person:v.person.trim(),
    approved:v.approved,credits:[...document.querySelectorAll('.credit:checked')].map(c=>people[+c.value]),files:[...kept.map(f=>({...f,name:f.name.trim()})),...files]});
   if(t.brief){task.brief=v.brief;task.briefStyles=richStyles('brief')}
   if(task.comments)task.comments=task.comments.map((c,i)=>({...c,text:v['comment'+i],...(c.styles||richStyles('comment'+i).length?{styles:richStyles('comment'+i)}:{})}));
   if(v.comment.trim())(task.comments??=[]).push({at:nowLocal(),actor:currentActor(),text:v.comment,styles:richStyles('comment')});
   if(task.person&&!state.people.includes(task.person))state.people.push(task.person);
   if(existing)Object.assign(existing,task);else state.tasks.push(task);
  },async()=>{
   if(shared||!removed.size)return;
   const db=await database();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('files','readwrite');
    removed.forEach(id=>tx.objectStore('files').delete(id));
    tx.oncomplete=resolve;tx.onabort=()=>reject(new Error('O cartão foi salvo, mas o navegador não conseguiu liberar o espaço dos anexos excluídos.'));
   });
  });
 const fields=el('form').elements;
 function refreshLabels(){
  el('cardLabels').innerHTML=labelChips(labels);
  const selected=new Set(labels.map(labelKey));
  el('labelOptions').querySelector('.label-choices').innerHTML=state.labelCatalog.map((l,i)=>{
   const used=selected.has(labelKey(l));
   return '<div><button type="button" data-choice="'+i+'" '+(used?'disabled':'')+'><span class="piece-label" style="background:'+(Object.hasOwn(labelColors,l.color)?labelColors[l.color]:labelColors.Cinza)+'">'+esc(l.name)+'</span> '+esc(l.color)+(used?' · Aplicada':'')+'</button> <button type="button" data-edit="'+i+'" aria-label="Editar etiqueta '+esc(l.name)+'">Editar</button></div>';
  }).join('')||'<p class="hint">Nenhuma etiqueta criada neste quadro.</p>';
 }
 function addLabel(l){
  if(!labels.some(item=>item.id===l.id))labels.push(l);
  refreshLabels();
 }
 el('labelOptions').onclick=e=>{
  const button=e.target.closest('[data-choice]');
  if(button&&!button.disabled)addLabel(state.labelCatalog[Number(button.dataset.choice)]);
  const editButton=e.target.closest('[data-edit]');
  if(editButton)asActor(()=>labelEditor(state.labelCatalog[Number(editButton.dataset.edit)],refreshLabels));
 };
 wireLinkedFields();
 el('createLabel').onclick=()=>asActor(()=>labelEditor(null,addLabel));
 refreshLabels();
 el('cardLabels').onclick=e=>{
  const button=e.target.closest('.remove-label');if(!button)return;
  const index=labels.findIndex(l=>l.id===button.dataset.label);
  if(index>=0)labels.splice(index,1);
  refreshLabels();
  (el('cardLabels').querySelector('button')||el('createLabel')).focus();
 };
 el('form').dataset.membersEdited='';
 document.querySelectorAll('.credit').forEach(c=>c.onchange=()=>{el('form').dataset.membersEdited='yes'});
 const sync=()=>{
  const list=Number(fields.list.value),owner=state.lists[list].owner;
  if(owner){
   fields.person.value=owner;
   const index=people.indexOf(owner),check=document.querySelector('.credit[value="'+index+'"]');
   if(check&&!t.manualMembers&&!el('form').dataset.membersEdited&&(list!==t.list||!t.credits))check.checked=true;
  }
  fields.person.readOnly=!!owner;
  if(list===14&&!fields.approved.value)fields.approved.value=today();
  fields.approved.required=list===14;
 };
 fields.list.onchange=sync;sync();
 const previewUrls=new Map();
 function clearPreviews(container){
  for(const [node,url] of previewUrls){
   if(container&&!container.contains(node))continue;
   node.removeAttribute('src');
   if(node.tagName==='VIDEO')node.load();
   URL.revokeObjectURL(url);previewUrls.delete(node);
  }
 }
 el('modal').addEventListener('close',()=>clearPreviews(),{once:true});
 async function preview(row,file){if(file.externalUrl)return;
  if(file.type&&!/^(image|video)\//.test(file.type)&&file.type!=='application/octet-stream')return;
  try{
   const blob=file instanceof File?file:await readFile(file.id);
   if(!blob||!row.isConnected||!el('modal').open)return;
   const type=blob.type||file.type||'',name=blob.name||file.name;
   const video=type.startsWith('video/')||/\.(mp4|m4v|webm|mov|ogv|avi|mkv)$/i.test(name);
   if(!video&&!type.startsWith('image/')&&!/\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(name))return;
   const media=document.createElement(video?'video':'img');
   media.className='attachment-thumb';
   const label='Miniatura de '+file.name;
   if(video){
    media.muted=true;media.playsInline=true;media.preload='auto';media.setAttribute('aria-label',label);
    media.onloadedmetadata=()=>{if(Number.isFinite(media.duration)&&media.duration>0)media.currentTime=Math.min(1,media.duration/2)};
   }else media.alt=label;
   media.onerror=()=>{
    if(!previewUrls.has(media))return;
    URL.revokeObjectURL(previewUrls.get(media));previewUrls.delete(media);
    const hint=document.createElement('small');hint.textContent='Prévia indisponível';button.replaceWith(hint);
   };
   const button=document.createElement('button');button.type='button';button.className='preview-button';
   button.setAttribute('aria-label',(video?'Reproduzir ':'Ampliar ')+file.name);
   button.onclick=()=>openMedia(blob,file.name,video);
   const url=URL.createObjectURL(blob);previewUrls.set(media,url);button.append(media);row.prepend(button);media.src=url;
  }catch{/* The filename and download action remain available. */}
 }
 function addCoverButton(row,key){
  const b=document.createElement('button');b.type='button';b.className='choose-cover';
  const update=()=>{b.textContent=!hideCover&&cover===key?'Capa selecionada':'Definir como capa';b.setAttribute('aria-pressed',String(!hideCover&&cover===key))};
  update();row.append(b);
  b.onclick=()=>{
   cover=key;hideCover=false;el('removeCover').hidden=false;
   el('fields').querySelectorAll('.choose-cover').forEach(other=>{other.textContent='Definir como capa';other.setAttribute('aria-pressed','false')});update();
  };
 }
 fields.files.onchange=()=>{
  if(cover instanceof File)cover=t.coverId||'';
  const pending=el('pendingMedia');clearPreviews(pending);pending.replaceChildren();
  for(const file of fields.files.files){
   const row=document.createElement('div');row.className='attachment-row';row.textContent=file.name;pending.append(row);preview(row,file);addCoverButton(row,file);
  }
  showAttachments();
 };
 el('removeCover').onclick=()=>{hideCover=true;cover='';el('removeCover').hidden=true;el('fields').querySelectorAll('.choose-cover').forEach(b=>{b.textContent='Definir como capa';b.setAttribute('aria-pressed','false')})};
 function showAttachments(){
  el('removeCover').hidden=hideCover||!(cover||[...attachments.filter(f=>!removed.has(f.id)),...fields.files.files].some(f=>f.type?.startsWith('image/')||/\.(png|jpe?g|gif|webp|avif)$/i.test(f.name)));
  const list=el('attachmentList');
  clearPreviews(list);
  list.innerHTML=attachments.map((f,i)=>'<div class="attachment-row" data-index="'+i+'">'+
   (removed.has(f.id)?'<span>'+esc(f.name)+' · Exclusão ao salvar</span><button type="button" data-action="undo">Desfazer</button>':
    '<button type="button" data-action="download">'+esc(f.name)+'</button><button type="button" data-action="rename">Renomear</button><button type="button" data-action="remove">Excluir</button>')+'</div>').join('');
  for(const row of list.children){
   const file=attachments[+row.dataset.index];if(!removed.has(file.id)){preview(row,file);addCoverButton(row,file.id)}
  }
  list.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   const row=b.closest('[data-index]'),file=attachments[+row.dataset.index];
   switch(b.dataset.action){
    case 'download':download(file);break;
    case 'rename':{
     const first=row.querySelector('[data-action="download"]');if(!first){row.querySelector('input').focus();break}
     const input=document.createElement('input');input.value=file.name;input.required=true;input.maxLength=255;input.setAttribute('aria-label','Nome do arquivo');
     input.oninput=()=>{file.name=input.value};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(input.reportValidity())showAttachments()}};
     first.replaceWith(input);input.focus();input.select();break;
    }
    case 'remove':removed.add(file.id);showAttachments();break;
    case 'undo':removed.delete(file.id);showAttachments();break;
   }
  };
 }
 showAttachments();
}
function table(headers,rows){
 return '<table><thead><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function team(){
 const active=state.tasks.filter(t=>!t.archived&&tracked(t)&&phase(t)!=='Concluída');
 const people=[...state.people,...(active.some(t=>!t.person)?['']:[])];
 if(!isAdmin()){
  el('view').innerHTML='<section class="panel"><h2>O que está sendo feito?</h2>'+table(['Responsável','Etapas atuais'],people.map(n=>{
   const stages=[...new Set(active.filter(t=>t.person===n).map(t=>phase(t)==='Retorno externo'?'Depende de retorno externo':phase(t)))];
   return [n||'Sem responsável',stages.join(' · ')||'Sem pendências'];
  }))+'</section>';return;
 }
 el('view').innerHTML='<section class="panel"><h2>O que está sendo feito?</h2>'+table(['Responsável','A fazer','Em curso','Em atraso','Depende de retorno externo'],people.map(n=>{
  const tasks=active.filter(t=>t.person===n);
  const count=p=>tasks.filter(t=>phase(t)===p).length;
  return [n||'Sem responsável',count('A fazer'),count('Em curso'),tasks.filter(overdue).length,count('Retorno externo')];
 }))+'</section>';
}
function deadlineAlert(t){
 if(!t.due||!['A fazer','Em curso'].includes(phase(t)))return '';
 const remaining=new Date(t.due).getTime()-Date.now();
 if(remaining<0)return 'Entrega em atraso';
 return remaining<=24*3600000?'Entrega nas próximas 24 horas':'';
}
function icon(name){
 const paths={check:'M5 12l4 4L19 6',bell:'M5 16h14l-2-3V9a5 5 0 0 0-10 0v4l-2 3zm5 3h4',archive:'M3 4h18v4H3z M5 8v12h14V8 M9 12h6',pin:'M8 4h8l-1 7 3 3H6l3-3z M12 14v7'};
 return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
}
function archiveView(){
 const archived=state.tasks.filter(t=>t.archived);
 el('view').innerHTML='<section class="panel">'+(archived.length?archived.map(t=>'<div class="archive-row"><div><strong>'+esc(t.name)+'</strong><small>'+esc(state.lists[t.list].name)+'</small></div><button data-restore="'+esc(t.id)+'">Restaurar</button></div>').join(''):'<p>Nenhum cartão arquivado.</p>')+'</section>';
 el('view').querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{
  asActor(()=>{state.tasks.find(t=>t.id===b.dataset.restore).archived=false;save()});
 });
}
function memberBadges(names){
 const label=names.length?'Editar membros: '+names.join(', '):'Selecionar membros';
 const badges=names.map(name=>{
  const parts=name.match(/[\p{L}\p{N}]+/gu)||[];
  const initials=((parts[0]?.[0]||'')+(parts.length>1?parts.at(-1)[0]:'')).toLocaleUpperCase('pt-BR');
  return '<span class="member-badge" title="'+esc(name)+'">'+esc(initials)+'</span>';
 }).join('');
 return '<button type="button" class="member-btn" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+(badges||'<span class="member-badge unassigned">+</span>')+'</button>';
}
function cardMarkup(t){
 const done=t.completed||t.list===16,alert=deadlineAlert(t),members=authors(t);
 const action=done?'Reabrir cartão':'Marcar como concluído';
 const pin=t.pinned?'Desafixar cartão':'Fixar no topo da lista';
 return '<article class="card '+(t.pinned?'pinned':'')+'" data-alert="'+esc(alert)+'" draggable="true" data-id="'+esc(t.id)+'">'+
 labelChips(t.labels)+'<button class="card-open">'+
 (t.org?'<span class="tag">'+esc(t.org)+'</span>':'')+'<strong>'+esc(t.name)+'</strong>'+
 (t.person?'<span class="meta">'+esc(t.person)+'</span>':'')+(t.due?'<span class="meta '+(alert?'late':'')+'">'+(alert?alert+' · ':'Prazo · ')+esc(fmt(t.due))+'</span>':'')+
 approvalWait(t)+'</button><div class="card-tools"><button class="marker toggle '+(done?'done':'')+'" aria-pressed="'+!!done+'" title="'+action+'" aria-label="'+action+'">'+icon('check')+'</button>'+
 (alert?'<span class="marker bell" role="img" aria-label="'+alert+'" title="'+alert+'">'+icon('bell')+'</span>':'')+
 '<button class="mini pin" aria-pressed="'+!!t.pinned+'" title="'+pin+'" aria-label="'+pin+'">'+icon('pin')+'</button><button class="mini archive" title="Arquivar cartão" aria-label="Arquivar cartão">'+icon('archive')+'</button>'+
 memberBadges(members)+'</div></article>';
}
async function readFile(id){if(shared)return (await api("/api/files/"+id)).blob();
 const db=await database();
 return new Promise((resolve,reject)=>{
  const req=db.transaction('files').objectStore('files').get(id);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function displayCover(card,t){if(t.hideCover)return;
 const chosen=t.files?.find(f=>f.id===t.coverId);
 const target=card.querySelector('.card-open');
 for(const f of chosen?[chosen]:[...(t.files||[])].reverse()){
  if(!chosen&&f.type&&!f.type.startsWith('image/'))continue;
  try{
   if(f.externalUrl)continue;
   const blob=await readFile(f.id);
   if(!card.isConnected)return;
   if(!blob)continue;
   if(chosen&&(blob.type.startsWith('video/')||/\.(mp4|webm|mov|m4v|ogv)$/i.test(blob.name||f.name))){
    const video=document.createElement('video'),url=URL.createObjectURL(blob);
    try{
     video.muted=true;video.playsInline=true;
     await new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=reject;video.src=url;video.load()});
     if(card.isConnected){
      const frame=document.createElement('canvas');frame.width=320;frame.height=Math.max(1,Math.min(640,Math.round(320*video.videoHeight/video.videoWidth)));
      frame.getContext('2d').drawImage(video,0,0,frame.width,frame.height);frame.className='card-cover';frame.setAttribute('aria-label',f.name);target.prepend(frame);
     }
     return;
    }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
   }
   if(!(blob.type.startsWith('image/')||/\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(blob.name||f.name)))continue;
   const url=URL.createObjectURL(blob);
   const img=new Image();img.className='card-cover';img.alt='Capa: '+f.name;img.draggable=false;
   try{img.src=url;await img.decode();if(card.isConnected)card.querySelector('.card-open').prepend(img);return}
   finally{URL.revokeObjectURL(url)}
  }catch{continue}
 }
 if(chosen&&card.isConnected){
  const label=document.createElement('span');label.className='file-cover';label.textContent=chosen.name;target.prepend(label);
 }
}
function selectMembers(t){
 const names=[...new Set([...state.people,...authors(t)])];
 const choices=names.map((n,i)=>'<label><input type="checkbox" name="member" value="'+i+'" '+(authors(t).includes(n)?'checked':'')+'>'+esc(n)+'</label>').join('');
 openForm('Membros do cartão','<fieldset class="wide member-picker"><legend>'+esc(t.name)+'</legend>'+choices+'</fieldset><p class="hint wide">Cada responsável recebe uma pauta na produção individual. A peça conta uma vez no total geral.</p>',()=>{
  t.credits=[...el('fields').querySelectorAll(':checked')].map(c=>names[+c.value]);t.manualMembers=true;
 });
}
function wireCards(cards,tasks){
 cards.forEach(card=>{
  const t=tasks.get(card.dataset.id);
  card.querySelector('.label-chips')?.addEventListener('click',e=>{
   const b=e.target.closest('.remove-label');if(!b)return;
   asActor(()=>{t.labels=t.labels.filter(l=>l.id!==b.dataset.label);save()});
  });
  card.querySelector('.card-open').onclick=()=>edit(t.id);
  card.querySelector('.member-btn').onclick=()=>selectMembers(t);
  card.querySelector('.pin').onclick=()=>asActor(()=>{t.pinned=!t.pinned;save()});
  card.querySelector('.archive').onclick=()=>asActor(()=>{t.archived=true;save()});
  card.querySelector('.toggle').onclick=()=>asActor(()=>{
   if(t.list===16){
    const entry=[...(t.history||[])].reverse().find(h=>h.to===16);
    move(t,entry?.from??5);
   }else t.completed=!t.completed;
   save();
  });
  card.ondragstart=e=>{
   dragging=t;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',t.id);
   e.dataTransfer.setDragImage(card,Math.min(card.clientWidth/2,100),24);
   beginDragScroll(el('lanes'));
   requestAnimationFrame(()=>{if(dragging===t)card.classList.add('drag-source')});
  };
  card.ondragend=clearDrag;
  if(!t.hideCover&&t.files?.length)coverObserver.observe(card);
 });
}
let dragging=null,slot=null;
let endDragScroll=null;
function beginDragScroll(strip){
 endDragScroll?.();
 const listeners=new AbortController(),opts={signal:listeners.signal,capture:true};
 let frame=0,last=0,x=0,y=0;
 function stop(){cancelAnimationFrame(frame);frame=0;last=0}
 function velocity(point,start,end,edge){
  const band=Math.min(edge,(end-start)/4);
  if(band<=0)return 0;
  const pressure=point<start+band?-Math.min(1,(start+band-point)/band):Math.max(0,Math.min(1,(point-end+band)/band));
  return Math.sign(pressure)*(75+1000*pressure*pressure);
 }
 function scrollAxis(node,axis,distance){
  if(!distance)return false;
  const old=node[axis];node[axis]+=distance;return Math.abs(node[axis]-old)>.01;
 }
 function tick(time){
  frame=0;if(!dragging||!strip.isConnected){stop();return}
  const box=strip.getBoundingClientRect(),left=Math.max(0,box.left),right=Math.min(innerWidth,box.right);
  if(y<box.top||y>Math.min(innerHeight,box.bottom)||right<=left){stop();return}
  const dt=(last?Math.min(time-last,40):16)/1000/(parseFloat(strip.style.zoom)/100||1);last=time;
  let moved=scrollAxis(strip,'scrollLeft',velocity(x,left,right,100)*dt);
  const lane=document.elementFromPoint(x,y)?.closest('.lane');
  if(lane&&strip.contains(lane)){
   const cards=lane.querySelector('.cards'),rect=cards.getBoundingClientRect();
   if(cards.scrollHeight>cards.clientHeight&&cards.clientHeight){
    moved=scrollAxis(cards,'scrollTop',velocity(y,Math.max(0,rect.top),Math.min(innerHeight,rect.bottom),64)*dt)||moved;
   }
   placeDropSlot(lane,y);
  }else{slot?.remove();strip.querySelector('.drop-target')?.classList.remove('drop-target')}
  if(moved)frame=requestAnimationFrame(tick);else stop();
 }
 document.addEventListener('dragover',e=>{
  x=e.clientX;y=e.clientY;
  if(!strip.contains(e.target)){stop();return}
  e.preventDefault();
  if(!frame)frame=requestAnimationFrame(tick);
 },opts); window.addEventListener('blur',stop,opts);
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget&&(e.clientX<=0||e.clientX>=innerWidth||e.clientY<=0||e.clientY>=innerHeight))stop()},opts);
 document.addEventListener('drop',stop,opts);
 endDragScroll=()=>{stop();listeners.abort();endDragScroll=null};
}
function clearDrag(){
 endDragScroll?.();
 dragging=null;slot?.remove();slot=null;
 document.querySelector('.drag-source')?.classList.remove('drag-source');
 document.querySelector('.drop-target')?.classList.remove('drop-target');
}
function enableBoardZoom(strip){
 const key='pauta.zoom.quadro';
 const limit=value=>Math.min(200,Math.max(50,value));
 let percent=limit(Number(localStorage.getItem(key))||100);
 const display=el('boardZoom');
 function apply(){strip.style.zoom=percent+'%';display.value=percent+'%'}
 apply();
 strip.addEventListener('wheel',event=>{
  if(!event.ctrlKey||!event.deltaY||!event.cancelable)return;
  event.preventDefault();
  const next=limit(percent+(event.deltaY<0?10:-10));
  if(next===percent)return;
  const x=event.clientX-strip.getBoundingClientRect().left;
  const anchor=strip.scrollLeft+x*100/percent;
  percent=next;apply();
  strip.scrollLeft=anchor-x*100/percent;
  scrollXBoard=strip.scrollLeft;localStorage.setItem(key,String(percent));
 },{passive:false});
}
function placeDropSlot(lane,y){
 const cards=lane.querySelector('.cards');
 const previous=lane.parentElement.querySelector('.drop-target');
 if(previous!==lane){previous?.classList.remove('drop-target');lane.classList.add('drop-target')}
 if(!slot){slot=document.createElement('div');slot.className='drop-slot';slot.textContent=dragging.name}
 if(slot.parentElement===cards){
  const rect=slot.getBoundingClientRect();
  if(y>=rect.top&&y<rect.bottom)return;
 }
 let before=null;
 for(const card of cards.children){
  if(card===slot||card.dataset.id===dragging.id)continue;
  const pinned=card.classList.contains('pinned');
  if(!dragging.pinned&&pinned)continue;
  const rect=card.getBoundingClientRect();
  if((dragging.pinned&&!pinned)||y<rect.top+rect.height/2){before=card;break}
 }
 if(slot.parentElement!==cards||slot.nextElementSibling!==before)cards.insertBefore(slot,before);
}
function wireDropTargets(){
 const lanes=el('lanes');
 lanes.ondragleave=e=>{if(!lanes.contains(e.relatedTarget)){slot?.remove();lanes.querySelector('.drop-target')?.classList.remove('drop-target')}};
 lanes.ondragover=e=>{
  if(!dragging)return;
  const lane=e.target.closest('.lane');if(!lane)return;
  e.preventDefault();e.dataTransfer.dropEffect='move';placeDropSlot(lane,e.clientY);
 };
 lanes.ondrop=e=>{
  e.preventDefault();
  const lane=e.target.closest('.lane'),task=dragging;
  if(!lane||!task){clearDrag();return}
  placeDropSlot(lane,e.clientY);
  // Anchor to displayed neighbors so filtered or not-yet-rendered cards keep their order.
  const cards=[...slot.parentElement.children].filter(c=>c===slot||(c.dataset.id!==task.id&&c.classList.contains('pinned')===!!task.pinned));
  const index=cards.indexOf(slot),before=cards[index+1]?.dataset.id,after=cards[index-1]?.dataset.id;
  const next=Number(lane.dataset.stage);clearDrag();
  asActor(async()=>{
   if(task.list!==next)move(task,next);
   if(before||after){
    state.tasks.splice(state.tasks.indexOf(task),1);
    const anchor=state.tasks.findIndex(t=>t.id===(before||after));
    state.tasks.splice(anchor+(before?0:1),0,task);
   }
   if(await save())document.querySelector('[data-id="'+CSS.escape(task.id)+'"]')?.classList.add('arrived');
  });
 };
}function wireListNames(){
 for(const button of el('lanes').querySelectorAll('.lane-name')){
  button.onclick=()=>asActor(()=>{
   const index=Number(button.closest('.lane').dataset.stage),lane=state.lists[index];
   const form=document.createElement('form');form.className='lane-title-form';
   form.innerHTML='<input aria-label="Nome da lista" required maxlength="100"><button>Salvar</button><button type="button">Cancelar</button>';
   const input=form.querySelector('input');input.value=lane.name;
   button.replaceWith(form);input.focus();input.select();
   const cancel=()=>{form.replaceWith(button);button.focus()};
   form.querySelector('[type=button]').onclick=cancel;
   input.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel()}};
   form.onsubmit=async e=>{
    e.preventDefault();const name=input.value.trim();if(!name){input.value='';input.reportValidity();return}
    if(name===lane.name){cancel();return}
    lane.name=name;await save();
   };
  });
 }
}
const coverObserver=new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(!entry.isIntersecting)continue;
  const card=entry.target;
  coverObserver.unobserve(card);
  const task=state.tasks.find(t=>t.id===card.dataset.id);
  if(task&&card.isConnected)displayCover(card,task);
 }
},{rootMargin:'150px'});
const actorKey='pauta.integrante';
function currentActor(){if(shared)return sharedUser?.name||'';
 const name=localStorage.getItem(actorKey);
 return state.people.includes(name)?name:'';
}
function chooseActor(after){if(shared)return;
 const dialog=el('identityDialog'),choice=el('identityChoice');
 choice.innerHTML='<option value="">Selecione seu nome</option>'+options(state.people,currentActor());
 dialog.returnValue='';
 dialog.onclose=()=>{
  if(dialog.returnValue!=='confirm'||!choice.value)return;
  localStorage.setItem(actorKey,choice.value);
  el('identity').textContent=choice.value;
  if(typeof after==='function')after();
 };
 dialog.showModal();
}
function asActor(fn){if(currentActor())fn();else chooseActor(fn)}
let previousCards;
function cardSnapshot(t){
 return {hideCover:!!t.hideCover,coverId:t.coverId||'',labels:new Map((t.labels||[]).map(l=>[l.id,{name:l.name,color:l.color}])),name:t.name,brief:t.brief,org:t.org,person:t.person,due:t.due,approved:t.approved,
  list:t.list,pinned:!!t.pinned,archived:!!t.archived,completed:!!t.completed,
  members:[...authors(t)],files:new Map((t.files||[]).map(f=>[f.id,f.name])),briefStyles:JSON.stringify(t.briefStyles||[]),commentContent:JSON.stringify(t.comments||[]),comments:t.comments?.length||0};
}
function rememberCards(){
 previousCards=new Map(state.tasks.map(t=>[t.id,cardSnapshot(t)]));
}
function recordChanges(){
 const actor=currentActor(),at=nowLocal();
 for(const t of state.tasks){
  const old=previousCards.get(t.id),events=[];
  if(!old)events.push('Criou o cartão em '+state.lists[t.list].name+'.');
  else if(t.list!==old.list)events.push('Moveu de '+state.lists[old.list].name+' para '+state.lists[t.list].name+(t.history?.at(-1)?.revision?' (revisão).':'.'));
  const before=old?.members||[],after=authors(t);
  for(const n of after)if(!before.includes(n))events.push('Adicionou '+n+' aos membros.');
  for(const n of before)if(!after.includes(n))events.push('Removeu '+n+' dos membros.');
  if(old){
   for(const [key,label] of Object.entries({name:'título',brief:'briefing',org:'secretaria',person:'responsável atual',due:'prazo',approved:'data de aprovação'})){
    if((t[key]||'')===(old[key]||''))continue;
    if(!t[key])events.push('Removeu o valor do campo '+label+'.');
    else if(key==='brief')events.push('Editou o briefing.');
    else events.push('Alterou '+label+' para '+t[key]+'.');
   }
   for(const [key,on,off] of [['archived','Arquivou','Restaurou'],['pinned','Fixou','Desafixou'],['completed','Concluiu','Reabriu']]){
    if(!!t[key]!==old[key])events.push((t[key]?on:off)+' o cartão.');
   }
  }
  const currentFiles=new Map((t.files||[]).map(f=>[f.id,f.name]));
  if(t.hideCover&&!old?.hideCover)events.push('Removeu a capa do cartão.');
  if(t.coverId&&t.coverId!==old?.coverId)events.push('Definiu '+currentFiles.get(t.coverId)+' como capa.');
  for(const [id,name] of currentFiles){
   if(!old?.files.has(id))events.push('Anexou '+name+'.');
   else if(old.files.get(id)!==name)events.push('Renomeou o anexo de '+old.files.get(id)+' para '+name+'.');
  }
  for(const [id,name] of old?.files||[])if(!currentFiles.has(id))events.push('Excluiu o anexo '+name+'.');
  for(const label of t.labels||[]){
   const prior=old?.labels.get(label.id);
   if(!prior)events.push('Aplicou a etiqueta '+label.name+' ('+label.color+').');
   else if(prior.name!==label.name||prior.color!==label.color)events.push('Alterou a etiqueta '+prior.name+' ('+prior.color+') para '+label.name+' ('+label.color+').');
  }
  for(const [id,prior] of old?.labels||[])if(!t.labels?.some(l=>l.id===id))events.push('Removeu a etiqueta '+prior.name+'.');
  if((t.comments?.length||0)>(old?.comments||0))events.push('Adicionou um comentário.');else if(old&&old.commentContent!==JSON.stringify(t.comments||[]))events.push('Editou os comentários.');
  if(old&&old.briefStyles!==JSON.stringify(t.briefStyles||[]))events.push('Alterou a formatação do briefing.');
  if(events.length)(t.activity??=[]).push({at,actor,events});
 }
}
function activitySection(t,existing){
 const rows=(t.activity||[]).slice().reverse().map(a=>'<li><small>'+esc(fmt(a.at))+' · '+esc(a.actor)+'</small>'+a.events.map(linkify).join('<br>')+'</li>');
 for(const h of (t.history||[]).slice().reverse().filter(h=>!h.actor)){
  rows.push('<li><small>'+esc(fmt(h.at))+' · Autoria não registrada</small>'+esc(h.from!=null?state.lists[h.from].name+' → ':'')+esc(state.lists[h.to].name)+(h.revision?' (revisão)':'')+'</li>');
 }
 const created=t.activity?.some(a=>a.events.some(s=>s.startsWith('Criou o cartão em ')));
 return '<details class="wide"><summary>Histórico de movimentações</summary>'+
 (existing&&!created?'<p class="hint">A autoria da criação deste cartão não foi registrada.</p>':'')+
 (rows.length?'<ul class="audit-list">'+rows.join('')+'</ul>':!existing?'<p class="hint">A criação será registrada ao salvar.</p>':'')+'</details>';
}
let readMentions=new Set(),weekOffset=0,weekPerson='';
function myMentions(){
 const person=currentActor(),handle=mentionMembers().find(m=>m.name===person)?.handle;
 if(!handle)return [];
 if(!shared)readMentions=new Set(JSON.parse(localStorage.getItem(key()+'.mentions.'+person)||'[]'));
 const found=[];
 function inspect(task,field,text,at,author){
  if(!text?.includes('@'+handle))return;
  const plain=text.replace(/(?:https?:\/\/|www\.)[^\s<>"']+/gi,'');
  if(!Array.from(plain.matchAll(/(?<![\p{L}\p{N}._@])@([a-z0-9]+(?:\.[a-z0-9]+)*)/gu)).some(m=>m[1]===handle))return;
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  const item=task.id+':'+field+':'+(hash>>>0).toString(36);
  const position=text.indexOf('@'+handle);
  found.push({task,field,at,author,key:item,excerpt:text.slice(Math.max(0,position-50),position+100)});
 }
 for(const t of state.tasks){
  if(t.archived)continue;
  const update=t.brief?.includes('@'+handle)?t.activity?.findLast(a=>a.events?.some(s=>/briefing|criou o cartão/i.test(s))):null;
  inspect(t,'brief',t.brief,update?.at||'',update?.actor||'');
  (t.comments||[]).forEach((c,i)=>inspect(t,'comment'+i,c.text,c.at||'',c.actor||''));
 }
 return found.sort((a,b)=>Number(readMentions.has(a.key))-Number(readMentions.has(b.key))||b.at.localeCompare(a.at));
}
function mentionsView(inbox){
 el('view').innerHTML='<section class="panel">'+(inbox.length?inbox.map((m,i)=>
  '<button class="agenda-row '+(readMentions.has(m.key)?'':'unread')+'" data-mention="'+i+'"><strong>'+esc(m.task.name)+'</strong><small>'+[readMentions.has(m.key)?'Lida':'Nova',m.field==='brief'?'Briefing':'Comentário',m.author,m.at?fmt(m.at):''].filter(Boolean).map(esc).join(' · ')+'</small><span>'+esc(m.excerpt)+'</span></button>'
 ).join(''):'<p>Nenhuma menção para você nos cartões ativos.</p>')+'</section>';
 el('view').querySelectorAll('[data-mention]').forEach(button=>button.onclick=async()=>{
  const m=inbox[+button.dataset.mention];
  edit(m.task.id);
  const section=el('fields').querySelector('[data-field="'+m.field+'"]');
  section?.scrollIntoView({block:'center'});
  if(readMentions.has(m.key))return;
  try{
   if(shared)await api('/api/mentions/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:m.key})});
   readMentions.add(m.key);
   if(!shared)localStorage.setItem(key()+'.mentions.'+currentActor(),JSON.stringify([...readMentions]));
   render();
  }catch{alert('Não foi possível marcar a menção como lida.')}
 });
}
function weekView(){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
 const monday=new Date(day+'T12:00:00Z');
 monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7+weekOffset*7);
 const dates=Array.from({length:7},(_,i)=>new Date(+monday+i*86400000).toISOString().slice(0,10));
 const tasks=state.tasks.filter(t=>tracked(t)&&!t.archived&&!t.completed&&t.list!==16&&t.due&&(!weekPerson||t.person===weekPerson)).sort((a,b)=>a.due.localeCompare(b.due)||a.name.localeCompare(b.name));
 const group=(title,items)=>items.length?'<section class="agenda-day"><h3>'+esc(title)+'</h3>'+items.map(t=>
  '<button class="agenda-row" data-task="'+esc(t.id)+'"><strong>'+esc(t.name)+'</strong><small>'+[fmt(t.due),t.person||'Sem responsável',state.lists[t.list].name,overdue(t)?'Atraso interno':''].filter(Boolean).map(esc).join(' · ')+'</small></button>'
 ).join('')+'</section>':'';
 const groups=dates.map(d=>group(new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',timeZone:'UTC'}).format(new Date(d+'T12:00Z')),tasks.filter(t=>t.due.slice(0,10)===d))).join('');
 const backlog=weekOffset===0?group('Atrasos de semanas anteriores',tasks.filter(t=>t.due.slice(0,10)<dates[0]&&overdue(t))):'';
 el('view').innerHTML='<section class="panel"><div class="week-tools"><button data-step="-1">Semana anterior</button><button data-step="0">Esta semana</button><button data-step="1">Próxima semana</button><select id="weekPerson" aria-label="Filtrar prazos por responsável"><option value="">Toda a equipe</option>'+options(state.people,weekPerson)+'</select></div><h2>'+fmt(dates[0])+' a '+fmt(dates[6])+'</h2>'+ (groups||'<p>Nenhuma entrega pendente com prazo nesta semana.</p>')+backlog+'</section>';
 el('weekPerson').onchange=e=>{weekPerson=e.target.value;weekView()};
 el('view').querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{const step=+b.dataset.step;weekOffset=step?weekOffset+step:0;weekView()});
 el('view').querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>edit(b.dataset.task));
}
read();render();const firstLane=el("lanes").children[4];if(firstLane)el("lanes").scrollLeft=firstLane.offsetLeft-el("lanes").children[0].offsetLeft;
setInterval(()=>{
 if(tab!==0||dragging||document.hidden||el('modal').open)return;
 const metricsEl=document.querySelector('.metrics');
 const next=metricsEl&&isAdmin()?summary():'';
 if(metricsEl&&metricsEl.innerHTML!==next.slice(next.indexOf('>')+1,-6))metricsEl.outerHTML=next;
 const tasks=new Map(state.tasks.map(t=>[t.id,t]));
 if([...document.querySelectorAll('.card')].some(c=>deadlineAlert(tasks.get(c.dataset.id))!==c.dataset.alert))lanes();
},60000);
