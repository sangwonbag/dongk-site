import React from "react";

// Fresh Playwright contexts have separate browser storage. Only this synthetic identity is known.
const params=new URLSearchParams(location.search);
const user={
  id:"10000000-0000-4000-8000-00000000000"+(params.has("second")?"2":"1"),
  name:"검수 거래처",phone:"010-0000-0000",email:"journey@example.invalid",isLoggedIn:true
};
export const getCurrentUser=()=>user;
export const useAuth=()=>({user,loading:false,openLoginModal:()=>{}});
export const requireCustomerOrderIdentity=async()=>user.id;
export const requireVerifiedOrderAdmin=async()=>{throw new Error("No order administration in QA");};
export const trafficInsertFields=()=>({});
export const createClient=()=>{throw new Error("No external database in QA");};
export const sendOrderNotification=async()=>{};
export const supabase={
  auth:{getSession:async()=>({data:{session:{user:{id:user.id,is_anonymous:false}}}})},
  async rpc(name,args){
    if(name==="dk_business_order_status") return {data:{mode:"upload",status:"approved"}};
    return {data:await window.journeyPg(name,args||{})};
  }
};
const access={client:supabase,verify:()=>{}};
export const useInquiryAccess=()=>access;
const cartItems=[{id:"unrelated",code:"CART-ONLY",name:"별도 장바구니",quantity:17,unit:"BOX"}];
export const useEstimateCart=()=>({cartItems});
export const OFFICE_PHONE="02-000-0000";
export const OFFICE_ADDRESS="하남시";
export const KAKAO_CHAT_URL="#";
export const NAVER_MAP_URL="#";
export const HIDE_SUB_MATERIALS=true;
export const ACCESSORIES_ENABLED=false;
export const loadDaumPostcode=async()=>{throw new Error("No external address requests in QA");};
export const fetchProductDetailBySlugOrId=async()=>{throw new Error("No external catalogue requests in QA");};
export const getComputedBrand=item=>item.brand;
export const formatProductTitle=item=>item.name;
export const getProductUnit=item=>item.unit;
export const formatFlooringProductName=item=>item.product_name;
export const getShippingOrderFields=()=>({});
export const getMaterialImagePath=()=>"";
export const getProductImageCandidates=()=>[];
export const isDecoTile=item=>item.category==="데코타일";
export default function Frame({children,className}) {
  return children ? <div className={className}>{children}</div> : null;
}
