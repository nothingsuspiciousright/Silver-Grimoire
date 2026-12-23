// Release acceptance laboratory. The story and gold assertions are synthetic,
// deliberately independent of the compiled output. No provider calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {projectLacunaQuestions,applyQuestionUpdates} from '../lib/lacuna.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';

const persona='Iris';
const chars=['Iris','Ronan Vale','Celia','Ada'];
const row=(i,mes)=>({mes,extra:{generation_identity:{user:persona}},_memoryRef:{id:'release-'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const env=(prose,notes=[],ops=[],recap='The investigation continued.')=>'<ru>'+prose+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
const marker=(tag,x)=>tag+' '+JSON.stringify(x);
const wp=(id,kind,text,known)=>({op:'ADD',id,kind,text,scope:'HIDDEN',known});
const profile=(text)=>marker('PROFILE',{source:'self',owner:'Ronan Vale',observer:persona,basis:'observed',facet:'appearance',aspect:'hair',text,quote:text,hidden:false,knows:[],scope:'current'});
const hiddenName='Ronan Vale privately told Iris, "My birth name is Alcyon."';
const exactWords='The tide remembers us.';
const exactSpeech='Ronan Vale privately told Iris, "'+exactWords+'"';
const privateClaim='Ronan Vale was born Alcyon.';
const firstHair='Ronan Vale has auburn hair.';
const laterHair='Ronan Vale has silver hair.';
const firstCustody='Ronan Vale privately entrusted Iris with the brass astrolabe.';
const laterCustody='Iris privately returned the brass astrolabe to Ronan Vale.';
const falseSuspicion='Celia suspected Ada had stolen the obsidian compass.';
const provenAnswer='The watchman showed Celia the signed confession: Ronan Vale stole the obsidian compass.';
const revealName='Ronan Vale disclosed his birth name Alcyon to Celia, but did not repeat the promise or mention the astrolabe.';
const people=chars.map((en,i)=>({id:'person-'+i,en,ru:['Ирис','Ронан Вейл','Селия','Ада'][i],aliases_en:[],aliases_ru:[],canonicalByUser:true}));
const refs=rs=>rs.map(r=>r._memoryRef);
const reader=rs=>async ref=>rs.find(r=>r._memoryRef.id===ref.id&&r._memoryRef.hash===ref.hash);
const settings={context:100000,output:8000};
const query='Iris asks Ronan Vale and Celia about the astrolabe, birth name Alcyon, the tide promise, and the obsidian compass.';
function rowsFixture(){
 return [
  row(0,env(hiddenName+' '+exactSpeech+'.',[marker('NOMINA',{source:'self',canonical:'Ronan Vale',variant:'Alcyon',kind:'real-name',giver:'Ronan Vale',giverRole:'speaker',quote:hiddenName,lang:'en',scope:'current',hidden:true,knows:['Ronan Vale','Iris']}),marker('ECHO',{source:'self',quote:exactWords,speaker:'Ronan Vale',addressee:'Iris',context:'private conversation beside the harbor',significance:'a shared promise',scope:'current',hidden:true,knows:['Ronan Vale','Iris']})],[wp('birth_name','knowledge',privateClaim,['Ronan Vale','Iris']),wp('harbor_promise','knowledge',exactSpeech,['Ronan Vale','Iris'])])),
  row(1,env(firstHair,[profile(firstHair)])),
  row(2,env(firstCustody,[],[wp('astrolabe','item',firstCustody,['Ronan Vale','Iris'])])),
  row(3,env('Celia watched the empty compass stand. '+falseSuspicion,['INTERIOR [BELIEF | owner: Celia | known: Celia | arc: compass-thief | change: observed]: '+falseSuspicion,'UNRESOLVED [subject: obsidian compass | thread: obsidian-compass-theft]: Who stole the obsidian compass?'])),
  row(4,env(provenAnswer,['UPDATE [subject: obsidian compass | thread: obsidian-compass-theft]: Ronan Vale stole the obsidian compass.','INTERIOR [BELIEF | owner: Celia | known: Celia | arc: compass-thief | change: withdrawn]: Celia no longer believes Ada stole the obsidian compass.'],[wp('compass_confession','knowledge',provenAnswer,['Celia','Watchman'])], 'Celia learned the true thief.')),
  row(5,env(revealName,[],[{op:'REVEAL',id:'birth_name',known:['Celia']}])),
  row(6,env(laterHair,[profile(laterHair)])),
  row(7,env(laterCustody,[],[{op:'UPDATE',id:'astrolabe',text:laterCustody}])),
  row(8,env('Iris sat by the harbor.')),
  row(9,env('The station clock struck a quarter past eight.'))
 ];
}
const candidate=(message,quote,text,rest={})=>({kind:'genesis',message,quote,text,category:'event',scope:'current',hidden:false,knows:[],...rest});
async function build(){
 const rows=rowsFixture(),refsNow=refs(rows),read=reader(rows);
 let memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,entities:people,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:true,psycheEnabled:true,psycheMotifsEnabled:true,psycheResonanceEnabled:true};
 let s=await memoryAction(memory,{type:'volume-draft',from:1,to:8},refsNow,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'# Narrative Chronicle\n\n- [m1] An introduction occurred.\n- [m2] Iris met a traveler.\n- [m4] The compass was missing.\n- [m5] The watchman testified.\n- [m7] Iris noticed a changed appearance.'},refsNow,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refsNow,read);
 const oldKey={kind:'anima',category:'object',slot:'object:brass-astrolabe:custody',hidden:true,knows:['Ronan Vale','Iris']};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:8,items:[
  candidate(1,hiddenName,privateClaim,{hidden:true,knows:['Ronan Vale','Iris']}),
  candidate(3,firstCustody,firstCustody,oldKey),
  candidate(8,laterCustody,laterCustody,oldKey),
  candidate(5,provenAnswer,provenAnswer,{hidden:true,knows:['Celia']})
 ]},refsNow,read);
 const verdict=(c)=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:c.hidden?'restricted':'public',reason:'Synthetic original scene confirms this exact claim.',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.category==='quote'?exactSpeech:c.quote}))}:{}),...(c.profileBasis?{replacement:c.text,stateProof:{message:c.message,quote:c.quote}}:{})});
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(verdict)},refsNow,read);
 const question=s.questions.find(q=>q.text?.includes('obsidian compass')||q.question?.includes('obsidian compass'));
 assert.ok(question,'Lacuna source must be indexed');
 const closed=await applyQuestionUpdates(s,[{id:question.id,status:'resolved',answer:'Ronan Vale stole the obsidian compass.',message:5,source:rows[4]._memoryRef,sourceKind:'original',quote:provenAnswer}],refsNow,read,'release-volume');
 assert.equal(closed.length,1);
 return {s,rows,question};
}
const compileScene=(s,rows,draft=query)=>compile({rows,memory:s,preset:defaultPreset(),persona:{name:persona},settings,draft});
const blocks=p=>p.messages.filter(m=>m.role==='system').map(m=>m.content);
const verified=p=>blocks(p).find(x=>x.includes('[VERIFIED MEMORY'))??'';
const psyche=p=>blocks(p).filter(x=>x.includes('SUBJECTIVE BELIEF')).join('\n');
const names=p=>blocks(p).join('\n').match(/\[NOMINA[^\]]*\][\s\S]*?\[\/NOMINA\]/)?.[0]??'';
const line=(p,needle)=>verified(p).split('\n').filter(l=>l.includes(needle));
const collected=(s,rows,id)=>replayAnima(rows).active.find(r=>r.id===id);

