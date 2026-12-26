// No real authentication, customer data, production requests, or order writes.
export const resolveReorder = async (ownerId, history) => {
  if (ownerId !== "qa-sample-customer") throw Error("계정이 변경되었습니다.");
  return history.map((old,i) => i === 0 ? {old,item:{id:"100920",product_id:100920,code:"TS5548P",product_code:"TS5548P",name:"KCC 센스타일 트랜디 TS5548P",brand:"KCC",category:"데코타일",spec:"457.2x457.2mm",price:27000,unit:"BOX",reorderSource:true}} : {old,reason:"현재 단가 견적 필요"});
};
