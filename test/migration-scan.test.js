import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {scanMigration,settingsInventory} from '../lib/migration-scan.js';
async function put(root,name,text='fixture'){const p=join(root,name);await mkdir(dirname(p),{recursive:true});await writeFile(p,text)}
test('approved inventory counts files and only selected settings fields; excludes appearance and extensions',async()=>{
 const root=await mkdtemp(join(tmpdir(),'st-migration-'));try{
 const d=join(root,'data','default-user');const settings=JSON.stringify({power_user:{personas:{'a.png':'Ada'},persona_descriptions:{'a.png':{description:'private text'}}},extension_settings:{regex:[{findRegex:'secret-text'}],connectionManager:{profiles:[{apiKey:'private-key'}]},other:{secret:'do-not-return'}},theme:'old'});
 await put(d,'settings.json',settings);for(const name of ['chats/A/chat.jsonl','characters/A.png','User Avatars/a.png','backgrounds/night.jpg','worlds/w.json','OpenAI Settings/p.json','group chats/g.jsonl','themes/old.json','extensions/other/data.json','secrets.json'])await put(d,name);
 const result=await scanMigration(root);assert.equal(result.state,'scanned');assert.equal(result.counts.chats.count,1);assert.equal(result.counts.backgrounds.count,1);assert.equal(result.counts.unsupportedGroupChats.count,1);assert.equal(result.settings.personas,1);assert.equal(result.settings.globalRegex,1);assert.equal(result.settings.connectionProfiles,1);assert(!JSON.stringify(result).includes('private-key'));assert(!JSON.stringify(result).includes('private text'));assert(!Object.hasOwn(result.counts,'themes'));assert.equal(await readFile(join(d,'settings.json'),'utf8'),settings);
 await put(join(root,'data','other'),'settings.json','{}');const profiles=await scanMigration(root);assert.deepEqual(profiles.profiles,['default-user','other']);assert.equal((await scanMigration(root,{profileName:'other'})).counts.chats.count,0);
 }finally{await rm(root,{recursive:true,force:true})}
});
test('bounded scan and symbolic links are disclosed',async()=>{
 const root=await mkdtemp(join(tmpdir(),'st-migration-'));try{await put(root,'settings.json','{}');await put(root,'chats/a/one.jsonl');await put(root,'chats/a/two.jsonl');assert.equal((await scanMigration(root,{maxEntries:1})).partial,true);
 if(process.platform!=='win32'){await symlink(join(root,'chats'),join(root,'backgrounds'));const s=await scanMigration(root);assert.equal(s.counts.backgrounds.count,0);assert(s.issues.some(x=>x.reason.includes('symbolic link')))}
 }finally{await rm(root,{recursive:true,force:true})}
});
