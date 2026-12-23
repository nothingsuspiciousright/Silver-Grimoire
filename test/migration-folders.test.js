import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,realpath,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {migrationFolders} from '../lib/migration-folders.js';
test('local directory picker discovers Termux-style sibling checkout and lists directories only',async()=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-folders-'));
 try{
  const home=await realpath(root),project=join(home,'Starlight'),st=join(home,'SillyTavern'),data=join(st,'data'),user=join(data,'default-user');
  await mkdir(project);await mkdir(join(user,'chats'),{recursive:true});await mkdir(join(user,'characters'));await mkdir(join(home,'.private'));await writeFile(join(home,'secret.txt'),'never expose');
  const args={home,project,shared:false};
  const first=await migrationFolders(args);assert.equal(first.current,home);assert.equal(first.parent,null);
  assert.ok(first.shortcuts.some(x=>x.path===st));assert.ok(first.entries.some(x=>x.path===st));assert.ok(!first.entries.some(x=>x.name==='secret.txt'||x.name==='.private'));
  const chosen=await migrationFolders({...args,path:user});assert.equal(chosen.parent,data);assert.equal(chosen.kind,'Профиль SillyTavern');
  await assert.rejects(migrationFolders({...args,path:join(home,'..')}),/доступных областей/);
  const link=join(home,'alias');try{await symlink(st,link,'junction')}catch{return}
  await assert.rejects(migrationFolders({...args,path:link}));
 }finally{await rm(root,{recursive:true,force:true})}
});
