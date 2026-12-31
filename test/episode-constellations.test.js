import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveHandProjection,hasNumberedEpisodes} from '../lib/stable-memory.js';
import {episodeConstellations,constellationForeground} from '../lib/episode-constellations.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
const text=[
 '# Narrative Chronicle',
 '### Sunday, September 7, 1890',
 '* **E1 (Breakfast)**: Anne ate porridge. [m1–m2]',
 '* **E2 (Arithmancy Gallery)**: Anne, Sebastian and Ominis discussed the Thursday flying inspection, crosswind and broom selection. [m3–m5]',
 '* **E3 (Trophy Room)**: Anne, Sebastian and Ominis found Nero Alwater’s Gryffindor Beater shield and Bludger plaque. [m5–m8]',
 '* **E4 (Dinner)**: Anne drank tea. [m9–m10]'
].join('\n');
const source=Array.from({length:10},(_,i)=>({id:'m'+(i+1),hash:'h'+(i+1)}));
const cards=archiveHandProjection({stableConfig:{living:true}},[{v:{id:'v',title:'History',text,source},start:0,end:10}],new Map(),s=>s.length).cards;
const fact={id:'brother',index:6,f:{kind:'genesis',scope:'current',category:'world',hidden:false,knows:[],text:'Anne Alwater’s brother Nero Alwater played as a Gryffindor Beater and earned a Bludger plaque.'}};
test('a future scheduled scene retrieves a related exact episode and its source-bound fact',()=>{
 const child=cards.filter(c=>c.episodeCard);assert.equal(child.length,2);
 const first=child.find(c=>c.f.text.includes('Arithmancy Gallery')),second=child.find(c=>c.f.text.includes('Trophy Room'));
 assert(first&&second);assert.deepEqual(second.sourceRanges,[[5,8]]);
 const c=episodeConstellations(cards,[fact],{cues:['Thursday flying inspection, crosswind, broom selection']});
 assert(c.episodes.has(first.id));assert(c.episodes.has(second.id));assert(c.facts.get('brother')?.score>=3.5);
 assert(c.links.some(x=>x.from===first.id&&x.to===second.id));
 assert(c.links.some(x=>x.from===second.id&&x.to==='brother'));
 assert.equal(episodeConstellations(cards,[fact],{cues:['The unrelated sapphire necklace']}).facts.size,0);
 assert.equal(episodeConstellations(cards,[{...fact,index:9}],{cues:['Thursday flying inspection, crosswind, broom selection']}).facts.size,0);
 assert.equal(episodeConstellations(cards,[{...fact,f:{...fact.f,hidden:true}}],{cues:['Thursday flying inspection, crosswind, broom selection']}).facts.size,0);
});
test('archive episode and its whole parent are mutually exclusive inside the same budget',()=>{
 const child=cards.find(c=>c.episodeCard),parent=cards.find(c=>c.id===child.parentCard);
 const options={protectedLines:['base'],optionalRecords:[{...child,score:12},{...parent,score:11}],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length,target:10000};
 const result=balanceLivingMemory(options);
 assert.deepEqual(result.diagnostics.selectedIds,[child.id]);assert(result.diagnostics.selectedTokens<=options.target);
 const reversed=balanceLivingMemory({...options,optionalRecords:[{...child,score:11},{...parent,score:12}]});
 assert.deepEqual(reversed.diagnostics.selectedIds,[parent.id]);
});