test('release cross-layer: one audited source history compiles the independent cells without widening knowledge',async()=>{
 const {s,rows,question}=await build();
 const p=compileScene(s,rows),w=blocks(p).join('\n');
 assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.equal(s.evidenceQuarantine.length,0,JSON.stringify(s.evidenceQuarantine.map(x=>x.audit)));
 assert.ok(s.facts.some(f=>f.category==='quote'&&f.quote===exactWords&&f.hidden));
 assert.ok(s.facts.some(f=>f.category==='secret'&&f.text.includes('Alcyon')&&f.hidden));
 assert.equal(projectLacunaQuestions(s.questions,refs(rows)).find(q=>q.id===question.id).status,'resolved');
 assert.deepEqual(collected(s,rows,'birth_name').known,['Ronan Vale','Iris','Celia']);
 assert.deepEqual(collected(s,rows,'harbor_promise').known,['Ronan Vale','Iris']);
 assert.deepEqual(collected(s,rows,'astrolabe').known,['Ronan Vale','Iris']);
 assert.equal(collected(s,rows,'astrolabe').text,laterCustody);
 assert.ok(line(p,privateClaim).every(l=>l.includes('HIDDEN')));
 assert.ok(line(p,exactWords).some(l=>l.includes('HIDDEN · KNOWS:')));
 assert.ok(!names(p).includes('Alcyon'),'private name is not an unrestricted alias');
 assert.ok(line(p,laterHair).some(l=>l.includes('PERSONAE · PLAYER VIEW')));
 assert.ok(!line(p,firstHair).some(l=>l.includes('PERSONAE · PLAYER VIEW')));
 assert.ok(line(p,laterCustody).some(l=>l.includes('HIDDEN')));
 assert.ok(!line(p,firstCustody).some(l=>l.startsWith('ANIMA')&&!l.toLowerCase().includes('historical')));
 assert.equal(p.memory.psyche.lacuna.reviewedClosures,1);
 assert.ok(w.includes('SUBJECTIVE BELIEF (not objective fact)'));
 assert.ok(psyche(p).includes('Celia'));
 assert.ok(p.trace.some(t=>t.source==='memory:world-pulse'));
});

