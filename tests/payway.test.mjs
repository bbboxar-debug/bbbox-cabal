import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import vm from 'node:vm';
const source=await readFile(new URL('../netlify/functions/payway.mjs',import.meta.url),'utf8');
const stores=new Map();
globalThis.__mockStore=({name})=>{if(!stores.has(name))stores.set(name,new Map());const map=stores.get(name);return {get:async k=>map.get(k)||null,setJSON:async(k,v,o)=>{if(o?.onlyIfNew&&map.has(k))return {modified:false};map.set(k,structuredClone(v));return {modified:true}}}};
const {default:handler}=await import('data:text/javascript;base64,'+Buffer.from(source.replace("import {getStore} from '@netlify/blobs';","const getStore=globalThis.__mockStore;")).toString('base64'));
const id='11111111-1111-4111-8111-111111111111';
function setup(){stores.clear();process.env.PAYWAY_ENV='sandbox';process.env.SESSION_SECRET='unit-test-secret';process.env.PAYWAY_PUBLIC_KEY='unit-public';process.env.PAYWAY_PRIVATE_KEY='unit-private';process.env.PAYWAY_SITE_ID='unit-site';globalThis.__mockStore({name:'bbbox-orders'});stores.get('bbbox-orders').set(id,{id,status:'pending',subtotal:146000,items:[{id:3,qty:1}],customer:{email:'test@example.test'},sandboxPayment:{status:'old'}})}
function req(action,body={}){const expiry=String(Date.now()+60000),sig=createHmac('sha256',process.env.SESSION_SECRET).update(expiry).digest('hex');return new Request('https://example.test/.netlify/functions/payway?action='+action,{method:'POST',headers:{origin:'https://example.test',cookie:'bbbox_admin='+expiry+'.'+sig},body:JSON.stringify({orderId:id,...body})})}
const originalFetch=globalThis.fetch;let calls=[];
function gateway(){globalThis.fetch=async(url,opts)=>{calls.push({url,payload:JSON.parse(opts.body)});const p=calls.at(-1).payload;return Response.json({id:123,status:'approved',amount:p.amount,site_transaction_id:p.site_transaction_id,payment_method_id:63,currency:'ARS',site_id:'unit-site'})}}
test('backend payment validation and duplicate protection',async()=>{
 setup();calls=[];gateway();let r=await handler(req('charge',{token:'test-token-123',bin:'58605700'}));assert.equal(r.status,400);assert.equal(calls.length,0);
 r=await handler(req('charge',{token:'test-token-123',bin:'586057'}));assert.equal((await r.json()).status,'sandbox_approved');assert.equal(calls.length,1);assert.equal(calls[0].payload.bin,'586057');assert.equal(calls[0].payload.amount,14600000);assert.equal(calls[0].payload.payment_method_id,63);
 await handler(req('charge',{token:'different-token',bin:'586057'}));assert.equal(calls.length,1);
 process.env.PAYWAY_ENV='production';r=await handler(req('charge',{token:'test-token-123',bin:'586057'}));assert.equal(r.status,403);assert.equal(calls.length,1);
});
test('retry only for confirmed BIN validation, preserving audit record',async()=>{
 setup();calls=[];gateway();const a=globalThis.__mockStore({name:'bbbox-sandbox-payments'});const old={status:'request_error',httpStatus:400,paymentId:null,diagnostic:{fields:[{param:'bin',code:'invalid_param'}]}};await a.setJSON(id,old);
 const r=await handler(req('retry'));assert.equal(r.status,201);const d=await r.json();assert.notEqual(d.orderId,id);const cloned=stores.get('bbbox-orders').get(d.orderId);assert.equal(cloned.subtotal,146000);assert.equal(cloned.sandboxRetryOf,id);assert.equal(cloned.sandboxPayment,undefined);assert.deepEqual(stores.get('bbbox-sandbox-payments').get(id),old);assert.equal(calls.length,0);
 const again=await (await handler(req('retry'))).json();assert.equal(again.orderId,d.orderId);assert.equal(stores.get('bbbox-orders').size,2);
 for(const status of ['review','processing','sandbox_approved','sandbox_rejected']){await a.setJSON(id,{...old,status});assert.equal((await handler(req('retry'))).status,409)}
 await a.setJSON(id,{...old,paymentId:123});assert.equal((await handler(req('retry'))).status,409);
});
test('frontend sends six digits, never the card number, and blocks token mismatch',async()=>{
 const html=await readFile(new URL('../public/payway-prueba.html',import.meta.url),'utf8');const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
 async function run(tokenBin){let posted=null;const inputs=[{type:'text',value:'test-card'},{type:'hidden',value:'dni'}];const elements=new Map();const get=s=>{if(!elements.has(s))elements.set(s,{hidden:false,textContent:'',value:s==='#card-number'?'5860570000000008':'',querySelectorAll:()=>inputs});return elements.get(s)};
 class SDK{setPublishableKey(){}setTimeout(){}createToken(form,callback){void callback(201,{id:'unit-token-123',bin:tokenBin})}}
 const context={document:{querySelector:get},location:{hash:'#'+id},Decidir:SDK,fetch:async(url,opts)=>{if(url.endsWith('config'))return Response.json({endpoint:'https://sandbox.example.test',publicKey:'unit-public'});if(url.endsWith('status'))return Response.json({payment:null});posted=JSON.parse(opts.body);return Response.json({status:'sandbox_approved'})}};vm.runInNewContext(script,context);await new Promise(r=>setImmediate(r));await get('#payment-form').onsubmit({preventDefault(){}});await new Promise(r=>setImmediate(r));return {posted,elements}}
 const success=await run('58605700');assert.equal(success.posted.bin,'586057');assert.deepEqual(Object.keys(success.posted).sort(),['bin','orderId','token']);assert(!JSON.stringify(success.posted).includes('0000000008'));
 const mismatch=await run('589657');assert.equal(mismatch.posted,null);assert.match(mismatch.elements.get('#result').textContent,/no coincide/);
});
test.after(()=>{globalThis.fetch=originalFetch;delete globalThis.__mockStore});