const episode=(id,archiveGroup,index,text,sourceRanges=[[index+1,index+1]])=>({id,archiveCard:true,episodeCard:true,parentCard:archiveGroup+':section',archiveGroup,index,sourceRanges,f:{kind:'archive',category:'event',text,hidden:true,knows:[]}});
test('cross-epoch recall uses rare content plus confirmed identity, not names or dates alone',()=>{
 const seed=episode('new','epoch:new',999,'Raven examined the amber lantern, a brass compass, a silver astrolabe and the ivory telescope.');
 const old=episode('old','epoch:old',9,'Raven repaired the amber lantern, brass compass and silver astrolabe.');
 const nameOnly=episode('name-only','epoch:other',19,'Raven walked through the garden.');
 const motifOnly=episode('motif-only','epoch:other',29,'Morgan repaired the amber lantern and brass compass.');
 const entities=[{id:'raven',en:'Raven'},{id:'morgan',en:'Morgan'}];
 const result=episodeConstellations([seed,old,nameOnly,motifOnly],[],{cues:['ivory telescope'],entities});
 assert(result.episodes.has(seed.id));
 assert(result.episodes.has(old.id));
 assert(result.links.some(x=>x.from===seed.id&&x.to===old.id&&x.kind==='cross-archive-motif'));
 assert(!result.episodes.has(nameOnly.id));
 assert(!result.episodes.has(motifOnly.id));
 const ambiguous=episodeConstellations([seed,old],[],{cues:['ivory telescope'],entities:[...entities,{id:'another-raven',en:'Raven'}]});
 assert(!ambiguous.episodes.has(old.id));
});
test('large archives retain early source-linked episodes beyond former 2000 and 4000 limits',()=>{
 const decoys=Array.from({length:2100},(_,i)=>episode('decoy-'+i,'epoch:late-'+Math.floor(i/40),100+i,'The ordinary wooden table stood beside the doorway.'));
 const otherFacts=Array.from({length:4100},(_,i)=>({id:'other-'+i,index:3000+i,f:{kind:'genesis',scope:'current',category:'world',hidden:false,knows:[],text:'The ordinary wooden table stood beside the doorway.'}}));
 const first=cards.find(c=>c.episodeCard&&c.f.text.includes('Arithmancy Gallery'));
 const second=cards.find(c=>c.episodeCard&&c.f.text.includes('Trophy Room'));
 const result=episodeConstellations([...decoys,...cards],[...otherFacts,fact],{cues:['Thursday flying inspection, crosswind, broom selection']});
 assert(result.episodes.has(first.id));
 assert(result.episodes.has(second.id));
 assert(result.facts.has(fact.id));
 assert(result.episodes.size<=6);
 assert(result.links.length<=32);
 assert(!result.facts.has(otherFacts[0].id));
});

test('diversity admits a near-tied older relevant episode within the existing budget',()=>{
 const card=(id,group,index,score,body=id)=>({...episode(id,group,index,body),line:body,score,constellation:true});
 const newest=card('newest','epoch:new',999,10,'AAAAAAAAAA');
 const recent=card('recent','epoch:new',990,9,'BBBBBBBBBB');
 const distant=card('distant','epoch:old',9,8.5,'CCCCCCCCCC');
 const unrelated={...card('unrelated','epoch:other',0,8.9,'DDDDDDDDDD'),sceneEligible:false};
 const options={protectedLines:['base'],optionalRecords:[newest,recent,distant,unrelated],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length,target:26};
 const result=balanceLivingMemory(options);
 assert.deepEqual(result.diagnostics.selectedIds,['distant','newest']);
 assert.deepEqual(result.diagnostics.diversity.promotions.map(p=>p.id),['distant']);
 assert(result.diagnostics.selectedTokens<=options.target);
 assert.equal(result.diagnostics.diversity.groups.length,2);
 const weaker=balanceLivingMemory({...options,optionalRecords:[newest,recent,{...distant,score:7}]});
 assert.deepEqual(weaker.diagnostics.selectedIds,['recent','newest']);
 const oversized=balanceLivingMemory({...options,optionalRecords:[newest,recent,{...distant,line:'C'.repeat(100)}]});
 assert.deepEqual(oversized.diagnostics.selectedIds,['recent','newest']);
 const noAssociation=balanceLivingMemory({...options,optionalRecords:[newest,recent,{...distant,constellation:false}]});
 assert.deepEqual(noAssociation.diagnostics.selectedIds,['recent','newest']);
});
test('diversity never overrides temporal priority or sends parent and excerpt together',()=>{
 const card=(id,group,index,score)=>({...episode(id,group,index,id),line:'X'.repeat(10),score,constellation:true});
 const newest=card('newest','epoch:new',999,10);
 const due={...card('due','epoch:new',990,9),temporalPriority:2};
 const distant=card('distant','epoch:old',9,8.5);
 const options={protectedLines:['base'],optionalRecords:[newest,due,distant],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length,target:26};
 const result=balanceLivingMemory(options);
 assert.deepEqual(result.diagnostics.selectedIds,['due','newest']);
 assert.equal(result.diagnostics.diversity.promotions.length,0);
 const child={...newest,denseForeground:true,denseRank:1},parent={id:child.parentCard,index:1,archiveCard:true,line:'P',score:11,denseForeground:true,denseRank:2};
 const exclusive=balanceLivingMemory({...options,optionalRecords:[child,parent],target:1000});
 assert.deepEqual(exclusive.diagnostics.selectedIds,[child.id]);
});