test('release cross-layer: editing one selected disclosure does not expand audience or invalidate unrelated facts',async()=>{
 const {s,rows}=await build();
 const substitute=row(5,env('Ronan Vale remained silent.'));
 const changed=rows.map((r,i)=>i===5?{...substitute,swipes:[r.mes,substitute.mes],swipe_id:1}:r);
 const pulse=collected(s,changed,'birth_name');
 assert.deepEqual(pulse.known,['Ronan Vale','Iris']);
 assert.deepEqual(collected(s,changed,'harbor_promise').known,['Ronan Vale','Iris']);
 const p=compileScene(s,changed);
 // The affected volume must lose verified source coverage or be blocked;
 // regeneration must never preserve a superseded disclosure as fact.
 assert.ok(p.blocked||p.memory.skipped>0);
 assert.ok(!blocks(p).join('\n').includes(revealName));
 assert.ok(line(p,exactWords).every(l=>!l.includes('Celia')));
 assert.ok(s.facts.some(f=>f.category==='quote'&&f.quote===exactWords));
});

test('release cross-layer: a different World Pulse timeline must not label old reviewed state as current',async()=>{
 const {s,rows}=await build();
 const rs=[...rows,row(10,env('The alternative timeline begins.',[],[{op:'BRANCH',id:'other'}])),row(11,env('Ronan Vale never met Iris in this timeline.'))];
 const p=compileScene(s,rs),p0=compileScene(s,rows);
 assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.ok(line(p0,laterCustody).some(l=>l.includes('STATE KEY')));
 assert.equal(replayAnima(rs).active.length,0);
 assert.match(blocks(p).join('\n'),/NAMED TIMELINE · current branch: other · explicitly routed source ranges: m12/);
 // Personae already guards temporal segments, and World Pulse resets.
 assert.ok(!line(p,laterHair).some(l=>l.includes('PERSONAE · PLAYER VIEW')));
 // Old reviewed Genesis/ECHO/Nomina may be narrator-accessible historical
 // material, but must carry explicit historical/other-timeline scope.
 const old=line(p,laterCustody).filter(l=>l.includes('STATE KEY'));
 assert.ok(old.every(l=>/HISTORICAL|other.branch|NARRATIVE SCOPE: alternate/i.test(l)),
  'Old custody still asserted as current after timeline switch: '+old.join('\n'));
});

test('release cross-layer: returning to an existing named timeline restores profile and its own state',async()=>{
 const {s,rows}=await build();
 const rs=[...rows,row(10,env('An alternative timeline starts.',[],[{op:'BRANCH',id:'other'}])),row(11,env('The alternative was abandoned.')),row(12,env('The original timeline resumes.',[],[{op:'BRANCH',id:'main'}])),row(13,env('Ronan Vale returns to the harbor.'))];
 const p=compileScene(s,rs);
 assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.equal(collected(s,rs,'astrolabe').text,laterCustody);
 assert.deepEqual(collected(s,rs,'birth_name').known,['Ronan Vale','Iris','Celia']);
 assert.ok(line(p,laterHair).some(l=>l.includes('PERSONAE · PLAYER VIEW')),
  'World Pulse restored main but the existing verified Personae entry did not return.');
});

test('release cross-layer: explicit private dialogue with separate World Pulse evidence retains its exact proved recipients',async()=>{
 const {s,rows}=await build(),p=compileScene(s,rows);
 assert.ok(line(p,exactWords).some(l=>l.includes('HIDDEN · KNOWS: Ronan Vale, Iris')),
  'The exact spoken quote is present but its original, explicit readers are lost: '+line(p,exactWords).join('\n'));
});

