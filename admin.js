function metrics(items){
 return '<div class="metrics">'+items.map(([label,count],i)=>'<div class="metric" style="--c:'+['#558994','#c18b4a','#b85949','#7b779d'][i%4]+'"><span>'+label+'</span><strong>'+count+'</strong></div>').join('')+'</div>';
}
function summary(){
 const active=state.tasks.filter(t=>!t.archived);
 const count=p=>active.filter(t=>phase(t)===p).length;
 return metrics([['Pautas a fazer',count('A fazer')],['Em curso na equipe',count('Em curso')],['Em atraso interno',active.filter(overdue).length],['Dependência externa',count('Retorno externo')]]);
}
function productionDate(t){
 if(t.list!==16)return '';
 return t.approved||t.history?.filter(h=>h.to===16).at(-1)?.at?.slice(0,10)||'';
}
function originReport(tasks,month){
 const groups=new Map(secretarias.map(name=>[name.toLocaleLowerCase('pt-BR'),{name,values:[0,0,0,0,0,0]}])),year=month.slice(0,4);
 for(const t of tasks){
  const name=(t.org||'').trim().replace(/\s+/g,' ')||'Secretaria não informada';
  const key=name.toLocaleLowerCase('pt-BR');
  if(!groups.has(key))groups.set(key,{name,values:[0,0,0,0,0,0]});
  const values=groups.get(key).values;if(!t.archived)values[5]++;
  const first=t.history?.find(h=>h.to>=4&&h.to<=17);
  const received=t.received||((first&&(first.from==null||first.from<4||first.from>=18))?first.at.slice(0,10):'');
  if(!received)values[4]++;
  if(received.startsWith(year+'-')&&received<=today()){values[2]++;if(received.startsWith(month+'-'))values[0]++}
  const produced=productionDate(t);if(produced.startsWith(year+'-')&&produced<=today()){values[3]++;if(produced.startsWith(month+'-'))values[1]++}
 }
 const rows=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 const unknown=rows.some(g=>g.values[4]);
 const headers=['Secretaria solicitante','Demandas no quadro','Pedidos no mês','Concluídas no mês','Pedidos em '+year,'Concluídas em '+year];
 if(unknown)headers.push('Pedidos sem data de entrada');
 return '<section class="panel"><h2>Origem dos pedidos</h2>'+table(headers,rows.map(g=>[g.name,g.values[5],...g.values.slice(0,unknown?5:4)]))+'</section>';
}
function report(){
 const tasks=state.tasks.filter(tracked),approved=tasks.filter(t=>productionDate(t).slice(0,7)===month);
 const year=month.slice(0,4);
 const annual=tasks.filter(t=>productionDate(t).startsWith(year+'-')&&productionDate(t)<=today());
 const types=new Map(),credits=new Map();
 for(const t of approved){
  const type=material(t);types.set(type,(types.get(type)||0)+1);
  const names=authors(t).length?authors(t):['Crédito a definir'];
  for(const name of new Set(names))credits.set(name,(credits.get(name)||0)+1);
 }
 const revised=tasks.flatMap(t=>(t.history||[]).filter(h=>h.revision&&h.at.startsWith(month)));
 el('view').innerHTML='<div class="tools"><label>Mês de produção<input type="month" id="period"></label></div><h2>'+esc(month.split('-').reverse().join('/'))+'</h2>'+
 metrics([['Peças concluídas no mês',approved.length],['Revisões registradas no mês',revised.length],['Demandas no quadro (total)',tasks.filter(t=>!t.archived).length],['Demandas concluídas (total)',tasks.filter(t=>t.list===16).length]])+
 '<section class="panel"><h2>Produção acumulada em '+esc(year)+'</h2><p><strong style="font-size:2rem">'+annual.length+'</strong> '+(annual.length===1?'peça concluída':'peças concluídas')+(year===today().slice(0,4)?' até '+fmt(today()):' no ano')+'</p></section>'+
 originReport(tasks,month)+
 '<section class="panel"><h2>Produção por material no mês</h2>'+table(['Material','Peças concluídas'],[...types])+'</section><section class="panel"><h2>Produção por participante</h2>'+table(['Responsável','Pautas concluídas com participação'],[...credits])+'</section>'+
 '<section class="panel"><h2>Entregas concluídas</h2>'+table(['Cartão','Data de produção','Participantes','Situação atual'],approved.map(t=>[t.name,fmt(productionDate(t)),authors(t).join(', ')||'A definir',phase(t)]))+'</section>';
 el('period').value=month;el('period').onchange=e=>{if(e.target.value){month=e.target.value;report()}};
}
