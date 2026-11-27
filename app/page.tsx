'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ReactFlow,Background,Controls,MiniMap, type Node, type Edge as FlowEdge} from '@xyflow/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {labels,type Method} from '../lib/pedagogies';
import {empty,load,save,uid,covered,progress,conceptKey,readAttachment,type State,type Course,type Concept,type Link,type Lesson,type Edge} from '../lib/storage';
type View='courses'|'learn'|'map'|'universe'|'revision';

const revisionFormats={
 rapid:'Rapid revision',
 formula:'Formula sheet',
 comparison:'Comparison matrix',
 tradeoffs:'Trade-off sheet',
 numerical:'Numerical workbook',
 mcq:'Objective questions',
 subjective:'Subjective questions',
 misconceptions:'Misconceptions',
 application:'Application questions',
 fusion:'Interdisciplinary revision',
 comprehensive:'Comprehensive revision'
} as const;

type RevisionFormat=keyof typeof revisionFormats;

const revisionInstructions:Record<RevisionFormat,string>={
 rapid:'Provide a concise but complete conceptual summary, key definitions, mechanisms, and applications.',
 formula:'List relevant equations, define every variable and unit, state assumptions, and show short worked examples. Do not invent formulas for nonmathematical concepts.',
 comparison:'Compare genuinely related techniques under comparable conditions. Use tables and explain causal differences.',
 tradeoffs:'Explain advantages, limitations, costs, assumptions, failure cases, and when each technique should or should not be chosen.',
 numerical:'Generate fully solved numerical problems appropriate to the objectives. Show formulas, substitutions, intermediate calculations, units, and interpretations.',
 mcq:'Generate application-based multiple-choice questions with four options, immediate correct answers, explanations, and reasons why distractors are incorrect.',
 subjective:'Generate academic subjective questions with exam-ready answers, definitions, mechanisms, examples, and relevant diagrams.',
 misconceptions:'Identify common misconceptions, explain why they arise, correct them using examples and counterexamples.',
 application:'Generate realistic scenarios requiring application of the concepts. Provide complete answers and explain the reasoning.',
 fusion:'Connect the objectives with relevant supplied cross-course concepts. Explain shared principles and course-specific differences. Do not invent existing graph relationships.',
 comprehensive:'Combine key definitions, conceptual mechanisms, comparisons, formulas where applicable, applications, common mistakes, and solved examination questions.'
};

