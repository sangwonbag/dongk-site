// Isolated sample customer. No production authentication, reads, submissions or payments.
const order={id:"sample-order",order_no:"DK-QA-964208",status:"완료",payment_status:"입금완료",created_at:"2026-12-18T04:21:10Z",total_amount:77000,order_items:[
  {id:"i1",product_name:"KCC 센스타일 트랜디 TS5548P",product_code:"TS5548P",brand:"KCC",category:"데코타일",spec:"457.2x457.2mm",unit:"BOX",quantity:3,unit_price:11000},
  {id:"i2",product_name:"동신 샘플 자재",product_code:"AH6105",brand:"동신",category:"데코타일",spec:"600x600mm",unit:"BOX",quantity:2,unit_price:22000}
]};
export const useAuth=()=>({user:{id:"qa-sample-customer",isLoggedIn:true},loading:false,openLoginModal:()=>{}});
export const getMyOrders=async()=>[order];
export default function Wrapper({children}){return children??null;}
export function LoadingSpinner(){return "불러오는 중";}
export function ErrorState(){return "불러오기 실패";}
export function EmptyState(){return "비어 있음";}
export const isDecoTile=()=>true;
export const formatFlooringProductName=item=>item.product_name;
export const resolveReorder = async (ownerId, history) => {
  if (ownerId !== "qa-sample-customer") throw Error("계정이 변경되었습니다.");
  return history.map((old,i) => i === 0 ? {old,item:{id:"100920",product_id:100920,code:"TS5548P",product_code:"TS5548P",name:"KCC 센스타일 트랜디 TS5548P",brand:"KCC",category:"데코타일",spec:"457.2x457.2mm",price:27000,unit:"BOX",reorderSource:true}} : {old,reason:"현재 단가 견적 필요"});
};
