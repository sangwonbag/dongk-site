import {randomUUID} from 'node:crypto'
const providers=['TOSSPAY','NAVERPAY','KAKAOPAY']
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 const error=(status,message)=>res.status(status).json({error:message})
 const {VERCEL_ENV,TOSS_TEST_CLIENT_KEY:ck,TOSS_TEST_SECRET_KEY:sk}=process.env
 if(VERCEL_ENV!=='preview')return error(404,'미리보기 전용입니다.')
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return error(400,'잘못된 요청입니다.')
 if(!ck?.startsWith('test_ck_')||!sk?.startsWith('test_sk_'))return error(503,'토스 테스트 키 설정이 필요합니다.')
 const {action,qty,provider,orderId,paymentKey,amount}=req.body||{}
 if(!providers.includes(provider)||!Array.isArray(qty)||qty.length!==3||
  !qty.every(n=>Number.isInteger(n)&&n>=1&&n<=99))return error(400,'주문 내용을 확인하세요.')
 // Test fixtures only. Never accept a price from the browser.
 const net=25000*(qty[0]+qty[1])+32000*qty[2]
 const total=net+Math.round(net/10)
 const prefix='DKT_'+provider+'_'+qty.join('_')+'_'
 if(action==='start')return res.json({ck,total,orderId:prefix+randomUUID()})
 if(action!=='confirm'||amount!==total||typeof paymentKey!=='string'||!paymentKey||
 typeof orderId!=='string'||!orderId.startsWith(prefix)||!/^[-a-f0-9]{36}$/.test(orderId.slice(prefix.length)))return error(400,'주문번호 또는 금액이 일치하지 않습니다.')
 try{
  const r=await fetch('https://api.tosspayments.com/v1/payments/confirm',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from(sk+':').toString('base64'),'Idempotency-Key':orderId},
   body:JSON.stringify({paymentKey,amount,orderId})
  })
  const p=await r.json()
  if(!r.ok||p.status!=='DONE'||p.orderId!==orderId||p.paymentKey!==paymentKey||p.totalAmount!==total||p.currency!=='KRW')
   return error(409,'승인 미확정 · 개발자센터에서 거래 상태를 확인하세요.')
  return res.json({status:'DONE',total})
 }catch{return error(502,'승인 응답 미확인 · 거래 상태를 확인하세요.')}
}
