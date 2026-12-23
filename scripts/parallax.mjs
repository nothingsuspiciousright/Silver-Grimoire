import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const MODEL='parallax-fixture';
const GREETING='Ви положил синюю тетрадь на стол.';
const QUESTION='Какого цвета тетрадь Ви?';
const ANSWER='Тетрадь синяя.';
const MAX=2*1024*1024;
const reports=new Map();
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const error=(res,status,message)=>json(res,status,{error:{message,type:'invalid_request_error'}});
const content=m=>typeof m?.content==='string'?m.content.trim():null;
// Allow preset example dialogue around the two neutral fixture turns.
function fixtureDetails(messages){
 let greetingCount=0,questionCount=0,wrongRoleCount=0,greetingAt=-1,questionAt=-1;
 for(const [i,m] of messages.entries()){
  for(const line of (content(m)??'').split(/\r\n|\n|\r/)){
   const t=line.trim();
   if(t===GREETING){if(m.role==='assistant'){greetingCount++;if(greetingAt<0)greetingAt=i}else wrongRoleCount++}
   if(t===QUESTION){if(m.role==='user'){questionCount++;if(questionAt<0)questionAt=i}else wrongRoleCount++}
  }
 }
 return {greetingCount,questionCount,wrongRoleCount,ordered:greetingAt>=0&&questionAt>greetingAt};
}
function fixtureHistory(messages){return fixtureDetails(messages).ordered}

function createServer(quiet=false){return http.createServer(async(req,res)=>{
 const match=/^\/(silly|starlight)\/v1\/(models|chat\/completions)$/.exec((req.url||'').split('?')[0]);
 if(req.method==='GET'&&req.url==='/report')return json(res,200,Object.fromEntries(reports));
 if(!match)return error(res,404,'Unknown local test route');
 const [,client,route]=match;
 if(route==='models'&&req.method==='GET')return json(res,200,{object:'list',data:[{id:MODEL,object:'model',owned_by:'local-fixture'}]});
 if(route!=='chat/completions'||req.method!=='POST')return error(res,405,'Method not supported');
 try{
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>MAX){error(res,413,'Test body too large');return}chunks.push(chunk)}
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))}catch{return error(res,400,'Invalid UTF-8 or JSON')}
  const messages=Array.isArray(body?.messages)?body.messages:[];
   const checks={jsonContentType:/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''),model:body?.model===MODEL,validMessages:Array.isArray(body?.messages)&&messages.every(m=>m&&['system','user','assistant','developer'].includes(m.role)&&typeof m.content==='string'),fixtureHistory:fixtureHistory(messages),streamFlag:typeof body?.stream==='boolean'};
  const pass=Object.values(checks).every(Boolean);
  const fixture=fixtureDetails(messages);
  const report={version:2,pass,checks,fixture,fixtureIntegrity:fixture.ordered&&fixture.greetingCount===1&&fixture.questionCount===1&&fixture.wrongRoleCount===0,responseMode:body?.stream===true?'SSE':body?.stream===false?'JSON':'invalid'};reports.set(client,report);
  if(!quiet)console.log(client.toUpperCase(),JSON.stringify(report));
  if(!pass)return error(res,422,'Neutral fixture turns missing or invalid request; inspect /report');
  const base={id:'parallax-local',created:0,model:MODEL};
  if(body.stream){res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store'});const send=choices=>res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices})+'\n\n');send([{index:0,delta:{role:'assistant',content:'Тетрадь '},finish_reason:null}]);send([{index:0,delta:{content:'синяя.'},finish_reason:null}]);send([{index:0,delta:{},finish_reason:'stop'}]);if(body.stream_options?.include_usage)res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[],usage:{prompt_tokens:20,completion_tokens:4,total_tokens:24}})+'\n\n');res.end('data: [DONE]\n\n');}
  else json(res,200,{...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:ANSWER},finish_reason:'stop'}],usage:{prompt_tokens:20,completion_tokens:4,total_tokens:24}});
 }catch{if(!res.headersSent)error(res,400,'Local test request failed');else res.end()}
})}

async function selfTest(){
 const server=createServer(true);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const body={model:MODEL,messages:[{role:'system',content:'Answer in Russian.'},{role:'assistant',content:GREETING},{role:'user',content:QUESTION}]};
 try{
  const models=await (await fetch(base+'/silly/v1/models')).json();assert.equal(models.data[0].id,MODEL);
  const send=(client,payload)=>fetch(base+'/'+client+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const a=await send('silly',{...body,stream:false});assert.equal(a.status,200);assert.equal((await a.json()).choices[0].message.content,ANSWER);
  const b=await send('starlight',{...body,stream:true,stream_options:{include_usage:true}});assert.equal(b.status,200);const wire=await b.text();assert.match(wire,/data: \[DONE\]/);assert.match(wire,/Тетрадь /);assert.match(wire,/синяя\./);assert.match(wire,/total_tokens/);
  const r=await (await fetch(base+'/report')).json();assert.equal(r.silly.pass,true);assert.equal(r.starlight.pass,true);
  const expanded=[{role:'system',content:'Neutral test instructions.'},{role:'user',content:'Example question'},{role:'assistant',content:'Example answer'},{role:'assistant',content:'Earlier line.\n'+GREETING},{role:'user',content:QUESTION},{role:'system',content:'Neutral closing instruction.'}];
  const c=await send('silly',{...body,stream:false,messages:expanded});assert.equal(c.status,200);assert.equal((await c.json()).choices[0].message.content,ANSWER);
  assert.deepEqual(fixtureDetails(expanded),{greetingCount:1,questionCount:1,wrongRoleCount:0,ordered:true});
  assert.deepEqual(fixtureDetails([{role:'assistant',content:GREETING+'\r'+GREETING},{role:'user',content:QUESTION}]),{greetingCount:2,questionCount:1,wrongRoleCount:0,ordered:true});
  assert.equal(fixtureDetails([{role:'system',content:GREETING},{role:'user',content:QUESTION}]).wrongRoleCount,1);
  assert.equal(fixtureDetails([{role:'assistant',content:GREETING.replace('синюю','красную')},{role:'user',content:QUESTION}]).ordered,false);
  assert.equal(fixtureDetails([{role:'assistant',content:'  '+GREETING+'  '},{role:'user',content:'\r\n'+QUESTION+'\r\n'}]).ordered,true);
  const reversed=await send('starlight',{...body,stream:false,messages:[{role:'user',content:QUESTION},{role:'assistant',content:GREETING}]});assert.equal(reversed.status,422);
  const bad=await send('silly',{...body,stream:false,messages:[{role:'user',content:'Not the fixture'}]});assert.equal(bad.status,422);assert.equal((await (await fetch(base+'/report')).json()).silly.pass,false);
  console.log('Parallax self-test: PASS (model discovery, JSON, SSE, report, additional preset turns, neutral text integrity, duplicate and role detection, order and fixture rejection)');
 }finally{await new Promise(resolve=>server.close(resolve))}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.includes('--self-test'))await selfTest();
 else {const port=Number(process.env.PARALLAX_PORT||8787);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PARALLAX_PORT');const server=createServer();server.on('error',e=>{console.error(e.message);process.exitCode=1});server.listen(port,'127.0.0.1',()=>{console.log('Parallax ready: http://127.0.0.1:'+port);console.log('Silly: /silly/v1 | Starlight: /starlight/v1 | Report: /report');console.log('Local fixture only. No upstream calls or payload logs.');});}
}
