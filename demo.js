const shared=false;
const isAdmin=()=>true;
function approvalWait(t){
 if(t.list!==13||t.completed)return '';
 return '<span class="meta wait-time">Aguardando aprovação da assessoria</span>';
}
function seedDemo(){
 localStorage.setItem('pauta.integrante',localStorage.getItem('pauta.integrante')||'ALEX VALE');
 if(localStorage.getItem(key()))return;
 const date=(offset)=>{const d=new Date();d.setDate(d.getDate()+offset);return iso(d)};
 const lists=structuredClone(initialLists);
 const tasks=[
 ['Guia de identidade visual',0,'SECOM'],['Calendário editorial',1,'SECOM'],['Semana do parque',2,'SEMMA'],['Série sobre os bairros',3,'SECOM'],
 ['CARD: Inscrições na oficina de dança',4,'SETUR'],['BANNER: Abertura do parque',4,'SEMMA'],['STORY: Convite para a feira',5,'SETUR'],
 ['CARROSSEL: Cuidados com as árvores',6,'SEMMA'],['CARD: Horários da biblioteca',7,'SEDU'],['COBERTURA: Feira do livro',8,'SEDU'],['FOLDER: Circuito cultural',9,'SETUR'],['STORY: Oficina de fotografia',10,'SETUR'],
 ['STORY: Agenda do fim de semana',11,'SECOM'],['PANFLETO: Mutirão no parque',12,'SEMMA'],['BANNER: Festival da praça',13,'SETUR'],['CARD: Visita guiada',14,'SEDU'],['STORY: Lembrete da feira',15,'SETUR'],
 ['CARD: Feira de artesanato',16,'SETUR'],['CARROSSEL: Guia da biblioteca',16,'SEDU'],['CARD: Mutirão de plantio',16,'SEMMA'],['PLACA: Trilha educativa',17,'SEMMA']
 ].map(([name,list,org],i)=>{
 const person=lists[list].owner||(list===12?'ALEX VALE':list>=11?members[i%5]:'');
 const credits=person?[person]:[];
 if(list===16&&i%2===0)credits.push('ALEX VALE');
 const completed=list===16;
 return {id:uid(),name,list,person,org,credits,started:list>=4,received:today(),completed,approved:completed?today():'',due:list>=4&&!completed?date(list===7?-1:i%3)+'T16:00':'',brief:list<4?'Material de referência para a apresentação.':'Preparar a peça para divulgação de '+name.split(': ')[1]+'. Conferir texto, formato e prazo com a secretaria solicitante.',wait:list===17?'A secretaria está confirmando a data.':'',history:[{at:today()+'T09:00',from:null,to:list,actor:'ALEX VALE'}],labels:list>=4?[{id:'l'+(i%2),name:i%2?'Redes sociais':'Campanha',color:i%2?'Azul':'Verde'}]:[]};
 });
 localStorage.setItem(key(),JSON.stringify({lists,tasks,people:[...members,'ALEX VALE']}));
}
seedDemo();