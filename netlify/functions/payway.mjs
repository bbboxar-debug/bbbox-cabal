import {getStore} from '@netlify/blobs';
import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function admin(req){if(!process.env.SESSION_SECRET)return false;const t=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('bbbox_admin='))?.slice(12);if(!t)return false;const [expiry,sig]=t.split('.');if(!sig||Number(expiry)<Date.now())return false;const hash=x=>createHash('sha256').update(x).digest();return timingSafeEqual(hash(sig),hash(createHmac('sha256',process.env.SESSION_SECRET).update(expiry).digest('hex')));}
const db=()=>getStore({name:'bbbox-orders',consistency:'strong'});
export default async function(req){
 try{
 const action=new URL(req.url).searchParams.get('action');
 // Deliberately sandbox-only until live payment and shipping verification are complete.
 if(process.env.PAYWAY_ENV!=='sandbox')return json({error:'Esta versión solo habilita pruebas sandbox. No admite cobros reales.'},403);
 if(!admin(req))return json({error:'Para probar pagos ingresá primero al panel administrativo en este mismo navegador.'},401);
 if(!process.env.PAYWAY_PUBLIC_KEY||!process.env.PAYWAY_PRIVATE_KEY||!process.env.PAYWAY_SITE_ID)return json({error:'Falta completar la configuración de prueba de Payway.'},503);
 if(action==='config'&&req.method==='GET')return json({environment:'sandbox',publicKey:process.env.PAYWAY_PUBLIC_KEY,siteId:process.env.PAYWAY_SITE_ID,endpoint:'https://developers.decidir.com/api/v2',paymentMethodId:27});
 if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Solicitud no autorizada'},403);
 const raw=await req.text();if(raw.length>3000)return json({error:'Solicitud demasiado grande'},413);const data=JSON.parse(raw);
 if(typeof data.orderId!=='string'||!/^[0-9a-f-]{36}$/.test(data.orderId))return json({error:'Pedido inválido'},400);
 const order=await db().get(data.orderId,{type:'json'});if(!order)return json({error:'Pedido no encontrado'},404);
 if(order.items.some(x=>![0,3].includes(x.id)))return json({error:'El pago único está disponible solo para planes de un mes. La suscripción trimestral requiere la habilitación de débito automático.'},400);
 if(order.status==='paid')return json({error:'Este pedido ya figura pagado.'},409);
 const attempts=getStore({name:'bbbox-sandbox-payments',consistency:'strong'});
 if(action==='status'){const result=await attempts.get(order.id,{type:'json'});return json({payment:result?{status:result.status,paymentId:result.paymentId||null}:null});}
 if(action!=='charge')return json({error:'Ruta no disponible'},404);
 if(typeof data.token!=='string'||!/^[A-Za-z0-9_-]{8,200}$/.test(data.token)||typeof data.bin!=='string'||!/^\d{6,8}$/.test(data.bin))return json({error:'Token de tarjeta inválido'},400);
 const amount=Math.round(order.subtotal*100);if(!Number.isSafeInteger(amount)||amount<=0)return json({error:'Importe inválido'},400);
 const existing=await attempts.get(order.id,{type:'json'});if(existing)return json({status:existing.status,paymentId:existing.paymentId||null,message:'Ya existe un intento para este pedido. No se volvió a cobrar.'});
 const locked=await attempts.setJSON(order.id,{status:'processing',createdAt:new Date().toISOString(),amount},{onlyIfNew:true});if(!locked.modified)return json({error:'El pedido ya está siendo procesado. Consultá su estado antes de volver a intentar.'},409);
 const operation='BBX'+order.id.replaceAll('-','');
 const payload={site_transaction_id:operation,token:data.token,payment_method_id:27,bin:data.bin,amount,currency:'ARS',installments:1,payment_type:'single',sub_payments:[],description:'BBbox Cabal - prueba sin envío',customer:{id:order.id,email:order.customer.email}};
 let response,result;
 try{response=await fetch('https://developers.decidir.com/api/v2/payments',{method:'POST',headers:{apikey:process.env.PAYWAY_PRIVATE_KEY,'Content-Type':'application/json','X-Source':'BBbox-Netlify-Sandbox'},body:JSON.stringify(payload),signal:AbortSignal.timeout(18000)});result=await response.json();}
 catch{await attempts.setJSON(order.id,{status:'review',operation,amount,createdAt:new Date().toISOString()});return json({status:'review',message:'No se pudo confirmar la respuesta de Payway. No repitas el pago: revisá la operación en el portal.'},202);}
 // Never accept a browser callback or a success URL as proof of payment.
 const verified=response.ok&&result.status==='approved'&&Number(result.amount)===amount&&result.site_transaction_id===operation&&Number(result.payment_method_id)===27&&String(result.currency).toUpperCase()==='ARS'&&String(result.site_id)===String(process.env.PAYWAY_SITE_ID);
 const rejected=result.status==='rejected';const status=verified?'sandbox_approved':rejected?'sandbox_rejected':'review';
 const record={status,paymentId:result.id||null,operation,amount,createdAt:new Date().toISOString(),gatewayStatus:typeof result.status==='string'?result.status:'unknown',httpStatus:response.status};await attempts.setJSON(order.id,record);
 const current=await db().get(order.id,{type:'json'});await db().setJSON(order.id,{...current,sandboxPayment:record});
 return json({status,paymentId:record.paymentId,message:verified?'Prueba aprobada por Payway. No es una venta real.':rejected?'Payway rechazó la prueba. No se registró una venta.':'Resultado pendiente de revisión en Payway; no repitas el intento.'});
 }catch{return json({error:'No pudimos completar la prueba. Revisá el estado del pedido antes de repetirla.'},500)}
}
