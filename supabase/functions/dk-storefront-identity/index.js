// The platform checks the app JWT. This handler verifies old customer IDs only.
// Never accept an old digest from a browser or use it to grant operator access.
const origins = new Set(['https://dkfloor.co.kr', 'https://www.dkfloor.co.kr']);
export async function storefront(req) {
  const origin = req.headers.get('origin') || '';
  const headers = {
    'cache-control': 'private, no-store',
    'vary': 'Origin',
    'access-control-allow-headers': 'authorization, apikey, x-client-info, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'content-type': 'application/json; charset=utf-8'
  };
  const reply = (body, status=200) => new Response(JSON.stringify(body), {status,headers});
  if (origin && !origins.has(origin)) return reply({ok:false},403);
  if (origin) headers['access-control-allow-origin'] = origin;
  if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if (req.method!=='POST' || !req.headers.get('content-type')?.startsWith('application/json')) return reply({ok:false},400);
  if (Number(req.headers.get('content-length') || '0')>4096) return reply({ok:false},413);
  try {
    const reader=req.body?.getReader();
    if (!reader) return reply({ok:false},400);
    const decoder=new TextDecoder();
    let raw='', size=0;
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>4096) {await reader.cancel();return reply({ok:false},413);}
      raw+=decoder.decode(value,{stream:true});
    }
    const {mode,username,password}=JSON.parse(raw+decoder.decode());
    if (!['available','login'].includes(mode) || typeof username!=='string' || !username.trim() || username.length>128) return reply({ok:false},400);
    let proof=null;
    if (mode==='login') {
      if (typeof password!=='string' || !password.length || password.length>1024) return reply({ok:false},400);
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password));
      proof=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
    }
    const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const url=Deno.env.get('SUPABASE_URL');
    if (!key || !url) return reply({ok:false},503);
    const result=await fetch(url+'/rest/v1/rpc/dk_storefront_identity',{
      method:'POST',headers:{'Content-Type':'application/json','apikey':key,'Authorization':'Bearer '+key},
      body:JSON.stringify({p_mode:mode,p_login:username.trim(),p_proof:proof}),
      signal:AbortSignal.timeout(4500),redirect:'error'
    });
    if (!result.ok) return reply({ok:false},503);
    const data=await result.json();
    if (data?.limited) return reply({ok:false,limited:true});
    if (!data?.ok) return reply({ok:false});
    if (mode==='available') return reply({ok:true,available:data.available===true});
    if (data.user?.role!=='user' || !data.user.id) return reply({ok:false});
    const {id,username:login,name,phone,company_name,user_type}=data.user;
    return reply({ok:true,user:{id,username:login,name,phone,company_name,user_type,role:'user'}});
  } catch {return reply({ok:false},503);}
}
Deno.serve(storefront);
