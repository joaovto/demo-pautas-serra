const formatActions=[
 ['bold','Negrito','<b>N</b>'],['italic','Itálico','<i>I</i>'],
 ['strikeThrough','Tachado','<s>T</s>'],['underline','Sublinhado','<u>S</u>']
];
const richTags=['strong','em','s','u'];
const emojiSections=['Carinhas e emoções','Pessoas e corpo','Animais e natureza','Comidas e bebidas','Viagens e lugares','Atividades','Objetos','Símbolos','Bandeiras'];
const foldName=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function mentionMembers(){
 const used=new Set();
 return state.people.map(name=>{
  const base=foldName(name).replace(/[^a-z0-9]+/g,'.').replace(/^\.+|\.+$/g,'')||'membro';
  let handle=base,number=2;while(used.has(handle))handle=base+number++;
  used.add(handle);return {handle,name};
 });
}
function highlightMentions(container){
 const names=new Map(mentionMembers().map(m=>[m.handle,m.name]));
 const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())if(!walker.currentNode.parentElement.closest('a'))nodes.push(walker.currentNode);
 for(const node of nodes){
  const value=node.data,frag=document.createDocumentFragment();let end=0;
  for(const m of value.matchAll(/(?<![\p{L}\p{N}._@])@([a-z0-9]+(?:\.[a-z0-9]+)*)/gu)){
   if(!names.has(m[1]))continue;
   frag.append(value.slice(end,m.index));const mark=document.createElement('span');mark.className='mention-tag';mark.title=names.get(m[1]);mark.textContent=m[0];frag.append(mark);end=m.index+m[0].length;
  }
  if(end){frag.append(value.slice(end));node.replaceWith(frag)}
 }
}
function attachMentions(editor,sync){
 const menu=document.createElement('div');menu.className='mention-options';menu.hidden=true;editor.after(menu);
 let matches=[],index=0,range=null;
 function close(){menu.hidden=true;range=null}
 function choose(i){
  if(!range||!matches[i])return;
  editor.focus();const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
  document.execCommand('insertText',false,'@'+matches[i].handle+' ');sync();close();
 }
 function refresh(){
  const sel=getSelection(),node=sel.anchorNode;
  if(!sel.isCollapsed||!node||node.nodeType!==Node.TEXT_NODE||!editor.contains(node))return close();
  const before=node.data.slice(0,sel.anchorOffset),m=before.match(/(?:^|[^\p{L}\p{N}._@])(@[\p{L}\p{N}.]*)$/u);
  if(!m)return close();
  const needle=foldName(m[1].slice(1));
  matches=mentionMembers().filter(p=>p.handle.includes(needle)||foldName(p.name).includes(needle));
  if(!matches.length)return close();
  range=sel.getRangeAt(0).cloneRange();range.setStart(node,sel.anchorOffset-m[1].length);
  index=0;menu.hidden=false;menu.innerHTML=matches.map((p,i)=>'<button type="button" data-person="'+i+'" class="'+(i?'':'active')+'">'+esc(p.name)+' · @'+esc(p.handle)+'</button>').join('');
 }
 menu.onmousedown=e=>e.preventDefault();
 menu.onclick=e=>{const b=e.target.closest('button');if(b)choose(+b.dataset.person)};
 editor.addEventListener('input',refresh);editor.addEventListener('click',refresh);
 editor.addEventListener('blur',()=>setTimeout(()=>{if(!menu.contains(document.activeElement)&&document.activeElement!==editor)close()},0));
 editor.addEventListener('keydown',e=>{
  if(menu.hidden||e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
  else if(e.key==='Enter'){e.preventDefault();choose(index)}
  else if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();index=(index+matches.length+(e.key==='ArrowDown'?1:-1))%matches.length;
   [...menu.children].forEach((b,i)=>b.classList.toggle('active',i===index));
  }else if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))close();
 });
}