test('bounded two-hop paths retain the exact bridge and fact endpoint without further expansion',()=>{
 const a=episode('a','epoch:one',9,'Raven examined an ivory telescope.',[[10,11]]);
 const b=episode('b','epoch:one',10,'Raven repaired an amber lantern.',[[11,12]]);
 const c=episode('c','epoch:one',11,'Raven recorded the silver compass and brass astrolabe.',[[12,13]]);
 const d=episode('d','epoch:one',12,'Raven closed the wooden cabinet.',[[13,14]]);
 const endpoint={...fact,id:'compass',index:12,f:{...fact.f,text:'The silver compass and brass astrolabe were recorded by Raven.'}};
 const result=episodeConstellations([a,b,c,d],[endpoint],{cues:['ivory telescope'],entities:[{id:'raven',en:'Raven'}]});
 assert.deepEqual(result.episodes.get('a')?.path,['a']);
 assert.deepEqual(result.episodes.get('b')?.path,['a','b']);
 assert.deepEqual(result.episodes.get('c')?.path,['a','b','c']);
 assert.equal(result.episodes.get('c')?.depth,2);
 assert(!result.episodes.has('d'));
 assert.deepEqual(result.facts.get('compass')?.path,['a','b','c','compass']);
 assert(result.episodes.get('a').score>result.episodes.get('b').score);
 assert(result.episodes.get('b').score>result.episodes.get('c').score);
});
test('coherent group competes by relevance and admits the bridge and endpoint at exact cost',()=>{
 const root={...episode('root','epoch:new',99,'root'),line:'R'.repeat(20),score:10,constellation:true,associationPath:['root']};
 const bridge={...episode('bridge','epoch:old',9,'bridge'),line:'B'.repeat(10),score:7,constellation:true,associationPath:['root','bridge']};
 const end={...fact,id:'endpoint',line:'E'.repeat(10),score:6,associationPath:['root','bridge','endpoint']};
 const decoy={...fact,id:'decoy',line:'D'.repeat(70),score:8.5};
 const options={protectedLines:['base'],optionalRecords:[root,bridge,end,decoy],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length,target:100};
 const result=balanceLivingMemory(options),d=result.diagnostics;
 assert(d.selectedIds.includes(root.id)&&d.selectedIds.includes(bridge.id)&&d.selectedIds.includes(end.id));
 assert(!d.selectedIds.includes(decoy.id));
 assert(d.constellationGroups.paths.some(p=>p.path.at(-1)===end.id&&p.complete));
 assert(d.constellationGroups.admitted.length>0);
 assert(d.constellationGroups.tokens<=d.constellationGroups.budget);
 assert(d.selectedTokens<=options.target);
 const stronger=balanceLivingMemory({...options,optionalRecords:[root,bridge,end,{...decoy,score:11}]});
 assert(stronger.diagnostics.selectedIds.includes(decoy.id));
 assert(stronger.diagnostics.selectedTokens<=options.target);
 const noRoom=balanceLivingMemory({...options,target:15,optionalRecords:[root,bridge,end]});
 assert(!noRoom.diagnostics.selectedIds.includes(bridge.id));
 assert.equal(noRoom.diagnostics.constellationGroups.admitted.length,0);
 const ineligible=balanceLivingMemory({...options,optionalRecords:[{...root,sceneEligible:false},bridge]});
 assert(!ineligible.diagnostics.selectedIds.includes(bridge.id));
 assert.equal(ineligible.diagnostics.constellationGroups.candidates,0);
});
test('group selection cannot duplicate an already admitted whole archive parent',()=>{
 const root={...episode('root','epoch:new',99,'root'),line:'R'.repeat(10),score:10,constellation:true,associationPath:['root']};
 const bridge={...episode('bridge','epoch:old',9,'bridge'),line:'B'.repeat(10),score:7,constellation:true,associationPath:['root','bridge']};
 const parent={id:root.parentCard,index:90,line:'P'.repeat(10),score:15,archiveCard:true};
 const result=balanceLivingMemory({protectedLines:['base'],optionalRecords:[parent,root,bridge],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length,target:100});
 assert(result.diagnostics.selectedIds.includes(parent.id));
 assert(result.diagnostics.selectedIds.includes(bridge.id));
 assert(!result.diagnostics.selectedIds.includes(root.id));
 assert(result.diagnostics.constellationGroups.paths.some(p=>p.complete));
});

