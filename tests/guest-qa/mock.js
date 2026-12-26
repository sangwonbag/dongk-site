import {createContext,useContext} from "react";
// No database or external authentication traffic. Only these two simulated RPCs are permitted.
export const AuthContext=createContext(null);
export const useAuth=()=>useContext(AuthContext);
export const sample={id:"99999999-aaaa-4aaa-aaaa-aaaaaaaaaaa1",name:"확인용 거래처",role:"user",isLoggedIn:true};
const inquiry="a1234567-aaaa-4aaa-baaa-aaaaaaaaaaaa";
const token="SAMPLE-ONLY-RECEIPT-NOT-A-CREDENTIAL";
const audit=window.__qa={current:null,owner:sample.id,submitted:0,attempts:0,linked:0,failOnce:false};
export const getCurrentUser=()=>audit.current;
export const requireCustomerOrderIdentity=async()=>audit.owner;
export const trafficInsertFields=()=>({});
export const supabase={
  rpc:async(name,args)=>{
    if(name==="dk_submit_quote_request"){
      if(args.p_customer!==null || !args.p_request?.name) throw Error("Expected guest request");
      audit.submitted++;
      return {data:{id:inquiry,receipt:token,linked:false}};
    }
    if(name!=="dk_attach_my_quote") throw Error("Unexpected operation");
    audit.attempts++;
    if(args.p_inquiry_id!==inquiry || args.p_receipt!==token || args.p_customer!==sample.id) throw Error("Wrong link request");
    if(audit.failOnce){
      audit.failOnce=false;
      return {error:{message:"QUOTE_LINK_INVALID"}};
    }
    audit.linked++;
    return {data:{id:inquiry,linked:true}};
  }
};
