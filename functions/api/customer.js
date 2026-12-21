const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{"Cache-Control":"no-store",...headers}});
const clean=(v,n=200)=>String(v??"").trim().slice(0,n);
const COOKIE="ayc_customer_session";
const encoder=new TextEncoder();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function digest(value){return hex(await crypto.subtle.digest("SHA-256",encoder.encode(value)));}
async function passwordHash(password,salt){
 const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:encoder.encode(salt),iterations:210000,hash:"SHA-256"},key,256));
}
function cookieValue(request){
 const raw=request.headers.get("Cookie")||"";
 const entry=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="));
 return entry?decodeURIComponent(entry.slice(COOKIE.length+1)):"";
}
function setCookie(token,maxAge){
 return COOKIE+"="+encodeURIComponent(token)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+maxAge;
}
export async function currentCustomer(request,env){
 const token=cookieValue(request);if(!token||!env.DB)return null;
 const hash=await digest(token);
 const row=await env.DB.prepare("SELECT c.id,c.name,c.email,c.phone,s.expires_at FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>?").bind(hash,new Date().toISOString()).first();
 return row||null;
}
export async function customerAuth(request,env){
 if(!env.DB)return reply({error:"Hesap sistemi henüz bağlanmadı."},503);
 const path=new URL(request.url).pathname;
 if(request.method==="GET"&&path==="/api/customer/me"){
  const c=await currentCustomer(request,env);return reply({customer:c?{name:c.name,email:c.email,phone:c.phone}:null});
 }
 if(request.method==="GET"&&path==="/api/customer/orders"){
  const c=await currentCustomer(request,env);if(!c)return reply({error:"Müşteri girişi gerekli."},401);
  const rows=await env.DB.prepare("SELECT id,status,items_json,total,created_at,paid_at,shipping_company,tracking_number,tracking_url FROM orders WHERE customer_id=? ORDER BY created_at DESC LIMIT 100").bind(c.id).all();
  return reply({orders:rows.results||[]});
 }
 if(request.method==="POST"&&path==="/api/customer/logout"){
  const token=cookieValue(request);if(token)await env.DB.prepare("DELETE FROM customer_sessions WHERE token_hash=?").bind(await digest(token)).run();
  return reply({ok:true},200,{"Set-Cookie":setCookie("",0)});
 }
 if(request.method!=="POST")return reply({error:"Yöntem desteklenmiyor."},405);
 if(path==="/api/customer/login"||path==="/api/customer/register"){const ip=request.headers.get("CF-Connecting-IP")||"unknown";const ipHash=await digest(ip);const now=Math.floor(Date.now()/1000);const limit=await env.DB.prepare("INSERT INTO customer_auth_limits(ip_hash,window_start,attempts) VALUES(?,?,1) ON CONFLICT(ip_hash) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts").bind(ipHash,now,now-900,now-900).first();if(Number(limit?.attempts)>12)return reply({error:"Çok fazla giriş denemesi. 15 dakika sonra tekrar deneyin."},429);}
 let b;try{b=await request.json();}catch{return reply({error:"Geçersiz istek."},400);}
 const email=clean(b.email,160).toLowerCase(),password=String(b.password||""),name=clean(b.name,120),phone=clean(b.phone,30);
 let customer;
 if(path==="/api/customer/register"){
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<10||password.length>128)return reply({error:"Ad, geçerli e-posta ve en az 10 karakterli parola gerekli."},400);
  const exists=await env.DB.prepare("SELECT id FROM customers WHERE lower(email)=?").bind(email).first();
  if(exists)return reply({error:"Bu e-posta ile zaten hesap var. Giriş yapın."},409);
  const id=crypto.randomUUID(),salt=hex(crypto.getRandomValues(new Uint8Array(16))),hash=await passwordHash(password,salt);
  try{await env.DB.prepare("INSERT INTO customers(id,name,email,phone,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?,?)").bind(id,name,email,phone,hash,salt,new Date().toISOString()).run();}
  catch{return reply({error:"Hesap oluşturulamadı. Bu e-posta kullanımda olabilir."},409);}
  customer={id,name,email,phone};
 }else if(path==="/api/customer/login"){
  customer=await env.DB.prepare("SELECT id,name,email,phone,password_hash,password_salt FROM customers WHERE lower(email)=?").bind(email).first();
  if(!customer||!await (async()=>{const actual=await passwordHash(password,customer.password_salt);return actual===customer.password_hash;})())return reply({error:"E-posta veya parola hatalı."},401);
 }else return reply({error:"Adres bulunamadı."},404);
 const token=hex(crypto.getRandomValues(new Uint8Array(32))),tokenHash=await digest(token),now=new Date(),expires=new Date(now.getTime()+30*86400000).toISOString();
 await env.DB.prepare("INSERT INTO customer_sessions(token_hash,customer_id,expires_at,created_at) VALUES(?,?,?,?)").bind(tokenHash,customer.id,expires,now.toISOString()).run();
 return reply({ok:true,customer:{name:customer.name,email:customer.email,phone:customer.phone}},200,{"Set-Cookie":setCookie(token,30*86400)});
}
