import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
const source=await readFile(new URL('../netlify/functions/payway.mjs',import.meta.url),'utf8');
const stores=new Map();
globalThis.__mockStore=({name})=>{if(!stores.has(name))stores.set(name,new Map());const map=stores.get(name);return {get:async k=>map.get(k)||null,setJSON:async(k,v,o)=>{if(o?.onlyIfNew&&map.has(k))return {modified:false};map.set(k,structuredClone(v));return {modified:true}}}};
const {default:handler}=await import('data:text/javascript;base64,'+Buffer.from(source.replace("import {getStore} from '@netlify/blobs';","const getStore=globalThis.__mockStore;")).toString('base64'));
const id='11111111-1111-4111-8111-111111111111';
function setup(){stores.clear();process.env.PAYWAY_ENV='sandbox';process.env.SESSION_SECRET='unit-test-secret';process.env.PAYWAY_PUBLIC_KEY='unit-public';process.env.PAYWAY_PRIVATE_KEY='unit-private';process.env.PAYWAY_SITE_ID='unit-site';globalThis.__mockStore({name:'bbbox-orders'});stores.get('bbbox-orders').set(id,{id,status:'pending',subtotal:146000,items:[{id:3,qty:1}],customer:{email:'test@example.test'},sandboxPayment:{status:'old'}})}
function req(action,body={}){const expiry=String(Date.now()+60000),sig=createHmac('sha256',process.env.SESSION_SECRET).update(expiry).digest('hex');return new Request('https://example.test/.netlify/functions/payway?action='+action,{method:'POST',headers:{origin:'https://example.test',cookie:'bbbox_admin='+expiry+'.'+sig},body:JSON.stringify({orderId:id,...body})})}
const originalFetch=globalThis.fetch;let calls=[];
function gateway(){globalThis.fetch=async(url,opts)=>{calls.push({url,payload:JSON.parse(opts.body)});const p=calls.at(-1).payload;return Response.json({id:123,status:'approved',amount:p.amount,site_transaction_id:p.site_transaction_id,payment_method_id:globalThis.__gatewayMethod??p.payment_method_id,currency:'ARS',site_id:'unit-site'})}}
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
const pub=(action,body={},headers={})=>new Request('https://example.test/.netlify/functions/payway?action='+action,{method:'POST',headers:{origin:'https://example.test',...headers},body:JSON.stringify({orderId:id,...body})});
test('public sandbox checkout: no admin cookie needed, retry stays admin-only, production stays blocked',async()=>{
 setup();calls=[];gateway();
 const cfg=await handler(new Request('https://example.test/.netlify/functions/payway?action=config'));assert.equal(cfg.status,200);assert.equal((await cfg.json()).environment,'sandbox');
 let r=await handler(pub('charge',{token:'test-token-123',bin:'586057'}));assert.equal((await r.json()).status,'sandbox_approved');assert.equal(calls.length,1);
 r=await handler(pub('retry'));assert.equal(r.status,401);
 setup();process.env.PAYWAY_ENV='production';
 assert.equal((await handler(pub('charge',{token:'test-token-123',bin:'586057'}))).status,403);
 assert.equal((await handler(new Request('https://example.test/.netlify/functions/payway?action=config'))).status,403);
 assert.equal(calls.length,1);
});
test('public checkout is rate limited per connection',async()=>{
 setup();calls=[];gateway();const ip={'x-nf-client-connection-ip':'203.0.113.7'};
 let last;for(let i=0;i<11;i++)last=await handler(pub('charge',{token:'test-token-123',bin:'586057'},ip));
 assert.equal(last.status,429);assert(calls.length<=1);
 setup();calls=[];for(let i=0;i<60;i++)assert.notEqual((await handler(pub('status',{},{'x-nf-client-connection-ip':'203.0.113.8'}))).status,429);
 assert.equal((await handler(pub('status',{},{'x-nf-client-connection-ip':'203.0.113.8'}))).status,429);
});
test('payment method id: default 63, configurable 108/27, invalid value rejected, mismatch never approved',async()=>{
 const charge=()=>handler(pub('charge',{token:'test-token-123',bin:'586057'}));
 delete process.env.PAYWAY_PAYMENT_METHOD_ID;
 setup();calls=[];gateway();let r=await charge();assert.equal((await r.json()).status,'sandbox_approved');assert.equal(calls[0].payload.payment_method_id,63);
 const cfg=async()=>(await (await handler(new Request('https://example.test/.netlify/functions/payway?action=config'))).json());
 assert.equal((await cfg()).paymentMethodId,63);
 for(const id of [108,27]){process.env.PAYWAY_PAYMENT_METHOD_ID=String(id);setup();calls=[];gateway();assert.equal((await cfg()).paymentMethodId,id);r=await charge();assert.equal((await r.json()).status,'sandbox_approved');assert.equal(calls[0].payload.payment_method_id,id);assert.equal(calls[0].payload.bin,'586057')}
 for(const bad of ['999','abc','63.5','0']){process.env.PAYWAY_PAYMENT_METHOD_ID=bad;setup();calls=[];gateway();r=await charge();assert.equal(r.status,503);assert.match((await r.json()).error,/PAYWAY_PAYMENT_METHOD_ID/);assert.equal(calls.length,0)}
 process.env.PAYWAY_PAYMENT_METHOD_ID='108';setup();calls=[];gateway();globalThis.__gatewayMethod=63;r=await charge();assert.notEqual((await r.json()).status,'sandbox_approved');
 delete globalThis.__gatewayMethod;delete process.env.PAYWAY_PAYMENT_METHOD_ID;
});
test('rejected payment (HTTP 402) is shown as a rejection with its reason, not as a malformed request',async()=>{
 setup();calls=[];
 globalThis.fetch=async(url,opts)=>{calls.push({url,payload:JSON.parse(opts.body)});return Response.json({id:16220252,status:'rejected',site_transaction_id:calls.at(-1).payload.site_transaction_id,status_details:{ticket:'1234',error:{type:'invalid_card',reason:{id:3,description:'COMERCIO INVALIDO',additional_description:'Verificar establecimiento'}}}},{status:402})};
 const r=await handler(pub('charge',{token:'test-token-123',bin:'589657'}));const d=await r.json();
 assert.equal(d.status,'sandbox_rejected');assert.equal(d.paymentId,16220252);assert.equal(d.httpStatus,402);
 assert.match(d.message,/rechaz/i);assert.match(d.message,/COMERCIO INVALIDO/);assert.match(d.message,/código 3/);assert.doesNotMatch(d.message,/solicitud no fue aceptada/);
 // el motivo queda guardado y se ve igual al consultar el estado
 const s=await (await handler(pub('status'))).json();assert.equal(s.payment.status,'sandbox_rejected');assert.match(s.payment.message,/COMERCIO INVALIDO/);
 // una solicitud mal armada (HTTP 400) sigue mostrándose como error de solicitud
 setup();calls=[];
 globalThis.fetch=async()=>Response.json({error_type:'invalid_request_error',validation_errors:[{code:'invalid_param',param:'bin'}]},{status:400});
 const e=await (await handler(pub('charge',{token:'test-token-123',bin:'589657'}))).json();
 assert.equal(e.status,'request_error');assert.match(e.message,/no fue aceptada/);assert.match(e.message,/bin: invalid_param/);
});
test.after(()=>{globalThis.fetch=originalFetch;delete globalThis.__mockStore});

