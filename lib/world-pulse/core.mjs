import {selectedEvidenceRow} from '../source-selection.js';
// Vendored from nothingsuspiciousright/Recap-Chronicle/core.mjs, blob 074d0490302c2935d480f9d223e6ab33bc0ef3fb.
// Pure helpers. No chat mutations, network requests or UI dependencies.
export const normalize = s => String(s ?? '').replace(/\u2800/g, ' ').replace(/\s+/gu, ' ').trim();
const rx = () => /<en\s*>\s*<details\b[^>]*>\s*<summary\s*>\s*recap\s*<\/summary\s*>([\s\S]*?)<\/details\s*>\s*<\/en\s*>/gi;
export function recap(text) {
    const matches = [...String(text ?? '').matchAll(rx())];
    if (matches.length !== 1 || !normalize(matches[0][1]) || /<\/?(?:en|details|summary)\b/i.test(matches[0][1])) return null;
    return { full: matches[0][0], body: normalize(matches[0][1]), index: matches[0].index };
}
// Weakly-held exact-input memo. Equality is checked on every read, including
// in-place edits. The persisted signature algorithm and format do not change.
const sourceMemo=new WeakMap(),recapMemo=new WeakMap();
function signatureHash(s){let a=2166136261,b=5381;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;}return `${s.length}:${a>>>0}:${b>>>0}`;}
export function fingerprint(m) {
    const values=[!!m.is_user,!!m.is_system,m.name??'',m.swipe_id??null,m.mes??'',m.extra?.media??null,m.extra?.file??null];
    // Only memoize ordinary scalar messages without attachments or custom JSON behavior.
    if(typeof m==='object'&&m!==null&&typeof values[2]==='string'&&(values[3]===null||Number.isSafeInteger(values[3]))&&typeof values[4]==='string'&&values[5]===null&&values[6]===null){const prior=sourceMemo.get(m);if(prior&&values.slice(0,5).every((v,i)=>Object.is(v,prior.values[i])))return prior.hash;const hash=signatureHash(JSON.stringify(values));sourceMemo.set(m,{values:values.slice(0,5),hash});return hash;}
    return signatureHash(JSON.stringify(values));
}
function validatedRecapBody(m){const value=m.mes;if(typeof value!=='string')return recap(value)?.body??null;const previous=recapMemo.get(m);if(previous?.value===value)return previous.body;const body=recap(value)?.body??null;recapMemo.set(m,{value,body});return body;}
export const freshStart = (chat, keep) => Math.max(0, chat.length - Math.max(5, Number(keep)||10));
export function batch(chat, volumes, size=10, keep=10) {
    const boundary=freshStart(chat,keep);
    // Only advance across contiguous valid, approved volumes; stale volumes need user attention.
    let start=0;
    for (const v of [...volumes].sort((a,b)=>a.start-b.start)) {
        if (v.start!==start || !valid(v,chat,keep)) return null;
        start=v.end+1;
    }
    const records=[];
    for(let i=start;i<boundary;i++) {
        const m=chat[i];
        if (!m || m.extra?.file || m.extra?.media?.length || m.extra?.tool_invocations?.length) return null;
        // System/hidden turns are not story recap candidates; retain them and their fingerprints.
        if (m.is_system) continue;
        if (!m.is_user) {
            if (!selectedEvidenceRow(m)) return null;
            const r=recap(m.mes); if(!r) return null;
            records.push({i,body:r.body});
        }
        if(records.length===size) return {start,end:i,records,signatures:chat.slice(start,i+1).map(fingerprint)};
    }
    return null;
}
export function valid(v,chat,keep) {
    if (!v || !Number.isInteger(v.start)||!Number.isInteger(v.end)||v.start<0||v.end<v.start||v.end>=freshStart(chat,keep)) return false;
    if(!Array.isArray(v.signatures)||v.signatures.length!==v.end-v.start+1||!Array.isArray(v.records)||!v.records.length) return false;
    if(!v.signatures.every((s,i)=>{const m=chat[v.start+i];return m&&!m.extra?.file&&!m.extra?.media?.length&&!m.extra?.tool_invocations?.length&&fingerprint(m)===s;})) return false;
    const expected=[];
    for(let i=v.start;i<=v.end;i++) if(!chat[i].is_user && !chat[i].is_system) { const m=chat[i];if(!selectedEvidenceRow(m))return false;const body=validatedRecapBody(m);if(!body)return false;expected.push({i,body}); }
    return JSON.stringify(expected)===JSON.stringify(v.records);
}
// A transient in-memory view marker; JSON imports cannot opt into this representation.
export const HIERARCHY_VIEW=Symbol('Sola Chronicle temporary hierarchical view');
export const historyFrame=v=>`[Historical chronicle: messages ${v.start}–${v.end}. This is past story memory, not new dialogue.]\n${v.text.trim()}\n[End historical chronicle]`;
export const historyStub=v=>v[HIERARCHY_VIEW]===true?`[HC${v.start}]`:`[Covered by historical chronicle ${v.start}–${v.end}.]`;
export const historyReplacement=(v,j)=>j===(v[HIERARCHY_VIEW]===true?v.records.length-1:0)?historyFrame(v):historyStub(v);
export const framedHistory=vs=>vs.map(v=>v[HIERARCHY_VIEW]===true?v.records.map((_,j)=>historyReplacement(v,j)).join('\n'):historyFrame(v)+'\n'+v.records.slice(1).map(()=>historyStub(v)).join('\n')).join('\n');
export function applyVolumes(messages, chat, volumes, keep=10, transform=null) {
    // Modify only copies of assistant messages. Fail closed if outgoing recaps are ambiguous or absent.
    let out=messages.slice(); const applied=[], skipped=[], diagnostics=[], replacements=[]; let chars=0;
    const lookup=new Map(), observed=new Map();
    const note=(v,reason)=>{skipped.push(v.start);diagnostics.push(`#${v.start}–${v.end}: ${reason}`);};
    messages.forEach((m,i)=>{
        if(typeof m?.content!=='string') return;
        const r=recap(m.content); if(!r)return;
        const seen=observed.get(r.body)||[]; seen.push({role:m.role,fullNarrative:/<\/?ru\b/i.test(m.content),tools:!!m.tool_calls}); observed.set(r.body,seen);
        if(m.role!=='assistant'||/<\/?ru\b/i.test(m.content)||m.tool_calls) return;
        const a=lookup.get(r.body)||[]; a.push({i,r}); lookup.set(r.body,a);
    });
    const claimed=new Set(), sourceOwners=new Map();
    for(const w of volumes)for(const x of w.records??[]){const owners=sourceOwners.get(x.body)||new Set();owners.add(x.i);sourceOwners.set(x.body,owners);}
    for(const v of [...volumes].sort((a,b)=>a.start-b.start)) {
        if(!v.active) {note(v,'volume disabled');continue;}
        if(!valid(v,chat,keep)) {note(v,'source signatures, recap records or recent-history boundary changed');continue;}
        if(!normalize(v.text)) {note(v,'empty chronicle');continue;}
        // Exact original or exact reproduction of the current ST prompt-only regex output.
        // Never use fuzzy matching; do not match an altered body to a different source record.
        const aliases=new Map();
        const matched=v.records.map(x=>{
            const direct=lookup.get(x.body);
            if(direct?.length || observed.has(x.body) || typeof transform!=='function')return direct;
            try {
                const processed=transform(chat[x.i],x.i,chat);
                const r=recap(processed);
                if(!r || r.body===x.body || /<\/?ru\b/i.test(processed))return direct;
                const owners=sourceOwners.get(r.body);
                if(owners && [...owners].some(i=>i!==x.i))return direct;
                aliases.set(x.i,r.body);
                return lookup.get(r.body);
            }catch{return direct;}
        });
        if(matched.some(x=>x?.length!==1)) {
            const issues=v.records.flatMap((x,j)=>{
                if(matched[j]?.length===1)return [];
                if(matched[j]?.length>1)return [`#${x.i}: duplicate eligible recap (${matched[j].length})`];
                const seen=observed.get(x.body)||[];
                if(seen.length)return [`#${x.i}: exact recap found but ineligible (${seen.map(a=>[a.role||'unknown role',a.fullNarrative?'Russian block present':'',a.tools?'tool calls':''].filter(Boolean).join(', ')).join('; ')})`];
                const bare=messages.filter(m=>typeof m?.content==='string' && normalize(m.content).includes(x.body));
                if(bare.length)return [`#${x.i}: exact body present without recognized recap wrapper (${bare.map(m=>m.role||'unknown role').join(', ')})`];
                return [`#${x.i}: exact recap absent or changed in outgoing prompt${aliases.has(x.i)?"; current Regex output also unmatched":"; no eligible transformed match"}`];
            });
            note(v,issues.join(' | '));continue;
        }
        const targets=matched.map(x=>x[0]);
        if(targets.some((t,j)=>claimed.has(t.i)||(j>0&&t.i<=targets[j-1].i))) {note(v,'outgoing recaps out of order or overlap another volume');continue;}
        const changes=targets.map(({i,r},j)=>{
            const replacement=historyReplacement(v,j);
            const old=out[i].content;
            return {i,old,next:old.slice(0,r.index)+replacement+old.slice(r.index+r.full.length)};
        });
        const saved=changes.reduce((n,x)=>n+x.old.length-x.next.length,0);
        if(saved<=0) {note(v,'replacement would not save characters');continue;}
        for(const x of changes) {out[x.i]={...out[x.i],content:x.next};claimed.add(x.i);}
        chars+=saved;applied.push(v.start);replacements.push(...changes);
        if(aliases.size) diagnostics.push(`#${v.start}–${v.end}: matched ${aliases.size} recap(s) via exact current Regex output`);
    }
    return {messages:out,applied,skipped,chars,diagnostics,replacements};
}
export function sourceText(chat,b,includeNarrative=false) {
    return chat.slice(b.start,b.end+1).map((m,j)=>{
        const i=b.start+j;
        if(m.is_system)return ''; // Not story canon; never alter or inject this record.
        if(m.is_user)return `#${i} USER: ${normalize(m.mes)}`;
        const r=recap(m.mes);
        const ru=includeNarrative?String(m.mes??'').match(/<ru\s*>([\s\S]*?)<\/ru\s*>/i):null;
        return `#${i} RECAP (${m.name||'assistant'}): ${r?.body??''}${ru?`\n#${i} ORIGINAL NARRATIVE: ${normalize(ru[1])}`:''}`;
    }).filter(Boolean).join('\n\n');
}