function normalizeMath(content:string):string {
 return content.split(/(```[\s\S]*?```|`[^`\n]*`)/g).map((part,i)=>{
  if(i%2===1)return part;

  return part
   .replace(/\\\[([\s\S]*?)\\\]/g,(_,math)=>
    '\n\n$$\n'+math.trim()+'\n$$\n\n'
   )
   .replace(/\\\(([\s\S]*?)\\\)/g,(_,math)=>
    '$'+math.trim()+'$'
   )
   .replace(/^\s*\[([^\n]*\\[a-zA-Z][^\n]*)\]\s*$/gm,(_,math)=>
    '\n\n$$\n'+math.trim()+'\n$$\n\n'
   )
   .replace(/\u00C2(?=\s|\u00A0)/g,'');
 }).join('');
}

const md=(content:string)=>
 <ReactMarkdown
  remarkPlugins={[remarkGfm,remarkMath]}
  rehypePlugins={[rehypeKatex]}>
  {normalizeMath(content)}
 </ReactMarkdown>;
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9\p{L}]+/gu,' ').trim();
const clip=(s:string,n=16000)=>s.slice(0,n);
const objectives=(concepts:Concept[]):Lesson[]=>concepts.flatMap(c=>c.objectives.map(objective=>({id:uid(),conceptId:c.id,objective,done:false})));
function refExcerpt(c:Course,title:string){if(!c.reference)return '';const terms=normalize(title).split(' ').filter(x=>x.length>3);const blocks=c.reference.split(/\n(?=\[)/);return blocks.map(b=>({b,score:terms.filter(t=>normalize(b).includes(t)).length})).sort((a,b)=>b.score-a.score).slice(0,5).map(x=>x.b).join('\n').slice(0,2000)}
function App(){
 const [state,setState]=useState<State>(empty),stateRef=useRef<State>(empty),[ready,setReady]=useState(false),[view,setView]=useState<View>('courses');
 const [key,setKey]=useState(''),[model,setModel]=useState(''),[settings,setSettings]=useState(false),[syllabus,setSyllabus]=useState(''),[reference,setReference]=useState(''),[attachmentNames,setAttachmentNames]=useState('');
 const [method,setMethod]=useState<Method>('adaptive'),[depth,setDepth]=useState('extensive'),[prior,setPrior]=useState('zero'),[mode,setMode]=useState<'automatic'|'interactive'>('automatic');
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[draft,setDraft]=useState(''),[stream,setStream]=useState(''),[selected,setSelected]=useState(''),[graphMode,setGraphMode]=useState('network'),[auto,setAuto]=useState(false),[showAll,setShowAll]=useState(true),[selectedEdge,setSelectedEdge]=useState('');
 const [search,setSearch]=useState('');
 const [collapsed,setCollapsed]=useState<string[]>([]);
 const [reading,setReading]=useState('');
 const [historyMode,setHistoryMode]=useState<'investigation'|'all'>('investigation');
 const [autoLimit,setAutoLimit]=useState('3');
 const [groupSize,setGroupSize]=useState('2');
 const [graphSearch,setGraphSearch]=useState('');
 const [clusterMode,setClusterMode]=useState(true);
 const [expandedClusters,setExpandedClusters]=useState<string[]>([]);
 const [focusGraph,setFocusGraph]=useState(false);
 const [focusDepth,setFocusDepth]=useState('1');
 const [relationshipFilter,setRelationshipFilter]=useState('all');
 const [coverageFilter,setCoverageFilter]=useState('all');
 const [sharedOnly,setSharedOnly]=useState(false);
 const [fitVersion,setFitVersion]=useState(0);
 const [revisionFormat,setRevisionFormat]=useState<RevisionFormat>('rapid');
 const [revisionScope,setRevisionScope]=useState('covered');
 const [revisionTarget,setRevisionTarget]=useState('');
 const [revisionSelected,setRevisionSelected]=useState('');
 const [revisionStream,setRevisionStream]=useState('');
 const abort=useRef<AbortController|null>(null), autoRef=useRef(false),bottom=useRef<HTMLDivElement>(null),importRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{load().then(s=>{stateRef.current=s;setState(s);setReady(true);if(s.active)setView('learn')}).catch(e=>{setError('Local storage unavailable: '+String(e));setReady(true)})},[]);
 useEffect(()=>{document.documentElement.dataset.theme=state.theme},[state.theme]);
 useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth',block:'end'})},[stream,state.active,state.courses.find(c=>c.id===state.active)?.messages.length]);
 function update(fn:(s:State)=>State){const s=fn(stateRef.current);stateRef.current=s;setState(s);void save(s).catch(e=>setError('Could not save local progress: '+String(e)))}
 function patch(id:string,fn:(c:Course)=>Course){update(s=>({...s,courses:s.courses.map(c=>c.id===id?fn(c):c)}))}
 function get(id:string){const c=stateRef.current.courses.find(c=>c.id===id);if(!c)throw Error('Course missing');return c}
 async function call(op:string,payload:unknown,signal:AbortSignal){
  const maxRetries=8;
  const operationNames:Record<string,string>={
   roots:'Extracting syllabus',
   expand:'Expanding curriculum',
   deepen:'Exploring concepts',
   organize:'Organizing curriculum',
   fusion:'Connecting knowledge',
   teach:'Generating lesson',
   chat:'Answering question',
   revise:'Preparing revision'
  };

  const label=operationNames[op]||'Processing';

  function sleep(ms:number):Promise<void>{
   return new Promise((resolve,reject)=>{
    if(signal.aborted){
     reject(new DOMException('Aborted','AbortError'));
     return;
    }

    const onAbort=()=>{
     clearTimeout(timer);
     reject(new DOMException('Aborted','AbortError'));
    };

    const timer=setTimeout(()=>{
     signal.removeEventListener('abort',onAbort);
     resolve();
    },ms);

    signal.addEventListener('abort',onAbort,{once:true});
   });
  }

  for(let attempt=0;attempt<=maxRetries;attempt++){
   signal.throwIfAborted();

   const res=await fetch('/api/agent',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op,key,model,payload}),
    signal
   });

   if(res.ok){
    setBusy(label+'...');
    return res;
   }

   const j=await res.json().catch(()=>({
    error:'Request failed'
   }));

   const message=String(
    j.error||`Request failed (${res.status})`
   );

   const limited=
    res.status===429||
    /Groq 429|rate limit|tokens per minute/i.test(message);

   const transient=
    [500,502,503,504].includes(res.status)&&
    !/Groq 400|Groq 401|Groq 403|Groq 413|safe token budget/i.test(message);

   if((!limited&&!transient)||
      attempt===maxRetries){
    throw Error(message);
   }

   if(transient&&attempt>=3){
    throw Error(message);
   }

   const seconds=message.match(
    /try again in\s+([\d.]+)\s*s/i
   );

   const minutes=message.match(
    /try again in\s+(\d+)m([\d.]+)s/i
   );

   let delay=Math.min(
    60000,
    5000*Math.pow(2,attempt)
   );

   if(seconds){
    delay=Math.max(
     2000,
     Math.ceil(Number(seconds[1])*1000)+1500
    );
   }

   if(minutes){
    delay=
     (Number(minutes[1])*60+
      Number(minutes[2]))*1000+1500;
   }

   const retryAfter=res.headers.get('Retry-After');

   if(retryAfter&&Number.isFinite(Number(retryAfter))){
    delay=Math.max(delay,Number(retryAfter)*1000);
   }

   delay+=Math.floor(Math.random()*1000);

   const deadline=Date.now()+delay;

   while(Date.now()<deadline){
    signal.throwIfAborted();

    const remaining=Math.max(
     1,
     Math.ceil((deadline-Date.now())/1000)
    );

    setBusy(
     `Provider busy or unavailable - retrying in ${remaining}s `+
     `(${attempt+1}/${maxRetries})`
    );

    await sleep(Math.min(1000,deadline-Date.now()));
   }

   setBusy(label+' - retrying...');
  }

  throw Error('Groq retry limit reached.');
 }
 async function json<T>(op:string,payload:unknown,signal:AbortSignal):Promise<T>{return (await call(op,payload,signal)).json()}
 async function task(label:string,fn:(signal:AbortSignal)=>Promise<void>){if(abort.current)return;const ctrl=new AbortController();abort.current=ctrl;setBusy(label);setError('');try{await fn(ctrl.signal)}catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:String(e))}finally{abort.current=null;setBusy('');setStream('');autoRef.current=false;setAuto(false)}}
 function revisionObjectives(c:Course){

  return c.lessons.filter(l=>{

   if(revisionScope==='covered')
    return l.done;

   if(revisionScope==='concept')
    return l.conceptId===revisionTarget;

   if(revisionScope==='unit')
    return c.concepts.some(n=>
     n.id===l.conceptId&&
     n.rootId===revisionTarget
    );

   return true;

  });
 }

 function createRevision(c:Course){

  if(abort.current)return;

  const objectives=revisionObjectives(c);

  if(!objectives.length){

   setError(
    'No objectives match this revision scope.'
   );

   return;
  }

  const id=uid();

  const session={
   id,
   title:revisionFormats[revisionFormat],
   format:revisionFormat,
   scope:revisionScope,
   objectives:objectives.map(l=>l.id),
   cursor:0,
   parts:[],
   created:Date.now()
  };

  patch(c.id,x=>({
   ...x,
   revisions:[
    session,
    ...(x.revisions||[])
   ]
  }));

  setRevisionSelected(id);

  void task('Preparing revision...',signal=>
   generateRevision(c.id,id,signal,false)
  );
 }

 async function generateRevision(
  courseId:string,
  sessionId:string,
  signal:AbortSignal,
  all:boolean
 ){

  try{

   do{

    signal.throwIfAborted();

    const c=get(courseId);

    const session=c.revisions?.find(
     r=>r.id===sessionId
    );

    if(!session)
     throw Error('Revision session missing.');

    if(session.cursor>=session.objectives.length)
     return;

    const ids=session.objectives.slice(
     session.cursor,
     session.cursor+3
    );

    const lessons=c.lessons.filter(l=>
     ids.includes(l.id)
    );

    if(!lessons.length){

     patch(courseId,x=>({
      ...x,
      revisions:x.revisions?.map(r=>
       r.id===sessionId
        ?{...r,cursor:r.cursor+ids.length}
        :r
      )
     }));

     continue;
    }

    const conceptIds=new Set(
     lessons.map(l=>l.conceptId)
    );

    const concepts=c.concepts.filter(n=>
     conceptIds.has(n.id)
    );

    const saved=c.messages
     .filter(m=>
      m.role==='assistant'&&(
       ids.includes(m.lessonId||'')||
       m.lessonIds?.some(l=>ids.includes(l))||
       (!m.lessonId&&
        conceptIds.has(m.conceptId||''))
      )
     )
     .slice(-3)
     .map(m=>clip(m.content,450));

    const keys=new Set(
     concepts.map(n=>conceptKey(c.id,n.id))
    );

    const connections=stateRef.current.links
     .filter(l=>keys.has(l.a)||keys.has(l.b))
     .slice(0,4)
     .map(l=>{

      const other=keys.has(l.a)?l.b:l.a;

      const [cid,nid]=other.split(':');

      const otherCourse=stateRef.current.courses
       .find(x=>x.id===cid);

      return {
       course:otherCourse?.title,
       concept:otherCourse?.concepts
        .find(n=>n.id===nid)?.title,
       relationship:l.kind,
       explanation:clip(l.explanation,180)
      };
     });

    const format=session.format as RevisionFormat;

    const payload={
     course:c.title,
     method:'direct',
     mode:'automatic',
     depth:'standard',
     prior:c.prior,

     revisionFormat:format,

     question:
      revisionInstructions[format]||
      revisionInstructions.rapid,

     objective:lessons.map(l=>({
      objective:clip(l.objective,250),
      concept:concepts.find(n=>
       n.id===l.conceptId
      )?.title,
      previouslyDelivered:l.done
     })),

     savedLessonExcerpts:saved,

     connected:connections,

     reference:clip(
      refExcerpt(
       c,
       concepts.map(n=>n.title).join(' ')
      ),
      450
     )
    };

    const title=
     `Objectives ${session.cursor+1}-${session.cursor+ids.length}`;

    setBusy('Revision: '+title);
    setRevisionStream('');

    let text='';
    let complete=false;

    for(let attempt=0;attempt<3;attempt++){

     signal.throwIfAborted();

     const request={
      ...payload,

      question:payload.question+(
       text
        ?'\nContinue without repeating the previous content. Finish the requested objectives. Previous ending:\n'+text.slice(-1000)
        :''
      ),

      continuation:!!text
     };

     const response=await call(
      'revise',request,signal
     );

     if(!response.body)
      throw Error('Empty revision response.');

     const reader=response.body.getReader();
     const decoder=new TextDecoder();

     let buffer='';
     let done=false;
     let limited=false;
     let received='';

     try{

      while(true){

       signal.throwIfAborted();

       const chunk=await reader.read();

       if(chunk.done)break;

       buffer+=decoder.decode(
        chunk.value,{stream:true}
       );

       const lines=buffer.split('\n');
       buffer=lines.pop()||'';

       for(const line of lines){

        if(!line.trim())continue;

        const j=JSON.parse(line);

        if(j.text){

         received+=j.text;
         text+=j.text;

         setRevisionStream(text);
        }

        if(j.error){

         if(/output limit|finish_reason.*length/i.test(j.error)){
          limited=true;
          break;
         }

         throw Error(j.error);
        }

        if(j.done)done=true;
       }

       if(limited){

        await reader.cancel().catch(()=>{});

        break;
       }
      }

     }finally{

      reader.releaseLock();
     }

     signal.throwIfAborted();

     if(done&&!limited&&received.trim()){

      complete=true;
      break;
     }

     if(limited&&received.trim()){

      text+='\n\n';
      continue;
     }

     throw Error(
      'Revision response interrupted. Retry this batch.'
     );
    }

    if(!complete)
     throw Error(
      'Revision batch reached its output limit. Completed batches are saved.'
     );

    patch(courseId,x=>({
     ...x,

     revisions:x.revisions?.map(r=>
      r.id===sessionId
       ?{
        ...r,
        cursor:r.cursor+ids.length,
        parts:[
         ...r.parts,
         {title,content:text}
        ]
       }
       :r
     )
    }));

    setRevisionStream('');

   }while(all&&!signal.aborted);

  }finally{

   setRevisionStream('');
  }
 }

 function exportRevision(c:Course,id:string){

  const r=c.revisions?.find(x=>x.id===id);

  if(!r)return;

  const content=[
   '# '+c.title,
   '## '+r.title,
   ...r.parts.map(p=>
    '### '+p.title+'\n\n'+p.content
   )
  ].join('\n\n');

  const blob=new Blob(
   [content],
   {type:'text/markdown;charset=utf-8'}
  );

  const url=URL.createObjectURL(blob);

  const a=document.createElement('a');

  a.href=url;

  a.download=(
   c.title+'-'+r.format
  ).replace(/[^a-zA-Z0-9_-]/g,'_')+'.md';

  a.click();

  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function stop(){autoRef.current=false;setAuto(false);abort.current?.abort()}
 async function build(id:string,signal:AbortSignal){
  let c=get(id);
  if(!c.roots.length){setBusy('Extracting syllabus topics…');const r=await json<{title:string;roots:string[]}>('roots',{syllabus:c.syllabus},signal);patch(id,x=>({...x,title:r.title,roots:r.roots.map(text=>({id:uid(),text,expanded:false}))}));}
  c=get(id);
  for(const root of c.roots.filter(r=>!r.expanded)){
   setBusy(`Expanding ${root.text}…`);const r=await json<{concepts:Omit<Concept,'id'|'rootId'>[]}>('expand',{root:root.text,syllabus:clip(c.syllabus,3000),depth:c.depth,prior:c.prior,reference:refExcerpt(c,root.text)},signal);
   const list=r.concepts.map(x=>({...x,id:uid(),rootId:root.id}));
   if(c.depth==='extensive'||c.depth==='research'){setBusy(`Exploring deeper dimensions of ${root.text}…`);const more=await json<{concepts:Omit<Concept,'id'|'rootId'>[]}>('deepen',{syllabus:clip(c.syllabus,2500),concept:{title:root.text,description:'Original syllabus root'},existing:list.map(n=>({title:n.title,objectives:n.objectives})),depth:c.depth},signal);for(const item of more.concepts){const same=list.find(n=>normalize(n.title)===normalize(item.title));if(same){same.objectives=Array.from(new Set([...same.objectives,...item.objectives]));}else list.push({...item,scope:item.scope==='explicit'?'implicit':item.scope,id:uid(),rootId:root.id});}}
   if(!list.some(x=>x.scope==='explicit'&&normalize(x.title)===normalize(root.text)))list.unshift({id:uid(),rootId:root.id,title:root.text,description:'Original syllabus topic',scope:'explicit',objectives:[`Explain the core meaning and scope of ${root.text}`]});
   patch(id,x=>({...x,concepts:[...x.concepts,...list],roots:x.roots.map(r=>r.id===root.id?{...r,expanded:true}:r)}));
  }
  c=get(id);
  if(c.stage==='expanding'||c.stage==='organizing'){

   patch(id,x=>({...x,stage:'organizing'}));
   setBusy('Building curriculum locally...');

   signal.throwIfAborted();

   const sorted:Concept[]=[];
   const edges:Edge[]=[];
   const visited=new Set<string>();

   for(const root of c.roots){

    const group=c.concepts.filter(
     n=>n.rootId===root.id
    );

    const anchor=
     group.find(n=>
      n.scope==='explicit'&&
      normalize(n.title)===normalize(root.text)
     )||
     group.find(n=>n.scope==='explicit')||
     group[0];

    for(const concept of group){

     if(!visited.has(concept.id)){
      sorted.push(concept);
      visited.add(concept.id);
     }

     if(anchor&&concept.id!==anchor.id){
      edges.push({
       source:anchor.id,
       target:concept.id,
       kind:'part of',
       explanation:
        concept.title+' belongs to the syllabus topic '+root.text
      });
     }
    }
   }

   for(const concept of c.concepts){
    if(!visited.has(concept.id)){
     sorted.push(concept);
     visited.add(concept.id);
    }
   }

   const previous=new Map(
    c.lessons.map(l=>[
     JSON.stringify([l.conceptId,l.objective]),
     l
    ])
   );

   const lessons=objectives(sorted).map(l=>
    previous.get(
     JSON.stringify([l.conceptId,l.objective])
    )||l
   );

   const ids=new Set(sorted.map(n=>n.id));

   const combinedEdges=[
    ...c.edges.filter(e=>
     ids.has(e.source)&&ids.has(e.target)
    ),
    ...edges
   ];

   const uniqueEdges=Array.from(
    new Map(
     combinedEdges.map(e=>[
      JSON.stringify([e.source,e.target,e.kind]),
      e
     ])
    ).values()
   );

   patch(id,x=>({
    ...x,
    concepts:sorted,
    edges:uniqueEdges,
    lessons,
    stage:'fusion'
   }));

   console.log(
    '[ark] Local curriculum organized:',
    sorted.length,
    'concepts,',
    lessons.length,
    'objectives'
   );

  }
  try{
   await fuse(id,signal);
  }catch(e){
   if(signal.aborted)throw e;

   console.warn('[ark] Fusion deferred:',e);

   setError(
    'Course is ready. Knowledge fusion could not finish. '+
    'Use Refresh fusion in Knowledge Universe to retry.'
   );
  }

  patch(id,x=>({...x,stage:'ready'}));
  setView('learn');
 }
 async function fuse(id:string,signal:AbortSignal){const c=get(id);const old=stateRef.current.courses.filter(x=>x.id!==id&&x.stage==='ready').flatMap(x=>x.concepts.map(n=>({key:conceptKey(x.id,n.id),title:n.title,description:n.description,course:x.title})));if(!old.length)return;
  const all:Link[]=[];for(let i=0;i<c.concepts.length;i+=5){const fresh=c.concepts.slice(i,i+5).map(n=>({key:conceptKey(c.id,n.id),title:n.title,description:n.description,course:c.title}));const words=new Set(fresh.flatMap(n=>normalize(n.title+' '+n.description).split(' ').filter(t=>t.length>4)));const candidates=old.map(n=>({n,score:normalize(n.title+' '+n.description).split(' ').filter(t=>words.has(t)).length})).sort((a,b)=>b.score-a.score).slice(0,15).map(x=>x.n);setBusy(`Connecting knowledge ${i+1}–${Math.min(i+5,c.concepts.length)}…`);const r=await json<{links:Link[]}>('fusion',{new:fresh,existing:candidates},signal);const a=new Set(fresh.map(n=>n.key)),b=new Set(candidates.map(n=>n.key));all.push(...r.links.filter(l=>a.has(l.a)&&b.has(l.b)));}
  update(s=>({...s,links:[...s.links.filter(l=>!l.a.startsWith(id+':')&&!l.b.startsWith(id+':')),...Array.from(new Map(all.map(l=>[l.a+'|'+l.b+'|'+l.kind,l])).values())]}));
 }
 function create(){if(!syllabus.trim()){setError('Paste a syllabus first.');return}if(syllabus.length>30000){setError('Split syllabi longer than 30,000 characters.');return}const id=uid();const c:Course={id,title:'New course',syllabus,reference,roots:[],concepts:[],edges:[],lessons:[],messages:[],method,depth,prior,mode,stage:'expanding',created:Date.now()};update(s=>({...s,courses:[...s.courses,c],active:id}));setSyllabus('');setReference('');setAttachmentNames('');void task('Creating course…',signal=>build(id,signal))}
 async function deliver(
  id:string,
  op:'teach'|'chat'|'revise',
  signal:AbortSignal,
  question='',
  target?:string,
  groupLimit=1
 ){

  const c=get(id);

  let lesson=target
   ?c.lessons.find(l=>l.id===target)
   :c.lessons.find(l=>!l.done);

  if(op==='teach'&&!lesson)return;

  if(op==='teach'&&lesson&&!lesson.done){

   const owner=c.lessons.find(l=>
    !l.done&&l.draftText&&
    l.draftIds?.includes(lesson!.id)
   );

   if(owner)lesson=owner;
  }

  const concept=c.concepts.find(
   n=>n.id===lesson?.conceptId
  );

  let group:Lesson[]=lesson?[lesson]:[];

  if(op==='teach'&&lesson&&!lesson.done){

   if(lesson.draftText&&lesson.draftIds?.length){

    const previous=lesson.draftIds
     .map(lid=>c.lessons.find(l=>l.id===lid))
     .filter((l):l is Lesson=>
      !!l&&!l.done&&l.conceptId===lesson!.conceptId
     );

    if(previous.length)group=previous;

   }else{

    const index=c.lessons.findIndex(
     l=>l.id===lesson!.id
    );

    group=[];

    for(let i=index;
        i<c.lessons.length&&group.length<groupLimit;
        i++){

     const l=c.lessons[i];

     if(l.conceptId!==lesson.conceptId||
        l.done||
        (l.draftText&&l.id!==lesson.id))
      break;

     group.push(l);
    }

    if(!group.length)group=[lesson];
   }
  }

  const ids=group.map(l=>l.id);

  const objective=group.length>1
   ?group.map((l,i)=>
      `${i+1}. ${l.objective}`
    ).join('\n')
   :lesson?.objective;

  const connected=concept
   ?stateRef.current.links
    .filter(l=>
     [l.a,l.b].includes(conceptKey(id,concept.id))
    )
    .map(l=>{

     const other=l.a===conceptKey(id,concept.id)
      ?l.b:l.a;

     const [cid,nid]=other.split(':');

     const otherCourse=stateRef.current.courses
      .find(x=>x.id===cid);

     return {
      relationship:l.kind,
      explanation:clip(l.explanation,250),
      concept:otherCourse?.concepts
       .find(n=>n.id===nid)?.title,
      previouslyCovered:otherCourse
       ?covered(otherCourse,nid):false
     };
    }).slice(0,4)
   :[];

  const history=c.messages
   .filter(m=>
    m.lessonId===lesson?.id||
    m.lessonIds?.includes(lesson?.id||'')||
    (!m.lessonId&&m.conceptId===concept?.id)
   )
   .slice(-3)
   .map(m=>({
    role:m.role,
    content:clip(m.content,800)
   }));

  const payload={
   course:c.title,
   syllabus:clip(c.syllabus,1500),
   concept:concept?{
    id:concept.id,
    title:concept.title,
    description:clip(concept.description,700)
   }:undefined,
   objective,
   groupedObjectives:group.map(l=>({
    id:l.id,
    objective:l.objective
   })),
   method:c.method,
   depth:c.depth,
   prior:c.prior,
   mode:c.mode,
   question,
   connected,
   reference:clip(
    refExcerpt(c,concept?.title||question),
    1000
   ),
   history,
   remainingObjectives:c.lessons
    .filter(l=>!l.done&&!ids.includes(l.id))
    .slice(0,3)
    .map(l=>l.objective)
  };

  const label=op==='teach'
   ?`Learning: ${concept?.title||lesson?.objective} (${group.length} objective${group.length===1?'':'s'})`
   :question||'Revision';

  setBusy(label);
  setStream('');

  if(op!=='teach'){

   patch(id,x=>({
    ...x,
    messages:[...x.messages,{
     role:'user',
     content:label,
     conceptId:concept?.id,
     lessonId:lesson?.id
    }]
   }));

  }else if(lesson){

   setReading(lesson.id);
  }

  let text=op==='teach'&&!lesson?.done
   ?lesson?.draftText||''
   :'';

  let completed=false;
  let lastSave=0;

  function checkpoint(){

   if(op!=='teach'||!lesson||lesson.done||!text.trim())
    return;

   patch(id,x=>({
    ...x,
    lessons:x.lessons.map(l=>
     l.id===lesson!.id
      ?{
        ...l,
        draftText:text,
        draftIds:ids
       }
      :l
    )
   }));

   lastSave=Date.now();
  }

  try{

   setStream(text);

   for(let part=0;part<4;part++){

    signal.throwIfAborted();

    const continuation=!!text.trim();

    setBusy(
     continuation
      ?label+' - continuing'
      :label
    );

    const requestPayload={
     ...payload,

     history:continuation
      ?[]
      :payload.history,

     reference:continuation
      ?''
      :payload.reference,

     question:continuation
      ?question+
       '\nResume the same investigation. '+
       'Do not restart or repeat the existing explanation. '+
       'Complete every remaining listed objective. '+
       'Previous response beginning:\n'+text.slice(0,500)+
       '\nPrevious response ending:\n'+text.slice(-1800)
      :question,

     continuation
    };

    const res=await call(op,requestPayload,signal);

    if(!res.body)throw Error('Empty response');

    const reader=res.body.getReader();
    const decoder=new TextDecoder();

    let buf='';
    let done=false;
    let limited=false;
    let partText='';

    try{

     while(true){

      signal.throwIfAborted();

      const chunk=await reader.read();

      if(chunk.done)break;

      buf+=decoder.decode(
       chunk.value,{stream:true}
      );

      const lines=buf.split('\n');
      buf=lines.pop()||'';

      for(const line of lines){

       if(!line.trim())continue;

       const j=JSON.parse(line);

       if(j.text){

        partText+=j.text;
        text+=j.text;

        setStream(text);

        if(Date.now()-lastSave>1500)
         checkpoint();
       }

       if(j.error){

        if(/output limit|finish_reason.*length/i.test(j.error)){
         limited=true;
         break;
        }

        throw Error(j.error);
       }

       if(j.done)done=true;
      }

      if(limited){
       await reader.cancel().catch(()=>{});
       break;
      }
     }

    }finally{
     reader.releaseLock();
    }

    signal.throwIfAborted();

    checkpoint();

    if(done&&!limited&&partText.trim()){
     completed=true;
     break;
    }

    if(limited&&partText.trim()){

     text+='\n\n';
     checkpoint();

     continue;
    }

    throw Error(
     'Lesson interrupted. Saved content can be resumed.'
    );
   }

   if(!completed){
    throw Error(
     'Investigation reached its continuation limit. '+
     'Click Learn this or Continue to resume.'
    );
   }

   patch(id,x=>({

    ...x,

    messages:[...x.messages,{
     role:'assistant',
     content:text,
     conceptId:concept?.id,
     lessonId:lesson?.id,
     lessonIds:ids
    }],

    lessons:op==='teach'
     ?x.lessons.map(l=>
       ids.includes(l.id)
        ?{
          ...l,
          done:true,
          draftText:undefined,
          draftIds:undefined
         }
        :l
      )
     :x.lessons

   }));

  }catch(e){

   checkpoint();

   if(op!=='teach'&&text.trim()){

    patch(id,x=>({
     ...x,
     messages:[...x.messages,{
      role:'assistant',
      content:text+'\n\n*Interrupted response.*',
      conceptId:concept?.id,
      lessonId:lesson?.id
     }]
    }));

   }

   throw e;

  }finally{
   setStream('');
  }
 }
 function startLesson(id:string,target?:string,loop=false){
  if(abort.current)return;

  const c=get(id);
  const initial=target
   ?c.lessons.find(l=>l.id===target)
   :c.lessons.find(l=>!l.done);

  if(!initial)return;

  const rootId=c.concepts.find(
   n=>n.id===initial.conceptId
  )?.rootId;

  const limit=loop
   ?autoLimit==='all'||autoLimit==='unit'
    ?Infinity
    :Number(autoLimit)||3
   :1;

  setView('learn');
  setReading(initial.id);
  autoRef.current=loop;
  setAuto(loop);

  void task('Teaching...',async signal=>{
   let count=0;
   let current:Lesson|undefined=initial;

   while(current&&!signal.aborted){

    setReading(current.id);

    const before=get(id).lessons
     .filter(l=>l.done).length;

    const batch=Math.max(
     1,
     Math.min(
      Number(groupSize)||1,
      loop?limit-count:3
     )
    );

    await deliver(
     id,'teach',signal,'',current.id,batch
    );

    const after=get(id).lessons
     .filter(l=>l.done).length;

    count+=Math.max(1,after-before);

    if(!loop||!autoRef.current||count>=limit)
     break;

    current=get(id).lessons.find(l=>
     !l.done&&(
      autoLimit!=='unit'||
      get(id).concepts.find(
       n=>n.id===l.conceptId
      )?.rootId===rootId
     )
    );
   }
  });
 }

 function send(){
  const c=stateRef.current.courses.find(
   c=>c.id===stateRef.current.active
  );

  const q=draft.trim();

  if(!c||!q||abort.current)return;

  setDraft('');

  if(/^continue[.!]?$/i.test(q)){
   startLesson(c.id);
   return;
  }

  const target=c.lessons.find(
   l=>l.id===reading
  )?.id;

  void task('Thinking...',s=>
   deliver(c.id,'chat',s,q,target)
  );
 }
 function deepen(c:Course,n:Concept){void task('Expanding concept…',async signal=>{const r=await json<{concepts:Omit<Concept,'id'|'rootId'>[]}>('deepen',{syllabus:clip(c.syllabus,2000),concept:n,existing:c.concepts.map(x=>x.title),depth:c.depth},signal);const list=r.concepts.map(x=>({...x,scope:x.scope==='explicit'?'implicit' as const:x.scope,id:uid(),rootId:n.rootId}));patch(c.id,x=>({...x,concepts:[...x.concepts,...list],lessons:[...x.lessons,...objectives(list)],edges:[...x.edges,...list.map(y=>({source:n.id,target:y.id,kind:'extends',explanation:'Additional exploration of this concept'}))]}));await fuse(c.id,signal)})}
 function download(){const blob=new Blob([JSON.stringify(stateRef.current,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ark-knowledge.json';a.click();URL.revokeObjectURL(url)}
 async function importData(f:File){try{const s=JSON.parse(await f.text()) as State;if(!Array.isArray(s.courses)||!Array.isArray(s.links)||!s.courses.every(c=>typeof c.id==='string'&&Array.isArray(c.concepts)&&Array.isArray(c.lessons)&&Array.isArray(c.messages)&&Array.isArray(c.roots)&&Array.isArray(c.edges)))throw Error('Not a valid ark backup');update(old=>({...old,courses:[...new Map([...old.courses,...s.courses].map(c=>[c.id,c])).values()],links:[...new Map([...old.links,...s.links].map(l=>[l.a+'|'+l.b+'|'+l.kind,l])).values()]}))}catch(e){setError(String(e))}}
 const course=state.courses.find(c=>c.id===state.active);
 const next=course?.lessons.find(l=>!l.done);
 const activeLesson=course?.lessons.find(l=>l.id===reading)||next||course?.lessons[0];
 const activeIndex=course?.lessons.findIndex(l=>l.id===activeLesson?.id)??-1;
 const node=course?.concepts.find(n=>n.id===activeLesson?.conceptId);
 const visibleMessages=course?.messages.filter(m=>
  historyMode==='all'||
  (m.lessonIds?.length
   ?m.lessonIds.includes(activeLesson?.id||'')
   :m.lessonId
    ?m.lessonId===activeLesson?.id
    :m.conceptId===node?.id)
 )||[];
 const graph=useMemo(()=>{const universe=view==='universe';const courses=universe?state.courses.filter(c=>c.stage==='ready'):course?[course]:[];const nodes:Node[]=[],edges:FlowEdge[]=[];const positions=new Map<string,number>();let row=0;for(const c of courses){const roots=new Map(c.roots.map((r,i)=>[r.id,i]));const counts=new Map<string,number>();for(const n of c.concepts){const index=counts.get(n.rootId)||0;counts.set(n.rootId,index+1);const key=conceptKey(c.id,n.id);if(!showAll&&!covered(c,n.id))continue;const x=(roots.get(n.rootId)||0)*260,y=row+index*105;const ls=c.lessons.filter(l=>l.conceptId===n.id);const done=ls.filter(l=>l.done).length;nodes.push({id:key,position:{x,y},data:{label:`${n.title}\n${done}/${ls.length} objectives${universe?' · '+c.title:''}`},className:`graph-node ${covered(c,n.id)?'complete':done?'partial':n.scope==='supplementary'?'extra':'pending'}`,style:{width:225,whiteSpace:'pre-line'},selected:selected===key});positions.set(key,1)}
 for(const e of c.edges){const source=conceptKey(c.id,e.source),target=conceptKey(c.id,e.target);if(graphMode==='tree'&&!['part of','extends','prerequisite'].includes(e.kind))continue;edges.push({id:`${source}|${target}|${e.kind}`,source,target,label:e.kind,data:{explanation:e.explanation},style:{stroke:'#68768c'},labelStyle:{fontSize:9}})}
 if(graphMode==='tree'){for(const r of c.roots){const ns=c.concepts.filter(n=>n.rootId===r.id);const first=ns.find(n=>n.scope==='explicit')||ns[0];if(first)for(const n of ns)if(n.id!==first.id)edges.push({id:`tree-${first.id}-${n.id}`,source:conceptKey(c.id,first.id),target:conceptKey(c.id,n.id),label:'part of',data:{explanation:r.text}})}}row+=Math.max(1,...counts.values())*105+160;}
 if(universe)for(const l of state.links)edges.push({id:`fusion-${l.a}|${l.b}|${l.kind}`,source:l.a,target:l.b,label:l.kind,animated:true,style:{stroke:'#38cbb0',strokeWidth:2},labelStyle:{fontSize:10},data:{explanation:l.explanation}});
 const visibleEdges=edges.filter(e=>positions.has(e.source)&&positions.has(e.target));
 if(!universe)return {nodes,edges:visibleEdges};
 // Equivalent concepts share a representative in the universe only; course records stay intact.
 const parent=new Map(nodes.map(n=>[n.id,n.id]));const find=(id:string):string=>{const p=parent.get(id);if(!p||p===id)return id;const root=find(p);parent.set(id,root);return root};
 for(const l of state.links){if(l.kind==='equivalent'&&parent.has(l.a)&&parent.has(l.b)){const a=find(l.a),b=find(l.b);if(a!==b)parent.set(b,a)}}
 const groups=new Map<string,Node[]>();for(const n of nodes){const id=find(n.id);groups.set(id,[...(groups.get(id)||[]),n])}
 const merged=Array.from(groups.entries()).map(([id,members])=>{const n=members[0];if(members.length===1)return n;const all=members.every(m=>m.className?.includes('complete'));return {...n,id,className:'graph-node '+(all?'complete':'partial'),data:{...n.data,label:String(n.data.label).split('\n')[0]+'\nShared · '+members.length+' course records'},selected:members.some(m=>m.id===selected)}});
 const remapped=visibleEdges.map(e=>({...e,source:find(e.source),target:find(e.target)})).filter(e=>e.source!==e.target);
 return {nodes:merged,edges:Array.from(new Map(remapped.map(e=>[e.source+'|'+e.target+'|'+String(e.label),e])).values())};},[state,course,view,showAll,graphMode,selected]);
 const graphRelations=useMemo(()=>
  Array.from(new Set(
   graph.edges.map(e=>String(e.label||'related'))
  )).sort(),
 [graph.edges]);

 const graphV2=useMemo(()=>{

  const universe=view==='universe';

  const records=universe
   ?state.courses.filter(c=>c.stage==='ready')
   :course?[course]:[];

  const metadata=new Map<
   string,
   {
    title:string;
    description:string;
    cluster:string;
    clusterTitle:string;
    courseTitle:string;
    scope:string;
   }
  >();

  for(const c of records){

   for(const n of c.concepts){

    const root=c.roots.find(r=>r.id===n.rootId);

    metadata.set(conceptKey(c.id,n.id),{
     title:n.title,
     description:n.description,
     cluster:universe
      ?c.id
      :c.id+'|'+n.rootId,
     clusterTitle:universe
      ?c.title
      :root?.text||'Additional concepts',
     courseTitle:c.title,
     scope:n.scope
    });
   }
  }

  const fusionEndpoints=new Set(
   state.links.flatMap(l=>[l.a,l.b])
  );

  const sharedIds=new Set(
   graph.nodes
    .filter(n=>
     String(n.data.label).includes('Shared')||
     fusionEndpoints.has(n.id)
    )
    .map(n=>n.id)
  );

  let nodes=graph.nodes.filter(n=>{

   const complete=n.className?.includes('complete');
   const partial=n.className?.includes('partial');

   if(coverageFilter==='covered'&&!complete)
    return false;

   if(coverageFilter==='remaining'&&complete)
    return false;

   if(coverageFilter==='partial'&&!partial)
    return false;

   if(universe&&sharedOnly&&!sharedIds.has(n.id))
    return false;

   return true;
  });

  const query=normalize(graphSearch);

  let edges=graph.edges.filter(e=>
   relationshipFilter==='all'||
   String(e.label)===relationshipFilter
  );

  if(query){

   nodes=nodes.filter(n=>{

    const m=metadata.get(n.id);

    return normalize(
     String(n.data.label)+' '+
     (m?.description||'')+' '+
     (m?.clusterTitle||'')+' '+
     (m?.courseTitle||'')
    ).includes(query);
   });
  }

  const selectedNode=graph.nodes.find(
   n=>n.id===selected||n.selected
  );

  const focusId=selectedNode?.id||selected;

  if(focusGraph&&focusId){

   const visible=new Set<string>([focusId]);

   for(let i=0;i<Number(focusDepth);i++){

    const frontier=new Set(visible);

    for(const e of edges){

     if(frontier.has(e.source))
      visible.add(e.target);

     if(frontier.has(e.target))
      visible.add(e.source);
    }
   }

   nodes=nodes.filter(n=>visible.has(n.id));
  }

  const ids=new Set(nodes.map(n=>n.id));

  edges=edges.filter(e=>
   ids.has(e.source)&&ids.has(e.target)
  );

  const groups=new Map<string,Node[]>();

  for(const n of nodes){

   const m=metadata.get(n.id);
   const key=m?.cluster||'other';

   groups.set(key,[
    ...(groups.get(key)||[]),n
   ]);
  }

  const useClusters=
   clusterMode&&!focusGraph&&!query;

  const outputNodes:Node[]=[];
  const mapping=new Map<string,string>();
  const clusterLabels=new Map<string,string>();

  let clusterIndex=0;

  for(const [key,members] of groups){

   const title=
    metadata.get(members[0].id)?.clusterTitle||
    'Additional concepts';

   const collapsed=
    useClusters&&
    !expandedClusters.includes(key);

   const col=clusterIndex%3;
   const row=Math.floor(clusterIndex/3);

   const completed=members.filter(n=>
    n.className?.includes('complete')
   ).length;

   if(collapsed){

    const clusterId='cluster::'+key;

    clusterLabels.set(clusterId,title);

    outputNodes.push({
     id:clusterId,
     position:{
      x:col*330,
      y:row*170
     },
     data:{
      label:
       title+'\n'+
       members.length+' concepts\n'+
       completed+' delivered'
     },
     className:
      'graph-node cluster-node '+
      (completed===members.length
       ?'complete'
       :completed?'partial':'pending'),
     style:{
      width:285,
      whiteSpace:'pre-line'
     }
    });

    for(const n of members)
     mapping.set(n.id,clusterId);

   }else{

    const columns=Math.max(
     1,
     Math.ceil(Math.sqrt(members.length))
    );

    members.forEach((n,i)=>{

     const active=n.id===focusId;

     outputNodes.push({
      ...n,
      position:{
       x:(i%columns)*285,
       y:Math.floor(i/columns)*145
      },
      style:{
       ...n.style,
       width:245,
       opacity:
        focusGraph&&!active?.92:1
      }
     });

     mapping.set(n.id,n.id);
    });
   }

   clusterIndex++;
  }

  // Pack groups vertically to avoid overlapping
  // expanded and collapsed knowledge regions.

  if(useClusters){

   let offset=0;

   for(const [key,members] of groups){

    const clusterId='cluster::'+key;

    const groupNodes=outputNodes.filter(n=>
     n.id===clusterId||
     members.some(m=>m.id===n.id)
    );

    const minY=Math.min(
     0,...groupNodes.map(n=>n.position.y)
    );

    groupNodes.forEach(n=>{
     n.position={
      x:n.id===clusterId?0:n.position.x,
      y:n.position.y-minY+offset
     };
    });

    offset=Math.max(
     offset,
     ...groupNodes.map(n=>n.position.y)
    )+170;
   }

  }else{

   const columns=Math.max(
    1,
    Math.ceil(Math.sqrt(outputNodes.length))
   );

   outputNodes.forEach((n,i)=>{
    n.position={
     x:(i%columns)*285,
     y:Math.floor(i/columns)*145
    };
   });
  }

  const outputEdges:FlowEdge[]=[];
  const aggregates=new Map<string,FlowEdge>();

  for(const e of edges){

   const source=mapping.get(e.source);
   const target=mapping.get(e.target);

   if(!source||!target||source===target)
    continue;

   const active=
    e.source===focusId||
    e.target===focusId;

   const aggregated=
    source!==e.source||
    target!==e.target;

   if(!aggregated){

    outputEdges.push({
     ...e,
     style:{
      ...e.style,
      stroke:active?'#14b8a6':
       e.style?.stroke||'#68768c',
      strokeWidth:active?3:1.3
     }
    });

    continue;
   }

   const key=source+'|'+target;

   const previous=aggregates.get(key);

   if(previous){

    const count=Number(
     previous.data?.count||1
    )+1;

    previous.data={
     ...previous.data,
     count
    };

    previous.label=count+' connections';

   }else{

    aggregates.set(key,{
     id:'aggregate::'+key,
     source,target,
     label:'1 connection',
     data:{
      count:1,
      explanation:
       'Expand the knowledge regions to explore their individual relationships.'
     },
     style:{
      stroke:'#64748b',
      strokeWidth:1.5
     }
    });
   }
  }

  outputEdges.push(...aggregates.values());

  return {
   nodes:outputNodes,
   edges:outputEdges,
   concepts:nodes.length,
   groups:groups.size,
   clusterLabels
  };

 },[
  graph,state,course,view,
  graphSearch,clusterMode,expandedClusters,
  focusGraph,focusDepth,selected,
  relationshipFilter,coverageFilter,
  sharedOnly
 ]);

 function toggleCluster(id:string){

  const key=id.slice('cluster::'.length);

  setExpandedClusters(old=>
   old.includes(key)
    ?old.filter(x=>x!==key)
    :[...old,key]
  );

  setSelectedEdge('');
  setFitVersion(v=>v+1);
 }

 function resetGraph(){

  setGraphSearch('');
  setFocusGraph(false);
  setFocusDepth('1');
  setRelationshipFilter('all');
  setCoverageFilter('all');
  setShowAll(true);
  setSharedOnly(false);
  setExpandedClusters([]);
  setClusterMode(true);
  setSelectedEdge('');
  setFitVersion(v=>v+1);
 }
 const [scid,snid]=selected.split(':');const selectedCourse=state.courses.find(c=>c.id===scid),selectedConcept=selectedCourse?.concepts.find(n=>n.id===snid);const selectedLessons=selectedCourse?.lessons.filter(l=>l.conceptId===snid)||[];
 if(!ready)return <main className="loading">ark · opening your knowledge universe</main>;
 return <div className="shell"><header><button className="brand" onClick={()=>setView('courses')}>ark<span>.</span></button><nav>{(['courses','learn','map','universe','revision'] as View[]).map(v=><button key={v} className={view===v?'active':''} onClick={()=>{setView(v);setSelectedEdge('')}}>{({courses:'Courses',learn:'Learn',map:'Course map',universe:'Universe',revision:'Revision'})[v]}</button>)}</nav><div className="header-actions"><button onClick={()=>update(s=>({...s,theme:s.theme==='dark'?'light':'dark'}))}>{state.theme==='dark'?'☀':'☾'}</button><button onClick={()=>setSettings(!settings)}>Settings</button></div></header>
 {settings&&<section className="settings panel"><h3>Settings</h3><label>Groq API key (session only)</label><input type="password" value={key} onChange={e=>setKey(e.target.value)} placeholder="gsk_… (or use a configured server key)" autoComplete="off"/><label>Model override (optional)</label><input value={model} onChange={e=>setModel(e.target.value)} placeholder="Server default"/><small>Requests send the required syllabus and lesson context to the AI provider. Keys are not stored in IndexedDB.</small><button onClick={()=>setSettings(false)}>Done</button></section>}
 {(error||busy)&&<div className="notice" role="status">{error&&<span className="error">{error}</span>}{busy&&<><span>{auto?'Auto · ':''}{busy}</span><button onClick={stop}>Stop</button></>}{error&&!busy&&<button onClick={()=>setError('')}>Dismiss</button>}</div>}
 {view==='courses'&&<main className="courses"><div className="hero"><div className="eyebrow">YOUR KNOWLEDGE, CONNECTED</div><h1>What will you learn next?</h1><p>Start with a syllabus. ark builds the curriculum, teaches it your way, and connects it to everything you've explored.</p></div><div className="course-grid"><section className="panel create"><h2>New course</h2><textarea value={syllabus} onChange={e=>setSyllabus(e.target.value)} placeholder="Paste your syllabus here…" rows={9}/><label className="attachment">Optional study material · PDF, PPTX, TXT<input type="file" accept=".pdf,.pptx,.txt,.md" multiple disabled={!!busy} onChange={async e=>{const files=Array.from(e.target.files||[]);await task('Reading attachments…',async()=>{for(const f of files){const t=await readAttachment(f);setReference(old=>old+'\n'+t.slice(0,150000));setAttachmentNames(old=>old+(old?', ':'')+f.name)}})}}/></label>{attachmentNames&&<small>{attachmentNames} <button onClick={()=>{setReference('');setAttachmentNames('')}}>Remove</button></small>}<div className="formgrid"><label>Pedagogy<select value={method} onChange={e=>setMethod(e.target.value as Method)}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Depth<select value={depth} onChange={e=>setDepth(e.target.value)}><option>essential</option><option>standard</option><option>extensive</option><option>research</option></select></label><label>Prior knowledge<select value={prior} onChange={e=>setPrior(e.target.value)}><option>zero</option><option>basic</option><option>advanced</option></select></label><label>Interaction<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="automatic">Answer yourself</option><option value="interactive">Practice prompts</option></select></label></div><button className="primary" disabled={!!busy} onClick={create}>Generate course ↗</button></section><section><div className="sectionhead"><h2>Your courses</h2><div><button disabled={!!busy} onClick={download}>Export</button><button disabled={!!busy} onClick={()=>importRef.current?.click()}>Import</button><input ref={importRef} type="file" accept=".json" hidden onChange={e=>{if(e.target.files?.[0])void importData(e.target.files[0]);e.target.value=''}}/></div></div>{!state.courses.length&&<div className="panel muted">Your courses will appear here.</div>}{state.courses.map(c=><article className="panel coursecard" key={c.id}><h3>{c.title}</h3><p>{c.concepts.length} concepts · {c.lessons.filter(l=>l.done).length}/{c.lessons.length} objectives</p><progress max={100} value={progress(c)}/><div className="actions"><button disabled={!!busy} onClick={()=>{update(s=>({...s,active:c.id}));if(c.stage==='ready')setView('learn');else void task('Resuming course…',s=>build(c.id,s))}}>{c.stage==='ready'?'Open course':'Resume generation'}</button><button disabled={!!busy} onClick={()=>{if(confirm('Delete this course and its connections?'))update(s=>({...s,courses:s.courses.filter(x=>x.id!==c.id),active:s.active===c.id?'':s.active,links:s.links.filter(l=>!l.a.startsWith(c.id+':')&&!l.b.startsWith(c.id+':'))}))}}>Delete</button></div></article>)}</section></div></main>}
 {view==='learn'&&(course?
 <main className="learning ark-v2">

  <aside className="sidebar">

   <div className="eyebrow">CURRENT COURSE</div>
   <h2>{course.title}</h2>

   <progress max={100} value={progress(course)}/>
   <small>
    {course.lessons.filter(l=>l.done).length}/{course.lessons.length} objectives delivered
   </small>

   <input
    className="concept-search"
    placeholder="Search concepts or objectives..."
    value={search}
    onChange={e=>setSearch(e.target.value)}
   />

   <select
    disabled={!!busy}
    value={course.method}
    onChange={e=>patch(course.id,c=>({
     ...c,method:e.target.value as Method
    }))}
   >
    {Object.entries(labels).map(([k,v])=>
     <option key={k} value={k}>{v}</option>
    )}
   </select>

   <select
    disabled={!!busy}
    value={course.mode}
    onChange={e=>patch(course.id,c=>({
     ...c,mode:e.target.value as Course['mode']
    }))}
   >
    <option value="automatic">Answer yourself</option>
    <option value="interactive">Practice prompts</option>
   </select>

   <div className="conceptlist syllabus-tree">

    {course.roots.map((root,index)=>{

     const concepts=course.concepts.filter(n=>
      n.rootId===root.id
     );

     const ids=new Set(concepts.map(n=>n.id));

     const lessons=course.lessons.filter(l=>
      ids.has(l.conceptId)
     );

     const done=lessons.filter(l=>l.done).length;

     const matching=concepts.filter(n=>
      normalize(n.title+' '+root.text+' '+n.objectives.join(' '))
       .includes(normalize(search))
     );

     if(!matching.length)return null;

     const closed=collapsed.includes(root.id)&&!search;

     return <div key={root.id} className="syllabus-unit">

      <button className="unit-toggle" onClick={()=>
       setCollapsed(old=>old.includes(root.id)
        ?old.filter(x=>x!==root.id)
        :[...old,root.id]
       )
      }>
       <span>{closed?'+':'-'}</span>
       <span>Unit {index+1}: {root.text}</span>
       <small>{done}/{lessons.length}</small>
      </button>

      <progress max={Math.max(1,lessons.length)} value={done}/>

      {!closed&&matching.map(n=>
       <div key={n.id} className="syllabus-concept">

        <div className="concept-heading">
         {covered(course,n.id)?'✓':'○'} {n.title}
        </div>

        {course.lessons.filter(l=>
         l.conceptId===n.id
        ).map(l=>
         <button
          key={l.id}
          disabled={!!busy}
          className={'objective-link '+(
           activeLesson?.id===l.id?'current':''
          )}
          onClick={()=>setReading(l.id)}
         >
          <span>{l.done?'✓':'○'}</span>
          <span>{l.objective}</span>
         </button>
        )}

       </div>
      )}

     </div>;

    })}

   </div>

  </aside>

  <section className="chat">

   <div className="chathead">

    <div className="eyebrow">
     {labels[course.method]} / {course.depth}
    </div>

    <h2>{node?.title||'Course complete'}</h2>

    <small>
     Investigation {Math.max(0,activeIndex+1)}
     {' of '}{course.lessons.length}
     {activeLesson?.done?' / Delivered':''}
    </small>

    <p>{activeLesson?.objective||'Select a concept to revisit.'}</p>

    <div className="investigation-nav">

     <button
      disabled={!!busy||activeIndex<=0}
      onClick={()=>setReading(
       course.lessons[activeIndex-1].id
      )}
     >
      Previous
     </button>

     <button
      disabled={!!busy||!next}
      onClick={()=>next&&setReading(next.id)}
     >
      Jump to next incomplete
     </button>

     <button
      disabled={!!busy||activeIndex<0||activeIndex>=course.lessons.length-1}
      onClick={()=>setReading(
       course.lessons[activeIndex+1].id
      )}
     >
      Next
     </button>

    </div>

   </div>

   <div className="history-switch">

    <button
     className={historyMode==='investigation'?'primary':''}
     onClick={()=>setHistoryMode('investigation')}
    >
     This investigation
    </button>

    <button
     className={historyMode==='all'?'primary':''}
     onClick={()=>setHistoryMode('all')}
    >
     Entire course
    </button>

   </div>

   <div className="messages">

    {!visibleMessages.length&&!stream&&
     !course.lessons.some(l=>
      l.draftText&&
      (l.id===activeLesson?.id||
       l.draftIds?.includes(activeLesson?.id||''))
     )&&
     <div className="welcome">

      <h2>Ready to explore?</h2>

      <p>{activeLesson?.objective}</p>

      <p>
       Start this investigation or choose another
       objective from the syllabus explorer.
      </p>

     </div>
    }

    {visibleMessages.map((m,i)=>
     <article key={i} className={'message '+m.role}>

      <div className="eyebrow">
       {m.role==='assistant'?'ark':'You'}
      </div>

      {md(m.content)}

     </article>
    )}

    {!stream&&course.lessons.find(l=>
      l.draftText&&
      (l.id===activeLesson?.id||
       l.draftIds?.includes(activeLesson?.id||''))
     )?.draftText&&
     <article className="message assistant">

      <div className="eyebrow">
       Saved incomplete investigation
      </div>

      {md(course.lessons.find(l=>
       l.draftText&&
       (l.id===activeLesson?.id||
        l.draftIds?.includes(activeLesson?.id||''))
      )?.draftText||'')}

      <p>
       Click Learn this to resume this investigation.
      </p>

     </article>
    }

    {stream&&
     <article className="message assistant">

      <div className="eyebrow">ark / generating</div>

      {md(stream)}

     </article>
    }

    <div ref={bottom}/>

   </div>

   <div className="composer">

    <div className="actions">

     <button
      className="primary"
      disabled={!!busy||!activeLesson||course.stage!=='ready'}
      onClick={()=>startLesson(course.id,activeLesson?.id)}
     >
      {activeLesson?.done?'Reteach':'Learn this'}
     </button>

     <button
      disabled={!!busy||!next||course.stage!=='ready'}
      onClick={()=>startLesson(course.id)}
     >
      Continue
     </button>

     <button
      disabled={!!busy}
      onClick={()=>void task('Revision...',s=>
       deliver(course.id,'revise',s,
        'Revise this concept with examples, comparisons and questions.',
        activeLesson?.id
       )
      )}
     >
      Revise
     </button>

     <button
      disabled={!!busy||!node}
      onClick={()=>node&&deepen(course,node)}
     >
      Go deeper
     </button>

    </div>

    <div className="auto-session">

    <label>Objectives per investigation</label>

    <select
     disabled={!!busy}
     value={groupSize}
     onChange={e=>setGroupSize(e.target.value)}
    >
     <option value="1">1 - Individual objective</option>
     <option value="2">2 - Balanced grouping</option>
     <option value="3">3 - Extended investigation</option>
    </select>

   </div>

   <div className="auto-session">

     <label>Auto Learn session</label>

     <select
      disabled={!!busy}
      value={autoLimit}
      onChange={e=>setAutoLimit(e.target.value)}
     >
      <option value="1">1 objective</option>
      <option value="3">3 objectives</option>
      <option value="5">5 objectives</option>
      <option value="10">10 objectives</option>
      <option value="unit">Complete next pending unit</option>
      <option value="all">Entire remaining course</option>
     </select>

     <button
      disabled={!!busy||!next||course.stage!=='ready'}
      onClick={()=>startLesson(course.id,undefined,true)}
     >
      Auto learn
     </button>

    </div>

    <form onSubmit={e=>{e.preventDefault();send()}}>

     <textarea
      rows={2}
      value={draft}
      onChange={e=>setDraft(e.target.value)}
      placeholder="Ask ark about this investigation..."
     />

     <button
      className="primary"
      disabled={!!busy||!draft.trim()}
     >
      Send
     </button>

    </form>

   </div>

  </section>

 </main>:<main className="emptyview">
  Create or open a course first.
 </main>)}
 {view==='revision'&&
  <main className="revision-page">

   <div className="hero">

    <div className="eyebrow">EXAM PREPARATION</div>

    <h1>Revise what matters.</h1>

    <p>
     Turn your curriculum into targeted revision
     material without changing learning progress.
    </p>

   </div>

   {!course?

    <section className="panel">

     <h2>Open a course first</h2>

     <button onClick={()=>setView('courses')}>
      Browse courses
     </button>

    </section>

   :<div className="revision-grid">

    <aside className="panel revision-sidebar">

     <h2>{course.title}</h2>

     <small>
      {course.lessons.filter(l=>l.done).length}
      /{course.lessons.length} objectives delivered
     </small>

     <label>

      Revision format

      <select
       disabled={!!busy}
       value={revisionFormat}
       onChange={e=>setRevisionFormat(
        e.target.value as RevisionFormat
       )}
      >

       {Object.entries(revisionFormats).map(([k,v])=>

        <option key={k} value={k}>
         {v}
        </option>

       )}

      </select>

     </label>

     <label>

      Coverage scope

      <select
       disabled={!!busy}
       value={revisionScope}
       onChange={e=>{
        setRevisionScope(e.target.value);
        setRevisionTarget('');
       }}
      >

       <option value="covered">
        Delivered objectives
       </option>

       <option value="all">
        Entire syllabus
       </option>

       <option value="unit">
        Selected unit
       </option>

       <option value="concept">
        Selected concept
       </option>

      </select>

     </label>

     {revisionScope==='unit'&&

      <select
       disabled={!!busy}
       value={revisionTarget}
       onChange={e=>setRevisionTarget(e.target.value)}
      >

       <option value="">Choose a unit</option>

       {course.roots.map(r=>
        <option key={r.id} value={r.id}>
         {r.text}
        </option>
       )}

      </select>

     }

     {revisionScope==='concept'&&

      <select
       disabled={!!busy}
       value={revisionTarget}
       onChange={e=>setRevisionTarget(e.target.value)}
      >

       <option value="">Choose a concept</option>

       {course.concepts.map(n=>
        <option key={n.id} value={n.id}>
         {n.title}
        </option>
       )}

      </select>

     }

     <div className="revision-summary">

      <strong>
       {revisionObjectives(course).length}
       {' objectives selected'}
      </strong>

      <small>
       {Math.ceil(
        revisionObjectives(course).length/3
       )} planned batches
      </small>

     </div>

     <button
      className="primary"
      disabled={
       !!busy||
       course.stage!=='ready'||
       !revisionObjectives(course).length
      }
      onClick={()=>createRevision(course)}
     >
      Generate revision
     </button>

     <h3>Saved revision sessions</h3>

     {!(course.revisions||[]).length&&

      <small>No revision sessions yet.</small>

     }

     {(course.revisions||[]).map(r=>

      <button
       key={r.id}
       disabled={!!busy}
       className={
        'revision-session '+(
         revisionSelected===r.id?'current':''
        )
       }
       onClick={()=>setRevisionSelected(r.id)}
      >

       <strong>{r.title}</strong>

       <small>
        {r.cursor}/{r.objectives.length}
        {' objectives processed'}
       </small>

      </button>

     )}

    </aside>

    <section className="panel revision-output">

     {(()=>{

      const r=course.revisions?.find(
       x=>x.id===revisionSelected
      )||course.revisions?.[0];

      if(!r)return <div className="welcome">

       <h2>Choose a revision format</h2>

       <p>
        Create formula sheets, comparisons,
        worked numericals and exam question banks.
       </p>

      </div>;

      return <>

       <div className="revision-heading">

        <h2>{r.title}</h2>

        <progress
         max={Math.max(1,r.objectives.length)}
         value={r.cursor}
        />

        <small>
         {r.cursor} of {r.objectives.length}
         {' objectives processed'}
        </small>

        <div className="actions">

         <button
          disabled={!!busy||
           r.cursor>=r.objectives.length}
          className="primary"
          onClick={()=>void task(
           'Preparing next revision batch...',
           signal=>generateRevision(
            course.id,r.id,signal,false
           )
          )}
         >
          Generate next batch
         </button>

         <button
          disabled={!!busy||
           r.cursor>=r.objectives.length}
          onClick={()=>void task(
           'Preparing remaining revision...',
           signal=>generateRevision(
            course.id,r.id,signal,true
           )
          )}
         >
          Generate remaining
         </button>

         <button
          disabled={!r.parts.length}
          onClick={()=>exportRevision(course,r.id)}
         >
          Export Markdown
         </button>

         <button
          disabled={!!busy}
          onClick={()=>{

           if(!window.confirm(
            'Delete this revision session?'
           ))return;

           patch(course.id,x=>({
            ...x,

            revisions:x.revisions?.filter(
             item=>item.id!==r.id
            )
           }));

           setRevisionSelected('');
          }}
         >
          Delete revision
         </button>

        </div>

       </div>

       {r.parts.map((p,i)=>

        <article
         key={i}
         className="message assistant revision-part"
        >

         <div className="eyebrow">
          PART {i+1} / {p.title}
         </div>

         {md(p.content)}

        </article>

       )}

       {revisionStream&&

        <article className="message assistant revision-part">

         <div className="eyebrow">
          GENERATING REVISION
         </div>

         {md(revisionStream)}

        </article>

       }

       {!r.parts.length&&!revisionStream&&

        <p>
         Generate a batch to begin this revision session.
        </p>

       }

       {r.cursor>=r.objectives.length&&

        <div className="revision-finished">

         Revision session complete.
         Your course progress is unchanged.

        </div>

       }

      </>;

     })()}

    </section>

   </div>}

  </main>
 }
 {(view==='map'||view==='universe')&&<main className="graphpage"><div className="graphhead"><div><div className="eyebrow">{view==='universe'?'CROSS-DISCIPLINARY KNOWLEDGE':'CURRICULUM'}</div><h2>{view==='universe'?'Knowledge universe':course?.title||'Course map'}</h2><small>{graphV2.concepts} concepts · {graphV2.edges.length} visible connections · green = delivered</small></div><div className="actions"><button onClick={()=>{setCoverageFilter("all");setShowAll(!showAll);setFitVersion(v=>v+1)}}>{showAll?'All concepts':'Covered only'}</button><button onClick={()=>setGraphMode(graphMode==='tree'?'network':'tree')}>{graphMode==='tree'?'Tree':'Network'}</button>{view==='universe'&&course&&<button disabled={!!busy||course.stage!=='ready'} onClick={()=>void task('Updating fusion…',s=>fuse(course.id,s))}>Refresh fusion</button>}</div></div> <div className="graph-toolbar">

  <input
   placeholder="Search knowledge..."
   value={graphSearch}
   onChange={e=>{
    setGraphSearch(e.target.value);
    setSelectedEdge('');
    setFitVersion(v=>v+1);
   }}
  />

  <select
   value={coverageFilter}
   onChange={e=>{
    setShowAll(true);
    setCoverageFilter(e.target.value);
    setFitVersion(v=>v+1);
   }}
  >
   <option value="all">All progress</option>
   <option value="covered">Delivered</option>
   <option value="remaining">Remaining</option>
   <option value="partial">Partially delivered</option>
  </select>

  <select
   value={relationshipFilter}
   onChange={e=>{
    setRelationshipFilter(e.target.value);
    setSelectedEdge('');
    setFitVersion(v=>v+1);
   }}
  >
   <option value="all">All relationships</option>
   {graphRelations.map(r=>
    <option key={r} value={r}>{r}</option>
   )}
  </select>

  <button
   className={clusterMode?'primary':''}
   onClick={()=>{
    setClusterMode(!clusterMode);
    setFocusGraph(false);
    setFitVersion(v=>v+1);
   }}
  >
   {clusterMode?'Clustered':'Expanded'}
  </button>

  <button
   disabled={!selectedConcept}
   className={focusGraph?'primary':''}
   onClick={()=>{
    setFocusGraph(!focusGraph);
    setGraphSearch('');
    setFitVersion(v=>v+1);
   }}
  >
   {focusGraph?'Exit focus':'Focus concept'}
  </button>

  {focusGraph&&
   <select
    value={focusDepth}
    onChange={e=>{
     setFocusDepth(e.target.value);
     setFitVersion(v=>v+1);
    }}
   >
    <option value="1">Direct neighbours</option>
    <option value="2">Two-hop network</option>
    <option value="3">Three-hop network</option>
   </select>
  }

  {view==='universe'&&
   <button
    className={sharedOnly?'primary':''}
    onClick={()=>{
     setSharedOnly(!sharedOnly);
     setFitVersion(v=>v+1);
    }}
   >
    Cross-course concepts
   </button>
  }

  <button onClick={()=>setFitVersion(v=>v+1)}>
   Fit graph
  </button>

  <button onClick={resetGraph}>
   Reset
  </button>

 </div>

 <div className="graph-legend">
  <span><i className="legend-dot delivered"/>Delivered</span>
  <span><i className="legend-dot partial"/>Partial</span>
  <span><i className="legend-dot pending"/>Not delivered</span>
  <span><i className="legend-dot supplementary"/>Supplementary</span>
  <span>
   {clusterMode&&!focusGraph&&!graphSearch
    ?'Click a cluster to expand it'
    :'Click a concept to explore'}
  </span>
 </div>

 <div className="graphbody"><div className="graphcanvas" key={view+state.active+graphMode+fitVersion}><ReactFlow nodes={graphV2.nodes} edges={graphV2.edges} nodesDraggable={false} nodesConnectable={false} fitView minZoom={0.05} maxZoom={2} onNodeClick={(_,n)=>{
 if(n.id.startsWith('cluster::')){
  toggleCluster(n.id);
  return;
 }
 setSelected(n.id);
 setSelectedEdge('');
}} onEdgeClick={(_,e)=>setSelectedEdge(e.id)}><Background gap={22}/><Controls/><MiniMap pannable zoomable nodeColor={n=>n.className?.includes('complete')?'#34d399':'#64748b'}/></ReactFlow></div><aside className="graphdetail panel">{selectedEdge?<><h3>Connection</h3><p>{String(graphV2.edges.find(e=>e.id===selectedEdge)?.data?.explanation||'')}</p>{selectedEdge.startsWith('fusion-')&&<button disabled={!!busy} onClick={()=>{update(s=>({...s,links:s.links.filter(l=>`fusion-${l.a}|${l.b}|${l.kind}`!==selectedEdge)}));setSelectedEdge('')}}>Unlink</button>}</>:selectedConcept&&selectedCourse?<><div className="eyebrow">{selectedConcept.scope}</div><h2>{selectedConcept.title}</h2><p>{selectedConcept.description}</p><small>{selectedCourse.title}</small>{selectedLessons.map(l=><div className="objective" key={l.id}><span>{l.done?'✓':'○'}</span><button disabled={!!busy||selectedCourse.stage!=='ready'} onClick={()=>{update(s=>({...s,active:selectedCourse.id}));startLesson(selectedCourse.id,l.id)}}>{l.objective}</button></div>)}<button disabled={!!busy} onClick={()=>deepen(selectedCourse,selectedConcept)}>Expand concept</button><button disabled={!!busy} onClick={()=>{update(s=>({...s,active:selectedCourse.id}));setView('learn');void task('Connecting disciplines…',s=>deliver(selectedCourse.id,'chat',s,`Explore interdisciplinary connections for ${selectedConcept.title}`,selectedLessons[0]?.id))}}>Explore connections</button> <h3>Explore this concept</h3>

 <button onClick={()=>{
  setFocusGraph(true);
  setGraphSearch('');
  setFitVersion(v=>v+1);
 }}>
  Show concept neighbourhood
 </button>

 {view==='universe'&&
  <button onClick={()=>{
   update(s=>({...s,active:selectedCourse.id}));
   setFocusGraph(false);
   setSharedOnly(false);
   setGraphSearch('');
   setExpandedClusters([]);
   setView('map');
   setFitVersion(v=>v+1);
  }}>
   Open original course map
  </button>
 }

 <h3>Related concepts</h3>

 {selectedCourse.edges
  .filter(e=>
   e.source===snid||e.target===snid
  )
  .map((e,i)=>{

   const other=e.source===snid
    ?e.target:e.source;

   return <button
    key={'local-'+i}
    onClick={()=>{
     setSelected(conceptKey(
      selectedCourse.id,other
     ));
     setSelectedEdge('');
     setClusterMode(false);
     setGraphSearch('');
     setFitVersion(v=>v+1);
    }}
   >
    {selectedCourse.concepts.find(
     n=>n.id===other
    )?.title||other}
    {' / '}{e.kind}
   </button>;
  })
 }{state.links.filter(l=>l.a===selected||l.b===selected).map(l=>{const other=l.a===selected?l.b:l.a;const [cid,nid]=other.split(':');return <div key={other+l.kind} className="actions"><button onClick={()=>setSelected(other)}>{state.courses.find(c=>c.id===cid)?.concepts.find(n=>n.id===nid)?.title||other} · {l.kind}</button><button disabled={!!busy} onClick={()=>update(s=>({...s,links:s.links.filter(v=>!(v.a===l.a&&v.b===l.b&&v.kind===l.kind))}))}>Unlink</button></div>})}</>:<><h3>Explore your knowledge</h3><p>Select a concept to view its objectives, learn it, or discover related ideas. Select an edge to understand the relationship.</p></>}</aside></div></main>}
 </div>
}
export default App;




