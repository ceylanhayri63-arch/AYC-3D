const headers={"Cache-Control":"no-store"};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const str=(v,n=200)=>String(v??"").trim().slice(0,n);
export async function requireAdmin(request,env){
 const token=env.ADMIN_TOKEN;
 const auth=request.headers.get("Authorization")||"";
 if(!token||!auth.startsWith("Bearer "))return false;
 const supplied=auth.slice(7);
 if(supplied.length!==token.length)return false;
 const a=new TextEncoder().encode(supplied),b=new TextEncoder().encode(token);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export async function products(request,env){
 if(request.method!=="GET")return reply({error:"Yalnızca GET."},405);
 if(!env.DB)return reply({error:"Ürün veritabanı henüz bağlanmadı."},503);
 const rows=await env.DB.prepare("SELECT id,name,slug,description,category,price_kurus,active,stock,track_stock,updated_at FROM products WHERE active=1 ORDER BY sort_order,id").all();
 return reply({products:rows.results||[]});
}
export async function adminApi(request,env){
 if(!env.DB)return reply({error:"D1 veritabanı bağlantısı yapılmamış."},503);
 if(!await requireAdmin(request,env))return reply({error:"Yönetici girişi gerekli."},401);
 const url=new URL(request.url),path=url.pathname;
 if(request.method==="GET"&&path==="/api/admin/summary"){
  const [orders,products,paid]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) AS count FROM orders").first(),
   env.DB.prepare("SELECT COUNT(*) AS count FROM products").first(),
   env.DB.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(total),0) AS revenue FROM orders WHERE status IN ('paid','processing','shipped','delivered')").first()
  ]);
  return reply({orders:orders?.count||0,products:products?.count||0,paidOrders:paid?.count||0,revenueTL:paid?.revenue||0});
 }
 if(request.method==="GET"&&path==="/api/admin/orders"){
  const rows=await env.DB.prepare("SELECT id,status,customer_name,customer_email,customer_phone,city,address,items_json,subtotal,discount,shipping,total,payment_id,refund_status,refunded_total,refunded_at,shipping_company,tracking_number,tracking_url,created_at,paid_at FROM orders ORDER BY created_at DESC LIMIT 200").all();
  return reply({orders:rows.results||[]});
 }
 if(request.method==="GET"&&path==="/api/admin/products"){
  const rows=await env.DB.prepare("SELECT * FROM products ORDER BY sort_order,id").all();return reply({products:rows.results||[]});
 }
 if(request.method==="PATCH"&&path.startsWith("/api/admin/products/")){
  let b;try{b=await request.json()}catch{return reply({error:"Geçersiz JSON."},400)}
  const id=str(path.split("/").pop(),80),name=str(b.name,120),description=str(b.description,1000),category=str(b.category,80);
  const price=Number(b.priceKurus),stock=Number(b.stock),active=b.active===false?0:1,track=b.trackStock===false?0:1;
  if(!id||!name||!category||!Number.isInteger(price)||price<0||!Number.isInteger(stock)||stock<0)return reply({error:"Ürün bilgileri geçersiz."},400);
  await env.DB.prepare("UPDATE products SET name=?,description=?,category=?,price_kurus=?,stock=?,active=?,track_stock=?,updated_at=? WHERE id=?")
   .bind(name,description,category,price,stock,active,track,new Date().toISOString(),id).run();
  return reply({ok:true});
 }
 if(request.method==="PATCH"&&path.startsWith("/api/admin/orders/")&&path.endsWith("/shipping")){
  let b;try{b=await request.json()}catch{return reply({error:"Geçersiz JSON."},400)}
  const id=str(path.split("/")[4],80),company=str(b.company,80),trackingNumber=str(b.trackingNumber,100),trackingUrl=str(b.trackingUrl,500);
  if(!id||(!company&&trackingNumber)||(trackingUrl&&!/^https:\/\//i.test(trackingUrl)))return reply({error:"Kargo firması, takip numarası veya HTTPS takip bağlantısı geçersiz."},400);
  const current=await env.DB.prepare("SELECT status FROM orders WHERE id=?").bind(id).first();
  if(!current)return reply({error:"Sipariş bulunamadı."},404);
  if(!["processing","shipped"].includes(current.status))return reply({error:"Kargo bilgisi yalnızca hazırlanan veya kargoya verilen siparişlerde değiştirilebilir."},409);
  const result=await env.DB.prepare("UPDATE orders SET shipping_company=?,tracking_number=?,tracking_url=?,status=CASE WHEN ?<>'' AND status='processing' THEN 'shipped' ELSE status END WHERE id=? AND status IN ('processing','shipped')")
    .bind(company,trackingNumber,trackingUrl,trackingNumber,id).run();
  if(!result.meta?.changes)return reply({error:"Sipariş aynı anda güncellendi. Sayfayı yenileyin."},409);
  return reply({ok:true,status:trackingNumber&&current.status==="processing"?"shipped":current.status});
 }
 if(request.method==="POST"&&path==="/api/admin/orders/status"){
  let b;try{b=await request.json()}catch{return reply({error:"Geçersiz JSON."},400)}
  const id=str(b.id,80),status=str(b.status,30);
  if(!id||!["pending","processing","shipped","delivered","cancelled","payment_review"].includes(status))return reply({error:"Sipariş durumu geçersiz. Ödendi ve iade edildi durumları yalnızca doğrulanmış ödeme/iade işlemleriyle değiştirilebilir."},400);
  const current=await env.DB.prepare("SELECT status,payment_id FROM orders WHERE id=?").bind(id).first();
  if(!current)return reply({error:"Sipariş bulunamadı."},404);
  if(current.status==="payment_review"&&current.payment_id)return reply({error:"Bu siparişte ödeme alınmış görünüyor. İptal/iade işlemi iyzico üzerinden doğrulanmadan durum değiştirilemez."},409);
  const transitions={
   pending:["cancelled","payment_review"],
   payment_review:["pending","cancelled"],
   paid:["processing"],
   processing:["shipped"],
   shipped:["delivered"],
   delivered:[],
   cancelled:[]
  };
  if(!(transitions[current.status]||[]).includes(status))return reply({error:"Bu sipariş durumu geçişine izin verilmiyor. Ödeme ve teslimat adımları sırasıyla ilerlemelidir."},409);
  const result=await env.DB.prepare("UPDATE orders SET status=? WHERE id=? AND status=?").bind(status,id,current.status).run();
  if(!result.meta?.changes)return reply({error:"Sipariş aynı anda güncellendi. Sayfayı yenileyip tekrar deneyin."},409);
  return reply({ok:true});
 }
 return reply({error:"Yönetim API adresi bulunamadı."},404);
}

export async function orderStatus(request,env){
 if(request.method!=="GET")return reply({error:"Yalnızca GET."},405);
 if(!env.DB)return reply({error:"Sipariş sistemi henüz etkin değil."},503);
 const url=new URL(request.url),id=str(url.searchParams.get("order"),80),email=str(url.searchParams.get("email"),120).toLowerCase();
 if(!/^[0-9a-f-]{36}$/i.test(id)||!/^\S+@\S+\.\S+$/.test(email))return reply({error:"Sipariş numarası veya e-posta geçersiz."},400);
 const row=await env.DB.prepare("SELECT id,status,customer_email,items_json,total,shipping_company,tracking_number,tracking_url,created_at,paid_at FROM orders WHERE id=? AND lower(customer_email)=?").bind(id,email).first();
 if(!row)return reply({error:"Bu bilgilerle eşleşen sipariş bulunamadı."},404);
 return reply({order:{id:row.id,status:row.status,items:JSON.parse(row.items_json||"[]"),total:row.total,createdAt:row.created_at,paidAt:row.paid_at,shippingCompany:row.shipping_company,trackingNumber:row.tracking_number,trackingUrl:row.tracking_url}});
}
