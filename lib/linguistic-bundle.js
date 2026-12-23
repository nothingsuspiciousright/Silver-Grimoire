// Vendored resources are separate from older untracked installations.
import {readFileSync,lstatSync} from 'node:fs';
import {readFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const projectRoot=fileURLToPath(new URL('../',import.meta.url));
export const packIndex=JSON.parse(readFileSync(new URL('./linguistic-pack-index.json',import.meta.url),'utf8'));
export function packMarker(index=packIndex){return {commit:index.commit,files:index.files.length,bytes:index.files.reduce((n,x)=>n+x[1],0)}}
export function readyPack(root,index=packIndex){
 try{const p=JSON.parse(readFileSync(join(root,'.constellations-pack.json'),'utf8')),m=packMarker(index);return p.commit===m.commit&&p.files===m.files&&p.bytes===m.bytes&&lstatSync(join(root,'manifest.json')).isFile()}catch{return false}
}
export function preferredLinguisticRoot(project=projectRoot,index=packIndex){const bundled=join(project,'linguistic-bundled');return readyPack(bundled,index)?bundled:join(project,'linguistic-local')}
export async function verifiedPackFile(root,name,size,sha){
 const p=join(root,name),info=await lstat(p);if(!info.isFile()||info.size!==size)throw Error('Missing or mismatched resource: '+name);
 const b=await readFile(p);if(b.length!==size||createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha)throw Error('Resource hash mismatch: '+name);return b
}
export async function verifyPack(root,index=packIndex){for(const [name,size,sha] of index.files)await verifiedPackFile(root,name,size,sha);return packMarker(index)}
