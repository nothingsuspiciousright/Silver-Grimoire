import {writeFile,mkdir} from 'node:fs/promises';
const count=Number(process.argv[2]||3000);if(![300,1000,3000,10000].includes(count))throw Error('Use 300, 1000, 3000 or 10000');
await mkdir('fixtures',{recursive:true});const rows=[JSON.stringify({chat_metadata:{synthetic:true},user_name:'Reader',character_name:'Narrator'})];
for(let i=0;i<count;i++){const text='Сообщение '+(i+1)+' · Synthetic fixture. '+('Звёзды⠀над водой. The tide was quiet. '.repeat(2+i%40));const mes='<ru>'+text+'</ru><en>Recap '+(i+1)+'</en>';rows.push(JSON.stringify({name:i%2?'Reader':'Narrator',is_user:!!(i%2),mes,swipe_id:0,swipes:[mes,'<ru>Альтернатива '+(i+1)+'</ru>'],extra:{synthetic:true}}))}
const path='fixtures/reader-'+count+'.jsonl';await writeFile(path,rows.join('\n')+'\n');console.log(path);