// Offsets use the same UTF-16 units as browser selections. Only four style bits are stored.
function richMarkup(text,runs=[],links=true){
 const container=document.createElement('div');
 if(links)container.innerHTML=linkify(text);else container.textContent=text;
 if(links&&text.includes('@'))highlightMentions(container);
 if(!Array.isArray(runs)||!runs.length)return container.innerHTML;
 const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())nodes.push(walker.currentNode);
 let offset=0,pos=0;
 for(const node of nodes){
  const value=node.data,end=offset+value.length,frag=document.createDocumentFragment();
  let i=offset;
  while(i<end){
   while(pos<runs.length&&(!Array.isArray(runs[pos])||!runs[pos].every(Number.isSafeInteger)||runs[pos][1]<=i))pos++;
   const r=runs[pos],active=r&&r[0]<=i;
   const stop=r?Math.min(end,active?r[1]:r[0]):end;
   let chunk=document.createTextNode(value.slice(i-offset,stop-offset));
   if(active)richTags.forEach((tag,bit)=>{if(r[2]&(1<<bit)){const wrap=document.createElement(tag);wrap.append(chunk);chunk=wrap}});
   frag.append(chunk);i=stop;
  }
  node.replaceWith(frag);offset=end;
 }
 return container.innerHTML;
}
function linkedField(name,title,value='',styles=[]){
 const editing=!value;
 const tools=formatActions.map(([cmd,label,icon])=>'<button type="button" data-format="'+cmd+'" aria-label="'+label+'" title="'+label+'">'+icon+'</button>').join('');
 return '<section class="linked-field wide" data-field="'+name+'"><div class="linked-heading"><span id="title-'+name+'">'+esc(title)+'</span><button type="button" class="linked-toggle">'+(editing?'Visualizar':'Editar')+'</button></div>'+
  '<div class="linked-text entry" '+(editing?'hidden':'')+'>'+richMarkup(value,styles)+'</div>'+
  '<div class="format-panel" '+(editing?'':'hidden')+'><div class="format-bar" role="toolbar" aria-label="Formatação">'+tools+'<button type="button" data-emojis aria-label="Inserir emoji" title="Inserir emoji">☺</button></div>'+
  '<div contenteditable="true" class="rich-input" role="textbox" aria-multiline="true" aria-labelledby="title-'+name+'">'+richMarkup(value,styles,false)+'</div></div>'+
  '<textarea hidden name="'+name+'">\n'+esc(value)+'</textarea></section>';
}
function readRich(editor){
 let text='';const styles=[];
 function append(s,mask){
  if(!s)return;const start=text.length;text+=s;
  if(mask){const last=styles.at(-1);if(last&&last[1]===start&&last[2]===mask)last[1]=text.length;else styles.push([start,text.length,mask])}
 }
 function visit(node,mask){
  if(node.nodeType===Node.TEXT_NODE){append(node.data,mask);return}
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  const tag=node.tagName,css=node.style;
  if(tag==='BR'){append('\n',0);return}
  if(['DIV','P'].includes(tag)&&node.previousSibling&&!text.endsWith('\n'))append('\n',0);
  if(['B','STRONG'].includes(tag)||css.fontWeight==='bold'||Number(css.fontWeight)>=600)mask|=1;
  if(['I','EM'].includes(tag)||css.fontStyle==='italic')mask|=2;
  if(['S','STRIKE','DEL'].includes(tag)||css.textDecoration.includes('line-through'))mask|=4;
  if(tag==='U'||css.textDecoration.includes('underline'))mask|=8;
  node.childNodes.forEach(n=>visit(n,mask));
 }
 editor.childNodes.forEach(n=>visit(n,0));return {text,styles};
}
function richStyles(name){return readRich(el('fields').querySelector('[data-field="'+name+'"] .rich-input')).styles}
function emojiPicker(insert){
 const dlg=document.createElement('dialog'),groups=Object.keys(emojiGroups);
 dlg.innerHTML='<div class="dialog-heading"><h2>Inserir emoji</h2><button type="button" aria-label="Fechar">×</button></div><label>Categoria<select>'+groups.map((g,i)=>'<option value="'+i+'">'+esc(emojiSections[i]||g)+'</option>').join('')+'</select></label><div class="emoji-grid"></div><div class="emoji-nav"><button type="button">Anterior</button><small></small><button type="button">Próxima</button></div>';
 document.body.append(dlg);let page=0;const size=72,select=dlg.querySelector('select'),grid=dlg.querySelector('.emoji-grid'),[prev,next]=dlg.querySelectorAll('.emoji-nav button');
 function draw(){
  const items=emojiGroups[groups[+select.value]],pages=Math.ceil(items.length/size);
  grid.innerHTML=items.slice(page*size,(page+1)*size).map(([emoji,name])=>'<button type="button" title="'+esc(name)+'" aria-label="'+esc(name)+'">'+esc(emoji)+'</button>').join('');
  grid.scrollTop=0;prev.disabled=page===0;next.disabled=page+1>=pages;dlg.querySelector('small').textContent=(page+1)+' / '+pages;
 }
 select.onchange=()=>{page=0;draw()};prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};
 grid.onclick=e=>{const b=e.target.closest('button');if(b){dlg.close();insert(b.textContent)}};
 dlg.querySelector('button').onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();draw();dlg.showModal();
}
function wireLinkedFields(){
 for(const section of el('fields').querySelectorAll('.linked-field')){
  const editor=section.querySelector('.rich-input'),input=section.querySelector('textarea'),view=section.querySelector('.linked-text'),panel=section.querySelector('.format-panel');
  const toggle=section.querySelector('.linked-toggle');
  const sync=()=>{input.value=readRich(editor).text};
  editor.oninput=sync;
  attachMentions(editor,sync);
  editor.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));sync()};
  editor.ondrop=e=>{e.preventDefault()};
  toggle.onclick=()=>{
   const editing=panel.hidden;panel.hidden=!editing;view.hidden=editing;toggle.textContent=editing?'Visualizar':'Editar';
   if(editing)editor.focus();else{const {text,styles}=readRich(editor);input.value=text;view.innerHTML=richMarkup(text,styles)}
  };
  const bar=section.querySelector('.format-bar');
  bar.onmousedown=e=>e.preventDefault();
  bar.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   editor.focus();
   if(b.dataset.format){document.execCommand('styleWithCSS',false,false);document.execCommand(b.dataset.format);sync();return}
   const sel=getSelection(),range=sel.rangeCount&&editor.contains(sel.anchorNode)?sel.getRangeAt(0).cloneRange():null;
   emojiPicker(symbol=>{editor.focus();if(range){sel.removeAllRanges();sel.addRange(range)}document.execCommand('insertText',false,symbol);sync()});
  };
 }
}
