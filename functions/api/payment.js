import { requireAdmin } from "./store.js";
import { currentCustomer } from "./customer.js";
const API_PATH_INIT = "/payment/iyzipos/checkoutform/initialize/auth/ecom";
const API_PATH_RETRIEVE = "/payment/iyzipos/checkoutform/auth/ecom/detail";
const json = (data, status=200) => Response.json(data, {status, headers:{"Cache-Control":"no-store"}});
const clean = (v, n=200) => String(v ?? "").trim().slice(0,n);
const money = n => (Math.round(n*100)/100).toFixed(2);
const html = (title, message) => new Response(`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} | AYC 3D</title><body style="font:16px Arial;background:#f4f7fb;padding:40px;color:#172033"><main style="max-width:620px;margin:8vh auto;background:white;padding:32px;border-radius:16px"><h1>${title}</h1><p>${message}</p><a href="/">AYC 3D mağazasına dön</a></main></body></html>`, {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
function b64(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);}
async function hmacHex(key, message){
  const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(message)));
  return [...sig].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function constantTimeEqual(a,b){
  if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
async function iyziRequest(env,path,body){
  const apiKey=env.IYZICO_API_KEY,secret=env.IYZICO_SECRET_KEY;
  if(!apiKey||!secret) throw new Error("Ödeme sağlayıcısı anahtarları tanımlanmamış.");
  const rnd=String(Date.now())+crypto.randomUUID().replaceAll("-","");
  const payload=JSON.stringify(body);
  const signature=await hmacHex(secret,rnd+path+payload);
  const authText="apiKey:"+apiKey+"&randomKey:"+rnd+"&signature:"+signature;
  const authorization="IYZWSv2 "+b64(new TextEncoder().encode(authText));
  const base=env.IYZICO_BASE_URL||"https://sandbox-api.iyzipay.com";
  const res=await fetch(base+path,{method:"POST",headers:{"Authorization":authorization,"x-iyzi-rnd":rnd,"Content-Type":"application/json"},body:payload});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.status!=="success") throw new Error(data.errorMessage||"Ödeme sağlayıcısı isteği reddetti.");
  return data;
}
function parseBuyerName(full){
  const p=clean(full,100).split(/\s+/).filter(Boolean);
  if(p.length<2) return null;
  return {name:p.slice(0,-1).join(" "),surname:p.at(-1)};
}
export async function finalizePaidOrder(db,order,paymentId,paymentItems=[]){
  if(["paid","processing","shipped","delivered"].includes(order.status))return "paid";
  let lines;
  try{lines=JSON.parse(order.items_json||"[]");}catch{lines=[];}
  const safePaymentItems=Array.isArray(paymentItems)?paymentItems.map(item=>({
    itemId:clean(item?.itemId,100),
    paymentTransactionId:clean(item?.paymentTransactionId,100),
    paidPrice:Number(item?.paidPrice)
  })): [];
  const paymentItemsTotalKurus=safePaymentItems.reduce((sum,item)=>sum+Math.round(item.paidPrice*100),0);
  const expectedTotalKurus=Math.round(Number(order.total)*100);
  const validPaymentItems=safePaymentItems.length>0&&safePaymentItems.length<=30&&safePaymentItems.every(item=>item.itemId&&item.paymentTransactionId&&Number.isFinite(item.paidPrice)&&item.paidPrice>0)&&paymentItemsTotalKurus===expectedTotalKurus;
  if(!Array.isArray(lines)||!lines.length||!validPaymentItems){
    await db.prepare("UPDATE orders SET status='payment_review',payment_id=?,payment_items_json=? WHERE id=? AND status IN ('pending','payment_review')")
      .bind(String(paymentId||""),JSON.stringify(safePaymentItems),order.id).run();
    return "review";
  }
  const paidAt=new Date().toISOString()+"#"+crypto.randomUUID();
  const paymentItemsJson=JSON.stringify(safePaymentItems);
  const guards=lines.map(()=> "AND NOT EXISTS (SELECT 1 FROM products WHERE id=? AND track_stock=1 AND stock<?)").join(" ");
  const guardBindings=lines.flatMap(line=>[line.id,Number(line.qty)]);
  const claim=db.prepare("UPDATE orders SET status='paid',payment_id=?,paid_at=?,payment_items_json=? WHERE id=? AND status IN ('pending','payment_review') "+guards+" RETURNING id")
    .bind(String(paymentId||""),paidAt,paymentItemsJson,order.id,...guardBindings);
  const stockUpdates=lines.map(line=>db.prepare("UPDATE products SET stock=stock-? WHERE id=? AND track_stock=1 AND stock>=? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status='paid' AND paid_at=?)")
    .bind(Number(line.qty),String(line.id),Number(line.qty),order.id,paidAt));
  const results=await db.batch([claim,...stockUpdates]);
  if(results[0]?.meta?.changes)return "paid";
  const current=await db.prepare("SELECT status FROM orders WHERE id=?").bind(order.id).first();
  if(["paid","processing","shipped","delivered"].includes(current?.status))return "paid";
  await db.prepare("UPDATE orders SET status='payment_review',payment_id=?,payment_items_json=? WHERE id=? AND status IN ('pending','payment_review')")
    .bind(String(paymentId||""),paymentItemsJson,order.id).run();
  return "review";
}
export async function buildTotals(db,items){
  if(!Array.isArray(items)||!items.length||items.length>30) throw new Error("Sepet bilgisi geçersiz.");
  const quantities=new Map();
  for(const row of items){
    const name=clean(row?.name,100),qty=Number(row?.qty);
    if(!name||!Number.isInteger(qty)||qty<1||qty>500) throw new Error("Ürün adedi geçersiz.");
    quantities.set(name,(quantities.get(name)||0)+qty);
  }
  let count=0,subtotalKurus=0;
  const lines=[];
  for(const [name,qty] of quantities){
    if(qty>500) throw new Error("Bir ürün için en fazla 500 adet sipariş verilebilir.");
    const product=await db.prepare("SELECT id,name,price_kurus,active,stock,track_stock FROM products WHERE name=?").bind(name).first();
    if(!product||!product.active||!Number.isInteger(product.price_kurus)||product.price_kurus<=0) throw new Error("Sepette fiyatı henüz belirlenmemiş veya satışa kapalı ürün var. Lütfen teklif isteyin.");
    if(product.track_stock&&product.stock<qty) throw new Error("Yeterli stok bulunmuyor: "+name);
    const priceKurus=product.price_kurus;
    count+=qty;subtotalKurus+=priceKurus*qty;lines.push({id:product.id,name,qty,price:priceKurus/100,priceKurus});
  }
  if(count>500) throw new Error("Sipariş adedi çevrimiçi ödeme sınırını aşıyor; teklif isteyin.");
  let settings={discountEnabled:true,discountMinQty:10,discountMaxQty:50,discountPercent:10};
  try{const rows=await db.prepare("SELECT setting_key,setting_value FROM store_settings").all();const values=Object.fromEntries((rows.results||[]).map(x=>[x.setting_key,x.setting_value]));settings={discountEnabled:values.discount_enabled!=="0",discountMinQty:Number(values.discount_min_qty??10),discountMaxQty:Number(values.discount_max_qty??50),discountPercent:Number(values.discount_percent??10)};}catch(_){/* Existing DB before migration uses safe defaults. */}
  const rate=settings.discountEnabled&&count>=settings.discountMinQty&&count<=settings.discountMaxQty?settings.discountPercent/100:0;
  const discountKurus=Math.round(subtotalKurus*rate),totalKurus=subtotalKurus-discountKurus;
  return {count,subtotal:subtotalKurus/100,discount:discountKurus/100,total:totalKurus/100,subtotalKurus,discountKurus,totalKurus,lines};
}
export function buildBasketItems(totals){
  let remainingDiscount=totals.discountKurus;
  return totals.lines.map((x,index)=>{
    const gross=x.priceKurus*x.qty;
    const share=index===totals.lines.length-1?remainingDiscount:Math.floor(totals.discountKurus*gross/totals.subtotalKurus);
    remainingDiscount-=share;
    return {id:x.id,name:x.name,category1:"3D Baskı Ürünleri",itemType:"PHYSICAL",price:money((gross-share)/100)};
  });
}
export async function createPayment(request,env){
  if(request.method!=="POST") return json({error:"Yalnızca POST."},405);
  if(!env.DB) return json({error:"Sipariş veritabanı henüz bağlanmadı."},503);
  if(!env.IYZICO_API_KEY||!env.IYZICO_SECRET_KEY) return json({error:"iyzico mağaza anahtarları henüz tanımlanmadı."},503);
  if(env.AYC_LEGAL_READY!=="true") return json({error:"Yasal satıcı bilgileri, KVKK ve mesafeli satış metinleri tamamlanmadan ödeme açılamaz."},503);
  let body;try{body=await request.json();}catch{return json({error:"Geçersiz istek."},400);}
  try{
    const totals=await buildTotals(env.DB,body.items);
    const buyerName=parseBuyerName(body.name),email=clean(body.email,120),phone=clean(body.phone,20);
    const city=clean(body.city,60),address=clean(body.address,500),identity=clean(body.identityNumber,11);
    if(!buyerName||!/^\S+@\S+\.\S+$/.test(email)||phone.replace(/\D/g,"").length<10||!city||address.length<10||!/^\d{11}$/.test(identity)) return json({error:"Ad soyad, geçerli e-posta, telefon, 11 haneli T.C. kimlik numarası, il ve açık adres zorunludur."},400);
    const shipping=0,paid=totals.total;
    if(paid<=0) return json({error:"Ödeme tutarı geçersiz."},400);
    const orderId=crypto.randomUUID(),origin=new URL(request.url).origin,customer=await currentCustomer(request,env);
    const addressObj={address,contactName:clean(body.name,100),city,country:"Turkey",zipCode:clean(body.zipCode,10)||"00000"};
    const iyziBody={
      locale:"tr",conversationId:orderId,price:money(paid),paidPrice:money(paid),
      currency:"TRY",basketId:orderId,paymentGroup:"PRODUCT",
      callbackUrl:origin+"/api/payment/callback",
      buyer:{id:orderId,name:buyerName.name,surname:buyerName.surname,identityNumber:identity,email,gsmNumber:phone,registrationAddress:address,city,country:"Turkey",zipCode:addressObj.zipCode,ip:request.headers.get("CF-Connecting-IP")||"127.0.0.1"},
      shippingAddress:addressObj,billingAddress:addressObj,
      basketItems:buildBasketItems(totals)
    };
    if(shipping>0) iyziBody.basketItems.push({id:"KARGO",name:"Kargo",category1:"Teslimat",itemType:"VIRTUAL",price:money(shipping)});
    await env.DB.prepare("INSERT INTO orders (id,status,customer_name,customer_email,customer_phone,city,address,items_json,subtotal,discount,shipping,total,created_at,customer_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(orderId,"pending",clean(body.name,100),email,phone,city,address,JSON.stringify(totals.lines),totals.subtotal,totals.discount,shipping,paid,new Date().toISOString(),customer?.id||null).run();
    const result=await iyziRequest(env,API_PATH_INIT,iyziBody);
    if(!result.token||(!result.paymentPageUrl&&!result.checkoutFormContent)) throw new Error("iyzico ödeme sayfası bilgileri eksik döndü.");
    await env.DB.prepare("UPDATE orders SET iyzico_token=? WHERE id=?").bind(result.token,orderId).run();
    return json({paymentPageUrl:result.paymentPageUrl||null,checkoutFormContent:result.checkoutFormContent||null,orderId});
  }catch(e){console.error("AYC payment init:",e?.message||e);return json({error:e?.message||"Ödeme başlatılamadı."},400);}
}
export async function paymentCallback(request,env){
  if(request.method!=="POST") return html("Ödeme sonucu","Ödeme sağlayıcısından sonuç bekleniyor.");
  if(!env.DB) return html("İşlem beklemede","Sipariş kaydı şu anda kontrol edilemiyor. Lütfen AYC 3D ile iletişime geçin.");
  try{
    const form=await request.formData(),token=clean(form.get("token"),200);
    if(!token) return html("Ödeme doğrulanamadı","Ödeme belirteci alınamadı. Lütfen ekibimizle iletişime geçin.");
    const order=await env.DB.prepare("SELECT id,total,items_json,status FROM orders WHERE iyzico_token=?").bind(token).first();
    if(!order) return html("Sipariş bulunamadı","Ödeme kaydı eşleştirilemedi. Lütfen ekibimizle iletişime geçin.");
    const result=await iyziRequest(env,API_PATH_RETRIEVE,{locale:"tr",conversationId:order.id,token});
    const paid=Math.round(Number(result.paidPrice)*100);
    const expected=Math.round(Number(order.total)*100);
    if(result.paymentStatus==="SUCCESS"&&result.status==="success"&&result.fraudStatus===1&&paid===expected){
      const finalized=await finalizePaidOrder(env.DB,order,result.paymentId,result.itemTransactions);
      if(finalized!=="paid")return html("Ödeme kontrol ediliyor","Ödemeniz iyzico tarafından alındı; ancak stok uygunluğu kontrol ediliyor. Lütfen tekrar ödeme yapmayın. Sipariş numaranız: "+order.id);
      return html("Ödeme başarılı","Ödemeniz doğrulandı. Sipariş numaranız: "+order.id+". Sipariş ayrıntıları için AYC 3D ekibi sizinle iletişime geçecektir.");
    }
    await env.DB.prepare("UPDATE orders SET status='payment_review' WHERE id=?").bind(order.id).run();
    return html("Ödeme kontrol ediliyor","İşleminiz henüz kesin onay almadı. Lütfen tekrar ödeme yapmayın; AYC 3D ekibi kontrol edecektir.");
  }catch(e){console.error("AYC payment callback:",e?.message||e);return html("Ödeme sonucu beklemede","Ödeme sağlayıcısından sonuç alınamadı. Lütfen tekrar ödeme yapmadan önce AYC 3D ile iletişime geçin.");}
}
export async function paymentWebhook(request,env){
  if(request.method!=="POST"||!env.DB||!env.IYZICO_SECRET_KEY) return new Response("no", {status:400});
  try{
    const p=await request.json(),header=request.headers.get("X-IYZ-SIGNATURE-V3")||"";
    const token=clean(p.token,200),orderId=clean(p.paymentConversationId,100);
    const eventType=clean(p.iyziEventType,100),paymentId=clean(p.iyziPaymentId,100),status=clean(p.status,40);
    const raw=env.IYZICO_SECRET_KEY+eventType+paymentId+token+orderId+status;
    const expected=await hmacHex(env.IYZICO_SECRET_KEY,raw);
    if(!header||!token||!orderId||!paymentId||!constantTimeEqual(header,expected)) return new Response("invalid signature",{status:401});
    if(token){
      const order=await env.DB.prepare("SELECT id,total,items_json,status FROM orders WHERE iyzico_token=?").bind(token).first();
      if(order){
        const result=await iyziRequest(env,API_PATH_RETRIEVE,{locale:"tr",conversationId:order.id,token});
        if(result.status==="success"&&result.paymentStatus==="SUCCESS"&&result.fraudStatus===1&&Math.round(Number(result.paidPrice)*100)===Math.round(Number(order.total)*100)){
          const finalized=await finalizePaidOrder(env.DB,order,result.paymentId,result.itemTransactions);
          if(finalized!=="paid")return new Response("stock review",{status:503});
        }
      }
    }
    return new Response("OK",{status:200});
  }catch(e){console.error("AYC payment webhook:",e?.message||e);return new Response("retry",{status:500});}
}

export async function paymentStatus(request,env){
  let dbReady=false;
  try{if(env.DB){await env.DB.prepare("SELECT id FROM products LIMIT 1").first();dbReady=true;}}catch(_){}
  let ordersReady=false;
  try{if(env.DB){await env.DB.prepare("SELECT id FROM orders LIMIT 1").first();ordersReady=true;}}catch(_){}
  let paymentSchemaReady=false;
  try{if(env.DB){await env.DB.prepare("SELECT payment_items_json,refunds_json,refund_status,shipping_company,tracking_number,tracking_url FROM orders LIMIT 1").first();paymentSchemaReady=true;}}catch(_){}
  let chatRateLimitReady=false;
  try{if(env.DB){await env.DB.prepare("SELECT ip_hash FROM chat_rate_limits LIMIT 1").first();chatRateLimitReady=true;}}catch(_){}
  let accountSettingsReady=false;
  try{if(env.DB){await env.DB.prepare("SELECT setting_key FROM store_settings LIMIT 1").first();await env.DB.prepare("SELECT token_hash FROM customer_sessions LIMIT 1").first();await env.DB.prepare("SELECT ip_hash FROM customer_auth_limits LIMIT 1").first();accountSettingsReady=true;}}catch(_){}
  const ready=!!(dbReady&&ordersReady&&paymentSchemaReady&&chatRateLimitReady&&accountSettingsReady&&env.IYZICO_API_KEY&&env.IYZICO_SECRET_KEY&&env.AYC_LEGAL_READY==="true");
  return json({ready,provider:"iyzico",shipping:0,message:ready?"iyzico bağlantısı, veritabanı tabloları ve ödeme alanları hazır. Kargo ücretsizdir.":"Ödeme için D1 bağlantısı ve tüm migration'lar, iyzico anahtarları ve tamamlanmış yasal bilgilendirme bekleniyor."});
}

export async function refundOrder(request,env){
  if(request.method!=="POST")return json({error:"Yalnızca POST."},405);
  if(!env.DB)return json({error:"Sipariş veritabanı henüz bağlanmadı."},503);
  if(!await requireAdmin(request,env))return json({error:"Yönetici girişi gerekli."},401);
  if(!env.IYZICO_API_KEY||!env.IYZICO_SECRET_KEY)return json({error:"iyzico mağaza anahtarları tanımlanmamış."},503);
  let body;try{body=await request.json();}catch{return json({error:"Geçersiz istek."},400);}
  const orderId=clean(body.id,80),reason=clean(body.reason,40)||"BUYER_REQUEST";
  if(!orderId||!["OTHER","FRAUD","BUYER_REQUEST","DOUBLE_PAYMENT"].includes(reason))return json({error:"İade isteği geçersiz."},400);
  const order=await env.DB.prepare("SELECT id,status,payment_id,total,payment_items_json,refunds_json,refund_status,refunded_total FROM orders WHERE id=?").bind(orderId).first();
  if(!order)return json({error:"Sipariş bulunamadı."},404);
  if(!["paid","processing","shipped","delivered","payment_review"].includes(order.status))return json({error:"Bu sipariş iade edilebilir durumda değil."},409);
  if(!order.payment_id)return json({error:"iyzico ödeme numarası bulunamadı; iade panelden doğrulanmalı."},409);
  const refundStatus=order.refund_status||"none";
  if(refundStatus==="refunded")return json({error:"Bu siparişin iadesi zaten tamamlanmış."},409);
  if(refundStatus==="processing"||refundStatus==="review")return json({error:"İade işlemi daha önce başlatılmış. Çift iade riskini önlemek için iyzico panelinden kontrol edilmeden tekrar denenemez."},409);
  let paymentItems;
  try{paymentItems=JSON.parse(order.payment_items_json||"[]");}catch{paymentItems=[];}
  if(!Array.isArray(paymentItems)||!paymentItems.length||paymentItems.length>30)return json({error:"İade için iyzico ödeme kırılımları bulunamadı. Manuel kontrol gerekli."},409);
  const totalKurus=paymentItems.reduce((sum,item)=>sum+Math.round(Number(item.paidPrice)*100),0);
  if(paymentItems.some(item=>!item.paymentTransactionId||!Number.isFinite(Number(item.paidPrice))||Number(item.paidPrice)<=0)||totalKurus!==Math.round(Number(order.total)*100)){
    return json({error:"Ödeme kırılımı toplamı sipariş tutarıyla eşleşmiyor. Otomatik iade güvenli değil; manuel kontrol gerekli."},409);
  }
  const refunds=paymentItems.map(item=>({paymentTransactionId:String(item.paymentTransactionId),price:money(Number(item.paidPrice)),status:"pending"}));
  const refundClaim=await env.DB.prepare("UPDATE orders SET refund_status='processing',refunds_json=? WHERE id=? AND status IN ('paid','processing','shipped','delivered','payment_review') AND refund_status IN ('none','failed')").bind(JSON.stringify(refunds),orderId).run();
  if(!refundClaim.meta?.changes)return json({error:"İade işlemi başka bir yönetici tarafından başlatılmış. Çift iade riskini önlemek için iyzico panelinden kontrol edin."},409);
  let refundedKurus=0;
  for(let index=0;index<paymentItems.length;index++){
    const item=paymentItems[index];
    try{
      const result=await iyziRequest(env,"/payment/refund",{
        locale:"tr",conversationId:crypto.randomUUID(),paymentTransactionId:String(item.paymentTransactionId),
        price:money(Number(item.paidPrice)),currency:"TRY",reason
      });
      if(result.status!=="success")throw new Error(result.errorMessage||"iyzico iade isteğini onaylamadı.");
      refunds[index]={...refunds[index],status:"success",refundHostReference:clean(result.refundHostReference,120)};
      refundedKurus+=Math.round(Number(item.paidPrice)*100);
      await env.DB.prepare("UPDATE orders SET refunds_json=?,refunded_total=? WHERE id=? AND refund_status='processing'")
        .bind(JSON.stringify(refunds),refundedKurus/100,orderId).run();
    }catch(error){
      refunds[index]={...refunds[index],status:"unknown"};
      await env.DB.prepare("UPDATE orders SET refund_status='review',refunds_json=?,refunded_total=? WHERE id=? AND refund_status='processing'")
        .bind(JSON.stringify(refunds),refundedKurus/100,orderId).run();
      console.error("AYC refund requires reconciliation:",error?.message||error);
      return json({error:"İade işlemi tamamlanamadı veya sonucu belirsiz. Çift iade olmaması için işlem durduruldu; iyzico panelinden kontrol gerekli.",refundStatus:"review",refundedTotal:refundedKurus/100},502);
    }
  }
  await env.DB.prepare("UPDATE orders SET status='refunded',refund_status='refunded',refunded_total=?,refunded_at=? WHERE id=? AND refund_status='processing'")
    .bind(refundedKurus/100,new Date().toISOString(),orderId).run();
  return json({ok:true,refundStatus:"refunded",refundedTotal:refundedKurus/100});
}
