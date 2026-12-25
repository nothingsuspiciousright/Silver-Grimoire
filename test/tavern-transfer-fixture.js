import {deflateRawSync} from 'node:zlib';
import {randomBytes,createCipheriv,createHmac,hkdfSync} from 'node:crypto';
const crc=b=>{let c=-1;for(const x of b){c^=x;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1}return (c^(-1))>>>0};
export function zip(files,{badCRC=false,zip64=false}={}){
 const local=[],central=[];let offset=0;
 for(const [name,value] of files){const n=Buffer.from(name),raw=Buffer.from(value),data=deflateRawSync(raw),sum=crc(raw)^(badCRC?1:0),l=Buffer.alloc(30),c=Buffer.alloc(46);
  l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(0x800,6);l.writeUInt16LE(8,8);l.writeUInt32LE(sum>>>0,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(raw.length,22);l.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(8,10);c.writeUInt32LE(sum>>>0,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  local.push(l,n,data);central.push(c,n);offset+=l.length+n.length+data.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
 if(zip64){const z=Buffer.alloc(56),loc=Buffer.alloc(20);z.writeUInt32LE(0x06064b50);z.writeBigUInt64LE(44n,4);z.writeBigUInt64LE(BigInt(files.length),24);z.writeBigUInt64LE(BigInt(files.length),32);z.writeBigUInt64LE(BigInt(cd.length),40);z.writeBigUInt64LE(BigInt(offset),48);loc.writeUInt32LE(0x07064b50);loc.writeBigUInt64LE(BigInt(offset+cd.length),8);loc.writeUInt32LE(1,16);end.writeUInt16LE(65535,8);end.writeUInt16LE(65535,10);end.writeUInt32LE(0xffffffff,12);end.writeUInt32LE(0xffffffff,16);return Buffer.concat([...local,cd,z,loc,end])}
 return Buffer.concat([...local,cd,end]);
}

export const invitation=code=>JSON.parse(Buffer.from(code.slice(4),'base64url').toString('utf8'));
export const chat='{"chat_metadata":{}}\n'+JSON.stringify({name:'Sample',mes:'Synthetic transfer',is_user:false,swipes:['Synthetic transfer','Another reply'],swipe_id:0})+'\n';
export const files=[['settings.json','{}'],['characters/Sample.json','{"name":"Sample","description":"Fixture"}'],['chats/Sample/first.jsonl',chat],['chats/Sample/second.jsonl',chat]];
const derive=(p,scope)=>Buffer.from(hkdfSync('sha256',Buffer.from(p.key,'base64url'),Buffer.from(p.ticket,'base64url'),Buffer.from('TAVERN01 '+scope),32));
export function encrypted(p,entries=files){const prefix=Buffer.concat([Buffer.from('TAVERN01'),randomBytes(12)]),cipher=createCipheriv('aes-256-gcm',derive(p,'encryption'),prefix.subarray(8));cipher.setAAD(prefix);return Buffer.concat([prefix,cipher.update(zip(entries)),cipher.final(),cipher.getAuthTag()])}
export function uploadHeaders(p){return {'Content-Type':'application/octet-stream','X-Tavern-Ticket':p.ticket,'X-Tavern-Proof':createHmac('sha256',derive(p,'authentication')).update('TAVERN01:'+p.ticket).digest('base64url')}}
export function send(p,body=encrypted(p),headers=uploadHeaders(p)){return fetch(`http://${p.ip}:${p.port}/tavern-transfer`,{method:'POST',headers,body})}