test('editorial pointers to separately protected passages never extend episode evidence',()=>{
 const fixture=[
  '# Narrative Chronicle',
  '### Sunday, September 7, 1890 (`m1–m20`)',
  '* **E1 (Breakfast)**: Raven ate porridge. [m1–m2]',
  '* **E2 (Gallery)**: Raven discussed the flying inspection, crosswind and broom selection. [m3–m5]',
  '* **E3 (Trophy Room)**: Raven found a silver compass plaque and brass telescope award. [m5–m8] *(Protected passages from `m9–m15`, including the end of Volume 4 `[m15]`, are retained separately.)*',
  '* **E4 (Dinner)**: Raven drank tea. [m19–m20]'
 ].join('\n');
 const source=Array.from({length:20},(_,i)=>({id:'m'+(i+1),hash:'h'+(i+1)}));
 const cards=archiveHandProjection({stableConfig:{living:true}},[{v:{id:'fixture',title:'History',text:fixture,source},start:0,end:20}],new Map(),s=>s.length).cards;
 const child=cards.find(r=>r.episodeCard&&r.f.text.includes('Trophy Room'));
 assert(child);
 assert.deepEqual(child.sourceRanges,[[5,8]]);
 assert(!child.f.text.includes('retained separately'));
 assert(cards.find(r=>r.id===child.parentCard).f.text.includes('retained separately'));
 const unrelated={...fact,id:'unrelated',index:14,f:{...fact.f,text:'Raven found a silver compass plaque and brass telescope award.'}};
 const related={...unrelated,id:'related',index:6};
 const result=episodeConstellations(cards,[unrelated,related],{cues:['flying inspection, crosswind, broom selection']});
 assert(result.facts.has(related.id));assert(!result.facts.has(unrelated.id));
});
test('foreground moves complete selected chains, repeats only an exact foundation endpoint and stays bounded',()=>{
 const c=episodeConstellations(cards,[fact],{cues:['Thursday flying inspection, crosswind, broom selection']});
 const child=cards.filter(r=>r.episodeCard);
 const endpoint={...fact,line:'GENESIS · world · '+fact.f.text};
 const ordinary={id:'ordinary',line:'Unrelated ordinary record'};
 const selected=[...child,ordinary];
 const focus=constellationForeground(selected,c,[endpoint],{measure:s=>s.length,budget:24000});
 assert(focus.text.includes('[ASTRAL RESONANCE'));
 assert(focus.text.includes('Trophy Room'));assert(focus.text.includes(endpoint.line));
 assert.equal(focus.text.split(endpoint.line).length,2);
 assert.equal(focus.moved.size,2);assert(!focus.moved.has(ordinary.id));assert(!focus.moved.has(endpoint.id));
 assert(focus.paths.some(p=>p.foundationEndpoint&&p.path.at(-1)===endpoint.id));
 assert(focus.tokens<=1600);assert(!focus.text.includes(ordinary.line));
 const optional=constellationForeground([...selected,endpoint],c,[],{measure:s=>s.length,budget:24000});
 assert(optional.moved.has(endpoint.id));assert.equal(optional.text.split(endpoint.line).length,2);
 const missing=constellationForeground([child[1]],c,[endpoint],{measure:s=>s.length,budget:24000});
 assert.equal(missing.text,'');
 const tiny=constellationForeground(selected,c,[endpoint],{measure:s=>s.length,budget:100});
 assert.equal(tiny.text,'');assert.equal(tiny.moved.size,0);
 const restricted=constellationForeground(selected,c,[{...endpoint,f:{...endpoint.f,hidden:true}}],{measure:s=>s.length,budget:24000});
 assert(!restricted.text.includes(endpoint.line));
 const render=(base,selected)=>{
  const f=constellationForeground(selected,c,[endpoint],{measure:s=>s.length,budget:24000});
  return [...base,...selected.filter(r=>!f.moved.has(r.id)).map(r=>r.line),f.text].join('\n');
 };
 const result=balanceLivingMemory({protectedLines:[endpoint.line],optionalRecords:child.map(r=>({...r,score:10,constellation:true,associationPath:c.episodes.get(r.id)?.path})),render,measure:s=>s.length,target:2000});
 assert(result.diagnostics.selectedTokens<=2000);
 assert(result.content.includes('[ASTRAL RESONANCE'));
 for(const r of child)assert.equal(result.content.split(r.line).length,2);
});

