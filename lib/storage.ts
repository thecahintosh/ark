import {openDB} from 'idb';
import type {Method} from './pedagogies';
export type Concept={id:string;title:string;description:string;scope:'explicit'|'implicit'|'supplementary';rootId:string;objectives:string[]};
export type Edge={source:string;target:string;kind:string;explanation:string};
export type Root={id:string;text:string;expanded:boolean};
export type Message={role:'user'|'assistant';content:string;conceptId?:string;lessonId?:string;lessonIds?:string[]};
export type Lesson={id:string;conceptId:string;objective:string;done:boolean;draftText?:string;draftIds?:string[]};
export type RevisionSession={
 id:string;
 title:string;
 format:string;
 scope:string;
 objectives:string[];
 cursor:number;
 parts:{title:string;content:string}[];
 created:number;
};
export type Course={revisions?:RevisionSession[];id:string;title:string;syllabus:string;reference:string;roots:Root[];concepts:Concept[];edges:Edge[];lessons:Lesson[];messages:Message[];method:Method;depth:string;prior:string;mode:'automatic'|'interactive';stage:'expanding'|'organizing'|'fusion'|'ready';created:number};
export type Link={a:string;b:string;kind:string;explanation:string};
export type State={courses:Course[];links:Link[];active:string;theme:'dark'|'light'};
export const empty:State={courses:[],links:[],active:'',theme:'dark'};
const db=()=>openDB('ark-learning',1,{upgrade(d){d.createObjectStore('state')}});
export async function load():Promise<State>{return (await (await db()).get('state','main'))||empty}
export async function save(s:State){await (await db()).put('state',s,'main')}
export const uid=()=>crypto.randomUUID();
export const conceptKey=(course:string,concept:string)=>`${course}:${concept}`;
export function covered(c:Course,id:string){const l=c.lessons.filter(x=>x.conceptId===id);return l.length>0&&l.every(x=>x.done)}
export function progress(c:Course){return c.lessons.length?Math.round(c.lessons.filter(l=>l.done).length/c.lessons.length*100):0}
export async function readAttachment(file:File):Promise<string>{
 if(file.size>15*1024*1024)throw Error('Maximum attachment size is 15 MB.');
 if(/\.pdf$/i.test(file.name)){
  const pdfjs=await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
  const doc=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;const pages:string[]=[];
  try{for(let p=1;p<=doc.numPages;p++){const text=await (await doc.getPage(p)).getTextContent();pages.push(`[${file.name}, page ${p}]\n`+text.items.map(i=>'str'in i?i.str:'').join(' '));}}finally{await doc.destroy()}
  return pages.join('\n');
 }
 if(/\.pptx$/i.test(file.name)){
  const JSZip=(await import('jszip')).default;const z=await JSZip.loadAsync(file);const paths=Object.keys(z.files).filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a,b)=>Number(a.match(/(\d+)\.xml/)![1])-Number(b.match(/(\d+)\.xml/)![1]));
  const out=[];for(const p of paths){const doc=new DOMParser().parseFromString(await z.file(p)!.async('text'),'application/xml');out.push(`[${file.name}, slide ${p.match(/(\d+)\.xml/)![1]}]\n`+Array.from(doc.getElementsByTagNameNS('*','t')).map(e=>e.textContent).join(' '))}return out.join('\n');
 }
 if(/\.(txt|md)$/i.test(file.name))return `[${file.name}]\n`+await file.text();
 throw Error('Supported attachments: PDF, PPTX, TXT, MD.');
}