// Accept a terminal marker on its own line, including common Markdown decoration.
export function parseChronicleResponse(raw) {
    const text=String(raw??'').trim();
    const lines=text.split(/\r?\n/);
    // Normalize only the marker, not the actual memory text.
    const marker=normalize(lines.at(-1)).replace(/^(?:\*\*|__|`)/,'').replace(/(?:\*\*|__|`)$/,'');
    if(marker==='[END CHRONICLE]') {
        const body=lines.slice(0,-1).join('\n').trim();
        if(body) return {complete:true,body};
    }
    // Preserve original v0.1.0 support for a plain marker after body text.
    const m=text.match(/(?:[ \t\u2800]+)\[END CHRONICLE\]$/);
    if(m && text.slice(0,m.index).trim()) return {complete:true,body:text.slice(0,m.index).trim()};
    return {complete:false,body:text};
}

// Request stages are bounded and advisory. The caller must enforce source validity and cancellation.
export const modeBudget = mode => ({Quick:1,Balanced:2,Thorough:4}[mode]??2);
export function parseAudit(raw) {
    const lines=String(raw??'').trim().split(/\r?\n/);
    const last=normalize(lines.at(-1)).replace(/[*_`]/g,'');
    return {complete:last==='[AUDIT PASS]'||last==='[AUDIT ISSUES]', pass:last==='[AUDIT PASS]', report:lines.slice(0,-1).join('\n').trim()};
}
export function parseReviewed(raw) {
    const parsed=parseChronicleResponse(raw);
    if(!parsed.complete)return null;
    const m=parsed.body.match(/^\s*\[AUDIT REPORT\]\s*([\s\S]+?)\s*\[CHRONICLE\]\s*([\s\S]+)$/i);
    return m&&m[2].trim()?{report:m[1].trim(),body:m[2].trim()}:null;
}

// Stable per-batch permission identity; includes source fingerprints so edited sources are distinct.
export function batchIdentity(b){return JSON.stringify([b.start,b.end,b.signatures]);}
export function autoEligibility(d,before){
    if(d?.ledgerMalformed)return {ok:false,reason:'Metadata validation failed: '+(d.ledgerStatus||'inspect draft metadata')};
    if(d?.ledgerStale)return {ok:false,reason:'Metadata requires review.'};
    if(!d?.reviewReady)return {ok:false,reason:'Selected review did not finish successfully; manual review required.'};
    if(!normalize(d.text)||d.text.length>=before.length)return {ok:false,reason:'Draft is empty or not shorter than original recap bodies.'};
    return {ok:true};
}

// Select the latest valid snapshot of this exact source batch. Legacy pending drafts
// take precedence over a legacy phase copy because manual edits were saved there first.
export function selectCheckpoint(snapshots,b,chat,keep){if(!b)return null;return snapshots.filter(d=>d&&typeof d.text==='string'&&batchIdentity(d)===batchIdentity(b)&&valid(d,chat,keep)).sort((a,b)=>(Number.isFinite(b.checkpointAt)?b.checkpointAt:0)-(Number.isFinite(a.checkpointAt)?a.checkpointAt:0))[0]??null;}

// Release local callers even if a provider adapter ignores AbortSignal. Late results are discarded.
export async function abortableRequest(signal,send){
 if(signal.aborted)throw Error('API request cancelled or timed out.');
 let onAbort;const stopped=new Promise((_,reject)=>{onAbort=()=>reject(Error('API request cancelled or timed out.'));signal.addEventListener('abort',onAbort,{once:true});});
 try{return await Promise.race([stopped,Promise.resolve().then(()=>{if(signal.aborted)throw Error('API request cancelled or timed out.');return send();})]);}
 finally{signal.removeEventListener('abort',onAbort);}
}