test('Russian prompts reach a linked English episode with two independent clues',()=>{
 assert.equal(hasNumberedEpisodes([{text:'An ordinary archive.'}]),false);
 assert.equal(hasNumberedEpisodes([{text}]),true);
 assert.equal(hasNumberedEpisodes([{text:'# Chronicle\n-⠀**Event⠀2 (Dawn)** A quiet morning. [m2]'}]),true);
 const recall=(...cues)=>episodeConstellations(cards,[fact],{cues});
 for(const cue of ['Проверка полётов начнётся утром.', 'Перед полетом каждому выдадут метлу.', 'На занятие по полётам принесли мётлы.']){
  const match=recall(cue);
  assert.equal(match.facts.get('brother')?.path.length,3,cue);
 }
 for(const cues of [['Кладовщик взял метлу и вымел песок.'],['Будет проверка документов.'],['Полёт, полеты, полётов.'],['Полёт','полётам'],['flying','полеты']]){
  assert.equal(recall(...cues).episodes.size,0,cues.join(' '));
 }
 const secret={...fact,f:{...fact.f,hidden:true,knows:['Anne']}};
 const match=episodeConstellations(cards,[secret],{cues:['Проверка полётов']});
 assert.equal(match.episodes.size,2);assert.equal(match.facts.size,0);
});

test('independent bilingual clues distinguish rail, music, harbour and infirmary episodes',()=>{
 const scenes=[
  ['rail','The ticket was by the station exit.','Билет нашли на станции.'],
  ['music','A violin and a piano were heard.','Вечером зазвучали скрипка и пианино.'],
  ['coast','The lantern lit the compass.','Свет фонаря упал на компас.'],
  ['care','The nurse waved to the doctor.','Спросили врача и медсестру.']
 ];
 const archive=scenes.map(([id,text],i)=>({id,episodeCard:true,sourceRanges:[[i+1,i+1]],f:{text}}));
 for(const [id,,cue] of scenes){
  const found=episodeConstellations(archive,[],{cues:[cue]});
  assert.deepEqual([...found.episodes.keys()],[id],cue);
 }
 for(const cue of ['На станции продавали пианино.','Station stations станции.','Свет фонаря погас.']){
  assert.equal(episodeConstellations(archive,[],{cues:[cue]}).episodes.size,0,cue);
 }
});