test('release cross-layer: audited state from an alternate timeline cannot overwrite the resumed original',async()=>{
 const {s,rows}=await build();
 const altCustody='Ronan Vale privately entrusted Celia with the brass astrolabe.';
 const branchRows=[...rows,row(10,env('The independent timeline begins.',[],[{op:'BRANCH',id:'other'}])),row(11,env(altCustody,[],[wp('astrolabe','item',altCustody,['Ronan Vale','Celia'])])),row(12,env('Celia wrapped the astrolabe in cloth.')),row(13,env('The dock remained empty.'))];
 const refsNow=refs(branchRows),read=reader(branchRows);
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:12,to:12,items:[
  candidate(12,altCustody,altCustody,{kind:'anima',category:'object',slot:'object:brass-astrolabe:custody',hidden:true,knows:['Ronan Vale','Celia']})
 ]},refsNow,read);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'The authored alternative specifies the owner and audience.',confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}))},refsNow,read);
 assert.ok(s.facts.some(f=>f.text===altCustody),'Fixture must audit the independent branch state');
 const inAlt=compileScene(s,branchRows);
 assert.equal(inAlt.blocked,false,inAlt.warnings.join('; '));
 assert.equal(collected(s,branchRows,'astrolabe').text,altCustody);
 const back=[...branchRows,row(14,env('The main timeline resumes.',[],[{op:'BRANCH',id:'main'}])),row(15,env('Iris looked at the real harbor.'))];
 const p=compileScene(s,back);
 assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.equal(collected(s,back,'astrolabe').text,laterCustody);
 assert.match(blocks(p).join('\n'),/NAMED TIMELINE · current branch: main/);
 const notHistorical=l=>!/HISTORICAL|other.branch|NARRATIVE SCOPE: alternate/i.test(l);
 assert.ok(!line(p,altCustody).some(l=>l.includes('STATE KEY')&&notHistorical(l)),
 'The alternate state appears current in the original timeline: '+line(p,altCustody).join('\n'));
});

test('release cross-layer: a rejected atomic branch operation and a contradictory selected swipe cannot route current evidence',async()=>{
 const {s,rows}=await build();
 const broken=row(10,env('The clock and route remained unsettled.',[],[{op:'BRANCH',id:'other'},{op:'CLOCK',time:'invalid'}]));
 const valid=row(10,env('An alternate route begins.',[],[{op:'BRANCH',id:'other'}]));
 const mismatch={...valid,swipes:[valid.mes,broken.mes],swipe_id:1};
 for(const tentative of [broken,mismatch,{...valid,is_hidden:true}]){
  const rs=[...rows,tentative,row(11,env('Iris met Ronan Vale at the harbor.'))];
  const p=compileScene(s,rs);
  assert.equal(replayAnima(rs.filter(r=>!r.is_hidden)).branch,'main');
  assert.ok(line(p,laterCustody).some(l=>l.includes('STATE KEY')));
 }
});

test('release cross-layer: returning to a branch cannot treat an ambiguous transition row as its new reviewed state',async()=>{
 const {s,rows}=await build(),transition='Ronan Vale entrusted Ada with the brass astrolabe. The two timelines crossed.';
 const rs=[...rows,row(10,env(transition,[],[{op:'BRANCH',id:'other'}])),row(11,env('Ada waited by the harbor.')),row(12,env('The original timeline resumes.',[],[{op:'BRANCH',id:'main'}])),row(13,env('Iris meets Ronan Vale again.'))];
 const refsNow=refs(rs),read=reader(rs);
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:11,to:11,items:[candidate(11,transition,transition,{kind:'anima',category:'object',slot:'object:brass-astrolabe:custody',hidden:false,knows:[]})]},refsNow,read);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'The exact authored transition prose supports the quote.'}))},refsNow,read);
 assert.ok(s.facts.some(f=>f.text===transition));
 const p=compileScene(s,rs);
 assert.ok(!line(p,transition).some(l=>l.includes('STATE KEY')));
 assert.ok(line(p,laterCustody).some(l=>l.includes('STATE KEY')));
});

test('release cross-layer: a public ECHO marker on a restricted turn cannot acquire World Pulse holders',async()=>{
 const {collectEchoCandidates,projectEchoPrivacy}=await import('../lib/echoes.js');
 const e=marker('ECHO',{source:'self',quote:exactWords,speaker:'Ronan Vale',addressee:'Iris',context:'conversation',significance:'promise',scope:'current',hidden:false,knows:['Celia']});
 const r=row(0,env(exactSpeech,[e],[wp('secret','knowledge',exactSpeech,['Ronan Vale','Iris'])]));
 const [c]=collectEchoCandidates([{row:r,message:1}]);
 assert.ok(c.hidden);
 assert.deepEqual(c.knows,[]);
 assert.match(projectEchoPrivacy(r,r.mes),/"hidden":true,"knows":\[\]/);
});
