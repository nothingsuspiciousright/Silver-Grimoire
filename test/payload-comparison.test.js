import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePayloads} from '../public/payload-comparison.js';

const user = content => ({role: 'user', content});
const compare = (a, b) => comparePayloads(JSON.stringify(a), JSON.stringify(b));
const text = [user('Ок.')];

test('compares JSON values, disregards key order and keeps meaningful false or zero', () => {
    const a = {messages: text, model: 'gemini-4-carbon', stream: false, temperature: 0};
    const b = {temperature: 0, stream: false, model: a.model, messages: [{content: 'Ок.', role: 'user'}]};
    const result = comparePayloads(JSON.stringify(a), JSON.stringify(b, null, 4));
    assert.match(result, /поля и значения JSON\) · совпадает/);
    assert.match(result, /model · gemini-4-carbon \/ gemini-4-carbon · совпадает/);
    assert.match(result, /stream · false \/ false/);
    assert.match(result, /temperature · 0 \/ 0/);
});

test('locates same-length edits by Unicode position, including trailing additions', () => {
    const result = compare([user('🌙ўга')], {messages: [user('🌙ўда')], temperature: 0});
    assert.match(result, /4 зн. \/ user · 4 зн. · первое различие в тексте на позиции 3/);
    assert.match(result, /Только массив сообщений \(Силли\)/);
    assert.doesNotMatch(result, /temperature|🌙/);
    assert.match(compare([user('x')], [user('xx')]), /позиции 2/);
});

test('isolates an inserted turn without shifting matching history into the report', () => {
    const common = [user('1'), user('2'), user('3')];
    const result = compare(common, [common[0], user(''), ...common.slice(1)]);
    assert.match(result, /в начале · 1, в конце · 2/);
    assert.match(result, /#2 · — \/ user · 0 зн./);
    assert.doesNotMatch(result, /#3|#4/);
});

test('never prints arbitrary models, roles, field names, arguments, media, or stop strings', () => {
    const secret = 'PRIVATE_MARKER';
    const message = {role: secret, content: [{type:'text', text:secret}, {type:'image_url', image_url:{url:secret}}], name:secret};
    const a = {model: secret, messages:[message], reasoning_effort:secret, stop:[secret], [secret]:secret, tools:[{description:secret}]};
    const b = {...a, model: secret + 'b', messages:[{...message, role:'tool'}], stop:['x'], [secret]:'changed'};
    const report = compare(a, b);
    assert.doesNotMatch(report, /PRIVATE|changed/);
    assert.match(report, /иная роль · 14 зн. \/ tool · 14 зн./);
    assert.match(report, /model · присутствует \/ присутствует · различается/);
    assert.match(report, /stop · элементов 1 \/ элементов 1 · различается/);
    assert.match(report, /различия в других полях/);
});

test('detects equal-text attachment changes, separately supplied system and nested parameters', () => {
    const a = {contents:[{role:'model',parts:[{text:'ёж'}, {inlineData:{data:'PRIVATE_A'}}]}],systemInstruction:{parts:[{text:'first'}]},generationConfig:{temperature:0, secret:'x'}};
    const b = structuredClone(a);
    b.contents[0].parts[1].inlineData.data = 'PRIVATE_B';
    b.systemInstruction.parts[0].text = 'other';
    b.generationConfig.secret = 'y';
    const report = compare(a, b);
    assert.match(report, /model · 2 зн. \/ model · 2 зн. · различается содержимое/);
    assert.match(report, /systemInstruction · 5 зн. \/ 5 зн. · различается/);
    assert.match(report, /generationConfig.temperature · 0 \/ 0 · совпадает/);
    assert.match(report, /различия в других полях/);
    assert.doesNotMatch(report, /PRIVATE|secret|first|other|ёж/);
});

test('compares complete Observatory envelopes and distinguishes missing, empty and null', () => {
    const a = {contents: [], generationConfig:{thinkingConfig:{includeThoughts:false}}};
    assert.match(compare({body:JSON.stringify(a)}, a), /поля и значения JSON\) · совпадает/);
    assert.match(compare(a, {contents:[]}), /includeThoughts · false \/ отсутствует · различается/);
    assert.doesNotMatch(compare(a, {contents:[]}), /различия в других полях/);
    assert.match(compare({contents:[], generationConfig:{}}, {contents:[]}), /различия в других полях/);
    assert.match(compare({messages: [], temperature: null}, {messages:[]}), /temperature · null \/ отсутствует/);
    assert.match(compare({messages: [], 'generationConfig.temperature':'private'}, {messages:[]}), /различия в других полях/);
});

test('rejects malformed, unrelated and client-side inputs without quoting the source', () => {
    for (const source of ['PRIVATE_MARKER', '{"messages":', '{"choices":[]}', '[{"role":"PRIVATE_MARKER"}]', '{"messages":[],"chat_completion_source":"custom"}']) {
        assert.throws(() => comparePayloads(source, '[]'), e => e.message.startsWith('Силли ·') && !e.message.includes('PRIVATE_MARKER'));
    }
});

test('a retained RP record can refute equality after restart without exposing arbitrary values',()=>{
 const secret='PRIVATE_MARKER';
 const silly={chat_completion_source:'custom',model:'gemini-fixture',messages:[user(secret)],stream:true,custom_prompt_post_processing:'semi'};
 const journal={schema:'starlight-journal-compare-v1',model:secret,status:'saved',finish:'stop',protocol:'openai',post:'none',
  roles:{system:0,user:2,assistant:0},params:{stream:true},payloadBytes:400};
 const report=compare(silly,journal);
 assert.match(report,/Байты · расчёт Силли \/ отправка Звёздочки · \d+ \/ 400 · различается/);
 assert.match(report,/user · 1 \/ 2 · различается/);
 assert.match(report,/Режим обработки · различается/);
 assert.match(report,/finish · stop/);
 assert.doesNotMatch(report,/PRIVATE_MARKER/);
});

test('browser export projection labels both stages and hides private messages in the report',()=>{
 const first={role:'system',content:'A'},second=user('PRIVATE_MARKER '),third={role:'system',content:'B'};
 const silly={model:'gemini-fixture',chat_completion_source:'custom',custom_prompt_post_processing:'semi',logprobs:5,messages:[first,second,third]};
 const body={messages:[first,user('PRIVATE_MARKER\n\nB')],model:silly.model,logprobs:true,top_logprobs:5};
 const r=compare(silly,{body:JSON.stringify(body),compiled:[first,user('PRIVATE_MARKER'),third],providerSent:false,route:'PRIVATE_ROUTE',injections:['PRIVATE']});
 assert.match(r,/До серверной обработки[\s\S]*только завершающие пробельные символы/);
 assert.match(r,/После серверной обработки[\s\S]*поля и значения JSON\) · различается/);
 assert.doesNotMatch(r,/PRIVATE/);
 assert.throws(()=>compare({...silly,custom_include_body:'private: value'},body),/нужен фактический JSON/);
});