test('dictionary preflight recognizes exact plain and calendar-labeled recall before the first epoch',async()=>{
 const {hasSearchableArchiveEpisodes}=await import('../lib/stable-memory.js');
 const detail='In the workshop, Alice examined a cracked porcelain astrolabe with a missing brass needle [m9–m10].';
 const volume=body=>({from:1,to:10,text:body});
 const event='- **March 8, 2005 (Tuesday, fourth period)**: '+detail;
 assert.equal(hasNumberedEpisodes([volume('### Narrative Chronicle\n\n'+event)]),false);
 assert.equal(hasSearchableArchiveEpisodes([volume('### Narrative Chronicle\n\n'+event)]),true);
 const single={id:'date-only',title:'Dated archive',source:Array.from({length:10},(_,i)=>({id:'m'+(i+1),hash:'h'+(i+1)})),...volume('### Narrative Chronicle\n\n'+event)};
 const entities=[{id:'a',en:'Alice',ru:'Алиса'}];
 const projection=archiveHandProjection({stableConfig:{living:true}},[{v:single,start:0,end:10}],new Map(),t=>Math.ceil(t.length/3),{primary:'Alice, what happened to the porcelain astrolabe?',sceneText:'Alice is in the workshop.',entities});
 assert(projection.cards.some(c=>c.archiveFragment&&c.f.text===detail));

 assert.equal(hasSearchableArchiveEpisodes([volume('## Chronicle\n\n- '+detail)]),true);
 assert.equal(hasSearchableArchiveEpisodes([volume('# Chronicle\n\n## Tuesday, 8 March\n\n'+event)]),true);
 for(const body of [
  '### Hidden Knowledge\n\n'+event,
  '### Narrative Chronicle\n\n### Hidden Knowledge\n\n'+event,
  '### Narrative Chronicle\n\n#### Unresolved Threads\n\n'+event,
  '### Narrative Chronicle\n\n'+event.replace('m9–m10','m99'),
  '### Narrative Chronicle\n\n'+event.replace(' [m9–m10].','.'),
  '### Narrative Chronicle\n\n'+event.replace('Alice examined','Alice privately concealed'),
  '### Narrative Chronicle\n\n'+event.replace('Tuesday, fourth period','Tuesday, imagined outcome'),
  '### Narrative Chronicle\n\n```\n'+event+'\n```'
 ])assert.equal(hasSearchableArchiveEpisodes([volume(body)]),false,body);
 assert.equal(hasSearchableArchiveEpisodes([]),false);
 assert.equal(hasSearchableArchiveEpisodes([volume('# Chronicle\n- **E2 (Dawn)** A quiet morning. [m2]')]),true);
});

test('exact cited entity profiles are a bounded historical alternate, never an identity or knowledge expansion',async()=>{
 const {hasSearchableArchiveEpisodes}=await import('../lib/stable-memory.js');
 const detail='Inherited a Leica camera and an ivory telescope from her grandfather [m3, m5].';
 const text='# Entities\n\n- **Beatrice North (Беатриса Норт)**: '+detail+' Lives near the harbour [m6].\n- **Eric West (Эрик Уэст)**: Owns a porcelain compass [m7].';
 const entities=[{id:'b',en:'Beatrice North',ru:'Беатриса Норт'},{id:'e',en:'Eric West',ru:'Эрик Уэст'}];
 const v={id:'profile',title:'Profile history',from:1,to:10,source,text};
 const select=(primary,body=text,people=entities)=>archiveHandProjection({stableConfig:{living:true}},[{v:{...v,text:body},start:0,end:10}],new Map(),t=>Math.ceil(t.length/3),{primary,sceneText:'Beatrice North and Eric West are talking.',entities:people}).cards.filter(c=>c.entityProfile);
 assert.equal(hasSearchableArchiveEpisodes([v]),true);
 for(const cue of ['Beatrice, what camera and telescope did you inherit?','Eric, which camera belonged to Beatrice North?']){
  const choice=select(cue);assert.equal(choice.length,1,cue);const c=choice[0];
  assert(c.line.includes(detail));assert(!c.line.includes('Lives near'));assert.deepEqual(c.sourceRanges,[[3,3],[5,5]]);assert(c.f.hidden);assert.deepEqual(c.f.knows,[]);assert(c.parentCard);
 }
 for(const cue of ['Beatrice! Eric!','Beatrice, would you like some tea?','Beatrice, look, Eric bought a camera.','Eric, what camera did you buy?','Beatrice and Eric bought a camera.'])assert.equal(select(cue).length,0,cue);
 for(const body of [text.replace('# Entities','# Hidden Knowledge'),text.replace('# Entities','# Appendix\n## Entities'),text.replace('m3, m5','m99'),text.replace('Inherited','Privately inherited'),text.replace('Inherited','Might have inherited'),text.replace('Inherited','Currently carries'),text.replace('[m3, m5].','.'),text.replace('Beatrice North (Беатриса Норт)','Beatrice'),text.replace('Lives near the harbour [m6].','HIDDEN: Her secret letter [m6].')])assert.equal(select('Beatrice, which camera and telescope?',body).length,0,body);
 assert.equal(select('Beatrice North, which camera and telescope?',text,[...entities,{id:'twin',en:'Beatrice North',ru:'Беатриса Норт'}]).length,0);
 assert.equal(v.text,text);
});
