import {NextResponse} from 'next/server';
import {requestSchema,run,teach} from '../../../lib/engine';

export const runtime='nodejs';
export const maxDuration=60;

export async function POST(req:Request){

 const requestId=crypto.randomUUID().slice(0,8);

 const timeout=AbortSignal.timeout(50000);

 const signal=AbortSignal.any([
  req.signal,
  timeout
 ]);

 try{

  const contentType=req.headers.get('content-type')||'';

  if(!contentType.includes('application/json')){
   return NextResponse.json(
    {error:'Expected application/json.'},
    {status:415}
   );
  }

  const declaredLength=Number(
   req.headers.get('content-length')||0
  );

  if(declaredLength>750000){
   return NextResponse.json(
    {error:'Request too large.'},
    {status:413}
   );
  }

  const raw=await req.text();

  if(new TextEncoder().encode(raw).length>750000){
   return NextResponse.json(
    {error:'Request too large. Reduce reference excerpts.'},
    {status:413}
   );
  }

  let body:unknown;

  try{
   body=JSON.parse(raw);
  }catch{
   return NextResponse.json(
    {error:'Invalid JSON request.'},
    {status:400}
   );
  }

  const parsed=requestSchema.safeParse(body);

  if(!parsed.success){
   return NextResponse.json(
    {error:'Invalid agent request.'},
    {status:400}
   );
  }

  const r=parsed.data;

  // Public deployments require a user-supplied key.
  if(
   process.env.VERCEL==='1'&&
   !r.key?.trim()
  ){
   return NextResponse.json(
    {error:'Enter your own Groq API key in Settings.'},
    {status:401}
   );
  }

  console.log(
   '[ark]',requestId,'started',r.op
  );

  if(['teach','chat','revise'].includes(r.op)){

   const stream=await teach(r,signal);

   return new Response(stream,{
    headers:{
     'Content-Type':'application/x-ndjson; charset=utf-8',
     'Cache-Control':'no-store, no-transform',
     'X-Accel-Buffering':'no',
     'X-Content-Type-Options':'nosniff',
     'X-Request-ID':requestId
    }
   });

  }

  const result=await run(r,signal);

  console.log(
   '[ark]',requestId,'completed',r.op
  );

  return NextResponse.json(result,{
   headers:{
    'Cache-Control':'no-store',
    'X-Request-ID':requestId
   }
  });

 }catch(e){

  const message=e instanceof Error
   ?e.message
   :'Agent failed';

  let status=502;

  if(timeout.aborted){
   status=504;
  }else if(req.signal.aborted){
   status=499;
  }else if(/Groq 429/i.test(message)){
   status=429;
  }else if(/Groq 413|safe token budget/i.test(message)){
   status=413;
  }else if(/Groq 401|Enter a Groq API key/i.test(message)){
   status=401;
  }else if(/Groq 403/i.test(message)){
   status=403;
  }else if(/Groq 400/i.test(message)){
   status=400;
  }else if(/Groq 503|Groq 502/i.test(message)){
   status=503;
  }

  const safeMessage=message.replace(
   /gsk_[A-Za-z0-9_-]+/g,
   '[redacted]'
  ).slice(0,1200);

  console.warn(
   '[ark]',requestId,'failed',status
  );

  return NextResponse.json({
   error:timeout.aborted
    ?'Agent request timed out. Retry to resume.'
    :safeMessage,
   requestId
  },{
   status,
   headers:{'Cache-Control':'no-store'}
  });

 }
}