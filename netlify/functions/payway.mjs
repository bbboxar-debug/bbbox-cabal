import {getStore} from '@netlify/blobs';
import {createHmac,createHash,timingSafeEqual,randomUUID} from 'node:crypto';
import {normalizeOrder,isPayableOrder,transition,canTransition,STATUS_LABELS} from '../../shared/model.mjs';
import {updateJSON} from '../lib/store.mjs';
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function admin(req){if(!process.env.SESSION_SECRET)return false;const t=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('bbbox_admin='))?.slice(12);if(!t)return false;const [expiry,sig]=t.split('.');if(!sig||Number(expiry)<Date.now())return false;const hash=x=>createHash('sha256').update(x).digest();return timingSafeEqual(hash(sig),hash(createHmac('sha256',process.env.SESSION_SECRET).update(expiry).digest('hex')));}
const db=()=>getStore({name:'bbbox-orders',consistency:'strong'});
// Guarda el resultado del cobro en el pedido y, si corresponde, lo mueve de estado (pagado, rechazado o en revisión).
async function recordPayment(id,payment,to){
 return updateJSON(db(),id,raw=>{const o=normalizeOrder(raw);return to&&o.status!==to&&canTransition(o.status,to)?transition(o,to,{by:'payway',payment,at:payment.at}):{...o,payment,updatedAt:payment.at};});
}
// Medio de pago de Payway para Cabal: 63 = Cabal Payway (crédito, por defecto), 108 = Cabal Débito Payway, 27 = "CABAL" en tablas antiguas.
// Se puede cambiar con PAYWAY_PAYMENT_METHOD_ID para probar en sandbox; cualquier otro valor se rechaza.
const ALLOWED_METHODS=[63,108,27];
function methodId(){const raw=process.env.PAYWAY_PAYMENT_METHOD_ID;if(raw===undefined||raw==='')return 63;const n=Number(raw);return ALLOWED_METHODS.includes(n)?n:null;}
// Límite de intentos por conexión (misma técnica que api.mjs). Si no hay IP, no limita.
async function limited(req,group,max,period){const ip=req.headers.get('x-nf-client-connection-ip');if(!ip)return false;const store=getStore({name:'bbbox-rate',consistency:'strong'});const slot=Math.floor(Date.now()/period),key=group+'-'+createHash('sha256').update(ip+':'+slot).digest('hex');const current=await store.get(key,{type:'json'})||{count:0};if(current.count>=max)return true;await store.setJSON(key,{count:current.count+1});return false;}
// Keep only diagnostic codes and field paths, never gateway payloads or card values.
const safeCode=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_.:-]{0,79}$/.test(x)&&!/[0-9]{6}/.test(x)?x:null;
function diagnostic(result,redactions=[]){
 const clean=x=>{if(typeof x!=='string'&&typeof x!=='number')return null;let t=String(x).slice(0,1000);for(const v of [...redactions,process.env.PAYWAY_PUBLIC_KEY,process.env.PAYWAY_PRIVATE_KEY].filter(Boolean))t=t.split(String(v)).join('[oculto]');return t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email oculto]').replace(/[A-Za-z0-9_-]{20,}/g,'[identificador oculto]').replace(/\d(?:[ -]?\d){5,}/g,'[número oculto]').replace(/[<>\r\n]/g,' ').slice(0,400);};
 return {type:safeCode(result?.error_type)||safeCode(result?.error?.type),code:clean(result?.code||result?.error?.code),message:clean(result?.message||result?.error?.message),fields:(Array.isArray(result?.validation_errors)?result.validation_errors:[]).slice(0,12).map(x=>({code:safeCode(x.code),param:safeCode(x.param)})).filter(x=>x.code||x.param),
  // Pago rechazado (HTTP 402): Payway informa el motivo en status_details.error. Solo se guardan textos cortos y saneados.
  rejection:result?.status_details?.error?{type:safeCode(result.status_details.error.type),reasonId:clean(result.status_details.error.reason?.id),reason:clean(result.status_details.error.reason?.description),extra:clean(result.status_details.error.reason?.additional_description)}:null};
}
function view(r){
 // Solo es un error de solicitud lo que Payway no llegó a procesar. Un rechazo (HTTP 402 con operación) es otra cosa.
 const invalid=r.status==='request_error';
 const d=r.diagnostic,rj=d?.rejection;
 const rejectionText=rj?[rj.reasonId&&('código '+rj.reasonId),rj.reason,rj.extra,rj.type].filter(Boolean).join(' · '):'';
 const details=d?[d.type,d.code,d.message,...(d.fields||[]).map(x=>[x.param,x.code].filter(Boolean).join(': '))].filter(Boolean).join(' · '):'';
 const message=invalid?'Payway devolvió HTTP '+r.httpStatus+'. La solicitud no fue aceptada.'+(details?' Detalle: '+details:' El registro anterior no conservó el motivo específico del error.')
  :r.status==='sandbox_approved'?'Prueba aprobada por Payway. No es una venta real.'
  :r.status==='sandbox_rejected'?'Payway rechazó la prueba (HTTP '+(r.httpStatus||'?')+'). No se registró una venta.'+(rejectionText?' Motivo: '+rejectionText+'.':details?' Detalle: '+details+'.':' El motivo no quedó registrado en este intento.')
  :'No se pudo confirmar el resultado. Este es el estado guardado; no es una nueva consulta a Payway. No repitas el pago.';
 return {status:invalid?'request_error':r.status,paymentId:r.paymentId||null,httpStatus:r.httpStatus||null,diagnostic:d||null,message};
}
export default async function(req){
 try{
 const action=new URL(req.url).searchParams.get('action');
 // Deliberately sandbox-only until live payment and shipping verification are complete.
 if(process.env.PAYWAY_ENV!=='sandbox')return json({error:'Esta versión solo habilita pruebas sandbox. No admite cobros reales.'},403);
 // El pago de prueba es público (solo sandbox, validado arriba). Preparar un nuevo intento sigue siendo solo para el equipo.
 if(action==='retry'&&!admin(req))return json({error:'Solo el equipo de BBbox puede preparar un nuevo intento de prueba.'},401);
 const charging=action==='charge';
 if(await limited(req,charging?'pay-charge':'pay-read',charging?10:60,charging?3600000:900000))return json({error:'Demasiados intentos desde esta conexión. Probá de nuevo más tarde.'},429);
 if(!process.env.PAYWAY_PUBLIC_KEY||!process.env.PAYWAY_PRIVATE_KEY||!process.env.PAYWAY_SITE_ID)return json({error:'Falta completar la configuración de prueba de Payway.'},503);
 const method=methodId();if(method===null)return json({error:'PAYWAY_PAYMENT_METHOD_ID no es válido. Valores permitidos: '+ALLOWED_METHODS.join(', ')+'.'},503);
 if(action==='config'&&req.method==='GET')return json({environment:'sandbox',publicKey:process.env.PAYWAY_PUBLIC_KEY,siteId:process.env.PAYWAY_SITE_ID,endpoint:'https://developers.decidir.com/api/v2',paymentMethodId:method});
 if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Solicitud no autorizada'},403);
 const raw=await req.text();if(raw.length>3000)return json({error:'Solicitud demasiado grande'},413);const data=JSON.parse(raw);
 if(typeof data.orderId!=='string'||!/^[0-9a-f-]{36}$/.test(data.orderId))return json({error:'Pedido inválido'},400);
 const order=normalizeOrder(await db().get(data.orderId,{type:'json'}));if(!order)return json({error:'Pedido no encontrado'},404);
 if(!isPayableOrder(order.items))return json({error:'El pago único está disponible solo para planes de un mes. La suscripción trimestral requiere la habilitación de débito automático.'},400);
 if(order.status==='paid')return json({error:'Este pedido ya figura pagado.'},409);
 const attempts=getStore({name:'bbbox-sandbox-payments',consistency:'strong'});
 if(action==='status'){const result=await attempts.get(order.id,{type:'json'});return json({payment:result?view(result):null});}
 if(action==='retry'){
 const previous=await attempts.get(order.id,{type:'json'});
 const isBinValidation=previous?.status==='request_error'&&previous.httpStatus===400&&!previous.paymentId&&(previous.diagnostic?.fields||[]).some(f=>f.param==='bin'&&f.code==='invalid_param');
 if(!isBinValidation)return json({error:'Solo se puede preparar un nuevo pedido cuando Payway confirmó un error de validación del BIN sin operación de pago. Los demás estados requieren revisión.'},409);
 const retryKey='retry-'+order.id,priorRetry=await attempts.get(retryKey,{type:'json'});
 if(priorRetry){const ready=await db().get(priorRetry.orderId,{type:'json'});return ready?json({orderId:ready.id,reused:true}):json({error:'El nuevo pedido está en preparación. Consultá el panel antes de volver a intentar.'},409);}
 const nextId=randomUUID(),createdAt=new Date().toISOString();
 const reserved=await attempts.setJSON(retryKey,{orderId:nextId,createdAt},{onlyIfNew:true});
 if(!reserved.modified)return json({error:'Ya se está preparando un nuevo pedido de prueba. Consultá el panel.'},409);
 await db().setJSON(nextId,{...order,id:nextId,createdAt,updatedAt:createdAt,paidAt:null,status:'pending',payment:null,statusHistory:[{from:null,to:'pending',at:createdAt,by:'admin',note:'Nuevo intento de prueba del pedido '+order.id.slice(0,8)}],retryOf:order.id});
 return json({orderId:nextId},201);
 }
 if(action!=='charge')return json({error:'Ruta no disponible'},404);
 if(typeof data.token!=='string'||!/^[A-Za-z0-9_-]{8,200}$/.test(data.token)||typeof data.bin!=='string'||!/^\d{6}$/.test(data.bin))return json({error:'Token de tarjeta inválido'},400);
 const amount=Math.round(order.subtotal*100);if(!Number.isSafeInteger(amount)||amount<=0)return json({error:'Importe inválido'},400);
 const existing=await attempts.get(order.id,{type:'json'});if(existing)return json({...view(existing),message:view(existing).message+' No se volvió a enviar el pago.'});
 if(order.status!=='pending')return json({error:'Este pedido no está pendiente de pago ('+(STATUS_LABELS[order.status]||order.status)+').'},409);
 const environment=process.env.PAYWAY_ENV==='sandbox'?'sandbox':'live';
 const locked=await attempts.setJSON(order.id,{status:'processing',createdAt:new Date().toISOString(),amount},{onlyIfNew:true});if(!locked.modified)return json({error:'El pedido ya está siendo procesado. Consultá su estado antes de volver a intentar.'},409);
 const operation='BBX'+order.id.replaceAll('-','');
 const payload={site_transaction_id:operation,token:data.token,payment_method_id:method,bin:data.bin,amount,currency:'ARS',installments:1,payment_type:'single',sub_payments:[],description:'BBbox Cabal - prueba sin envío',customer:{id:order.id,email:order.customer.email}};
 let response,result;
 try{response=await fetch('https://developers.decidir.com/api/v2/payments',{method:'POST',headers:{apikey:process.env.PAYWAY_PRIVATE_KEY,'Content-Type':'application/json','X-Source':Buffer.from(JSON.stringify({service:'SDK-NODE',grouper:'BBbox',developer:'BBbox'})).toString('base64')},body:JSON.stringify(payload),signal:AbortSignal.timeout(18000)});result=await response.json();}
 catch{const at=new Date().toISOString();await attempts.setJSON(order.id,{status:'review',operation,amount,createdAt:at});await recordPayment(order.id,{environment,status:'review',paymentId:null,operation,amount,at},'payment_review');return json({status:'review',message:'No se pudo confirmar la respuesta de Payway. No repitas el pago: revisá la operación en el portal.'},202);}
 // Never accept a browser callback or a success URL as proof of payment.
 const verified=response.ok&&result.status==='approved'&&Number(result.amount)===amount&&result.site_transaction_id===operation&&Number(result.payment_method_id)===method&&String(result.currency).toUpperCase()==='ARS'&&String(result.site_id)===String(process.env.PAYWAY_SITE_ID);
 const rejected=result.status==='rejected';const status=verified?'sandbox_approved':rejected?'sandbox_rejected':response.status>=400&&response.status<500?'request_error':'review';
 const record={status,paymentId:result.id||null,operation,amount,createdAt:new Date().toISOString(),gatewayStatus:typeof result.status==='string'?result.status:'unknown',httpStatus:response.status,diagnostic:verified?null:diagnostic(result,[data.token,data.bin,order.customer.email,order.id])};await attempts.setJSON(order.id,record);
 const paymentStatus=verified?'approved':rejected?'rejected':status==='request_error'?'request_error':'review';
 // Un error de solicitud (HTTP 4xx sin operación) deja el pedido pendiente: Payway no llegó a procesar el pago.
 await recordPayment(order.id,{environment,status:paymentStatus,paymentId:record.paymentId,operation,amount,at:record.createdAt},{approved:'paid',rejected:'payment_rejected',review:'payment_review'}[paymentStatus]||null);
 return json(view(record));
 }catch{return json({error:'No pudimos completar la prueba. Revisá el estado del pedido antes de repetirla.'},500)}
}
