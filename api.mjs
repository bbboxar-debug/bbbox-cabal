import {getStore} from '@netlify/blobs';
import {createHmac,randomUUID,timingSafeEqual,createHash} from 'node:crypto';
const defaults=[{name:'BBbox K-Luxury 1 mes',months:1,list:259000,discount:15,extra:0},{name:'BBbox K-Luxury 3 meses',months:3,list:777000,discount:15,extra:10},{name:'BBbox K-Deluxe 3 meses',months:3,list:542000,discount:20,extra:10},{name:'BBbox K-Deluxe 1 mes',months:1,list:182500,discount:20,extra:0}];
const settingsStore=()=>getStore({name:'bbbox-settings',consistency:'strong'});
async function settings(){return await settingsStore().get('current',{type:'json'})||{products:defaults,banner:null,revision:0};}
const priced=rows=>rows.map((p,id)=>({...p,id,total:Math.round(p.list*(1-p.discount/100)*(1-p.extra/100))}));
const digest=s=>createHash('sha256').update(String(s)).digest();
const equal=(a,b)=>timingSafeEqual(digest(a),digest(b));
const reply=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const sign=s=>createHmac('sha256',process.env.SESSION_SECRET).update(s).digest('hex');
function authorized(req){const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('bbbox_admin='))?.slice(12);if(!token)return false;const [expiry,sig]=token.split('.');return Number(expiry)>Date.now()&&!!sig&&equal(sig,sign(expiry));}
function field(obj,k,max=150){if(typeof obj[k]!=='string')throw Error('Completá '+k);const s=obj[k].trim();if(!s||s.length>max)throw Error('Revisá '+k);return s;}
async function limited(req,group,max,period){const ip=req.headers.get('x-nf-client-connection-ip');if(!ip)return false;const store=getStore({name:'bbbox-rate',consistency:'strong'});const slot=Math.floor(Date.now()/period),key=group+'-'+createHash('sha256').update(ip+':'+slot).digest('hex');const current=await store.get(key,{type:'json'})||{count:0};if(current.count>=max)return true;await store.setJSON(key,{count:current.count+1});return false;}
export default async function(req){
 try{
 const url=new URL(req.url),action=url.pathname.split('/').pop();
 if(req.method!=='GET'&&req.headers.get('origin')!==url.origin)return reply({error:'Origen no autorizado'},403);
 if(action==='config'&&req.method==='GET'){const cfg=await settings();return reply({...cfg,products:priced(cfg.products)});}
 if(action==='login'&&req.method==='POST'){
 if(!process.env.ADMIN_PASSWORD||!process.env.SESSION_SECRET)return reply({error:'Falta configurar el acceso privado en Netlify.'},503);
 if(await limited(req,'login',8,900000))return reply({error:'Demasiados intentos. Volvé a intentar en 15 minutos.'},429);
 const data=await req.json();if(!equal(data.password||'',process.env.ADMIN_PASSWORD))return reply({error:'Contraseña incorrecta'},401);
 const expiry=String(Date.now()+8*3600000);return reply({ok:true},200,{'Set-Cookie':`bbbox_admin=${expiry}.${sign(expiry)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`});}
 if(action==='logout'&&req.method==='POST')return reply({ok:true},200,{'Set-Cookie':'bbbox_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'});
 if(action==='orders'&&req.method==='POST'){
 if(await limited(req,'orders',10,3600000))return reply({error:'Demasiados pedidos desde esta conexión. Intentá más tarde.'},429);
 if(req.headers.get('content-length')&&Number(req.headers.get('content-length'))>16000)return reply({error:'Pedido demasiado grande'},413);
 const raw=await req.text();if(raw.length>16000)return reply({error:'Pedido demasiado grande'},413);const data=JSON.parse(raw),c=data.customer||{};
 const customer={name:field(c,'name'),dni:field(c,'dni',12),phone:field(c,'phone',30),email:field(c,'email',150),street:field(c,'street'),number:field(c,'number',20),unit:typeof c.unit==='string'?c.unit.trim().slice(0,60):'',city:field(c,'city',100),province:field(c,'province',100),postcode:field(c,'postcode',12)};
 if(!/^\d{7,8}$/.test(customer.dni)||!/^\S+@\S+\.\S+$/.test(customer.email)||customer.phone.replace(/\D/g,'').length<8)throw Error('Revisá DNI, email y teléfono');
 if(!Array.isArray(data.items)||!data.items.length||data.items.length>4)throw Error('Carrito inválido');const catalog=priced((await settings()).products);const ids=new Set();const items=data.items.map(x=>{if(!Number.isInteger(x.id)||!catalog[x.id]||ids.has(x.id)||!Number.isInteger(x.qty)||x.qty<1||x.qty>99)throw Error('Producto o cantidad inválidos');ids.add(x.id);return {id:x.id,name:catalog[x.id].name,qty:x.qty,unitPrice:catalog[x.id].total}});
 const order={id:randomUUID(),createdAt:new Date().toISOString(),paidAt:null,status:'pending',customer,items,subtotal:items.reduce((n,x)=>n+x.qty*x.unitPrice,0),shipping:null,currency:'ARS'};
 const db=getStore({name:'bbbox-orders',consistency:'strong'});await db.setJSON(order.id,order);return reply({id:order.id,status:order.status,subtotal:order.subtotal},201);}
 if(!process.env.SESSION_SECRET||!authorized(req))return reply({error:'Ingresá al panel para continuar'},401);
 if(action==='config'&&req.method==='PUT'){
 const raw=await req.text();if(raw.length>3000000)return reply({error:'La imagen debe pesar menos de 2 MB.'},413);const input=JSON.parse(raw),current=await settings();if(input.revision!==current.revision)return reply({error:'Otra sesión actualizó la configuración. Recargá antes de guardar.'},409);
 if(!Array.isArray(input.products)||input.products.length!==4)throw Error('Revisá los cuatro planes');
 const products=input.products.map((p,id)=>{if(!Number.isSafeInteger(p.list)||p.list<1||p.list>100000000||!Number.isFinite(p.discount)||p.discount<0||p.discount>90||!Number.isFinite(p.extra)||p.extra<0||p.extra>90||(defaults[id].months===1&&p.extra!==0))throw Error('Revisá precios y descuentos');return {...defaults[id],list:p.list,discount:p.discount,extra:p.extra};});
 const banner=input.banner;if(banner!==null){if(typeof banner!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(banner))throw Error('Revisá la imagen: usá JPG, PNG o WebP');const bytes=Buffer.from(banner.split(',')[1],'base64');if(bytes.length>2000000||bytes.length<16)throw Error('Revisá el tamaño de la imagen (máximo 2 MB)');const valid=(banner.startsWith('data:image/png;')&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a')||(banner.startsWith('data:image/jpeg;')&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||(banner.startsWith('data:image/webp;')&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP');if(!valid)throw Error('Revisá el formato real de la imagen');}
 const cfg={products,banner,revision:current.revision+1,updatedAt:new Date().toISOString()};await settingsStore().setJSON('current',cfg);return reply({...cfg,products:priced(products)});}
 if(action==='orders'&&req.method==='GET'){const db=getStore({name:'bbbox-orders',consistency:'strong'}),orders=[];for await(const page of db.list({paginate:true})){const batch=await Promise.all(page.blobs.map(b=>db.get(b.key,{type:'json'})));orders.push(...batch.filter(Boolean));}orders.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));return reply({orders});}
 return reply({error:'Ruta no disponible'},404);
 }catch(e){return reply({error:e.message==='Unexpected end of JSON input'?'Solicitud incompleta': e.message?.startsWith('Revisá')||e.message?.startsWith('Completá')||['Carrito inválido','Producto o cantidad inválidos'].includes(e.message)?e.message:'No pudimos completar la operación. Revisá la configuración del servicio.'},400);}
}
