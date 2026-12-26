// Node-only Playwright helper. There is no HTTP or Vite endpoint to this database.
// Each page receives just its own operations and only for the inquiry created in the current test.
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";

const operator="10000000-0000-4000-8000-000000000003";
function query(actor,sql,args={},direct=false) {
  if(!process.env.PGPASSWORD) throw new Error("This test needs the local PostgreSQL 17 QA service.");
  const payload=JSON.stringify(args);
  assert.ok(Buffer.byteLength(payload)<32768);
  // Fixture checks apply on the same connection before every statement.
  const input=`
    begin;
    set local statement_timeout='5s';
    set local qa.actor=:'actor';
    set local qa.business='approved';
    do $$
    begin
      if current_setting('server_version_num')::int / 10000 <> 17
        or to_regprocedure('public.qa_save(uuid,integer,jsonb,text)') is null
        or to_regprocedure('public.qa_business_check()') is null
        or to_regprocedure('dk_store_quotes.read_mine(uuid,uuid)') is null
        or not exists (select from auth.users where id=coalesce(current_setting('qa.actor'),'')::uuid)
      then raise exception 'A disposable journey fixture is required'; end if;
    end $$;
    ${direct?"":"set local role authenticated;"}
    with request as (select :'payload'::jsonb as p)
    ${sql};
    commit;
  `;
  const result=execFileSync("psql",[
    "-X","-qAt","-h","127.0.0.1","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1",
    "-v","actor="+actor,"-v","payload="+payload
  ],{input,encoding:"utf8",shell:false,timeout:10000,env:{
    PATH:process.env.PATH,PGPASSWORD:process.env.PGPASSWORD,PGPORT:"5432",PGCLIENTENCODING:"UTF8",PGCONNECT_TIMEOUT:"3"
  }});
  return JSON.parse(result.trim());
}
export function fixture(second) {
  const owner="10000000-0000-4000-8000-00000000000"+(second?"2":"1");
  let inquiry=null;
  let charge=null;
  let accepted=null;
  let issued=null;
  const calls=[];
  const customer=(name,args)=>{
    assert.equal(args.p_customer,owner);
    calls.push(name);
    if (name==="dk_submit_quote_request") {
      assert.equal(inquiry,null);
      const receipt=query(owner,`select public.dk_submit_quote_request(p->'p_request',(p->>'p_customer')::uuid) from request`,args);
      assert.equal(receipt.linked,true);
      assert.match(receipt.id,/^[0-9a-f-]{36}$/);
      inquiry=receipt.id;
      return receipt;
    }
    assert.ok(inquiry);
    assert.equal(args.p_inquiry_id,inquiry);
    if (name==="dk_my_store_quotes") {
      const data=query(owner,`select public.dk_my_store_quotes((p->>'p_customer')::uuid,(p->>'p_inquiry_id')::uuid) from request`,args);
      assert.doesNotMatch(JSON.stringify(data),/QA_INTERNAL|QA_HIDDEN|schedule_note|admin_memo|full_transcript/);
      return data;
    }
    if (name==="dk_checkout_store_quote") {
      assert.equal(charge,null);
      assert.equal(args.p_revision,issued.revision);
      charge=args;
      accepted=checkout(args);
      return accepted;
    }
    throw new Error("Unexpected customer call");
  };
  const checkout=args=>query(owner,`select public.dk_checkout_store_quote(
    (p->>'p_inquiry_id')::uuid,(p->>'p_revision')::integer,(p->>'p_customer')::uuid,p->'p_form') from request`,args);
  const admin=(name,args)=>{
    assert.ok(inquiry);
    if (name==="qa_read_inquiry") {
      return query(operator,`select to_jsonb(i) from public.inquiries i,request
        where i.id=(p->>'id')::uuid and dk_quote_private.require_operator()=:'actor'::uuid`,{id:inquiry},true);
    }
    if (name==="dk_list_inquiry_quotes") {
      return query(operator,`select coalesce(jsonb_agg(dk_quote_private.quote_result(q)), '[]'::jsonb)
        from dk_quote_private.inquiry_quotes q,request
        where q.inquiry_id=(p->>'id')::uuid and dk_quote_private.require_operator()=:'actor'::uuid`,{id:inquiry},true);
    }
    assert.equal(args.p_inquiry_id,inquiry);
    if (name==="dk_inquiry_checkout_status") {
      return query(operator,`select public.dk_inquiry_checkout_status((p->>'p_inquiry_id')::uuid) from request`,args);
    }
    if (name==="dk_save_inquiry_quote") {
      assert.equal(args.p_stage,"quoted");
      assert.equal(args.p_revision,0);
      issued=query(operator,`select public.qa_save((p->>'p_inquiry_id')::uuid,(p->>'p_revision')::integer,p->'p_quote',p->>'p_stage') from request`,args);
      return issued;
    }
    throw new Error("Unexpected operator call");
  };
  return {
    customer,admin,calls,
    get inquiry(){return inquiry;},get issued(){return issued;},get accepted(){return accepted;},get charge(){return charge;},
    replay(){assert.ok(accepted);return checkout(charge);},
    converted(){return customer("dk_my_store_quotes",{p_customer:owner,p_inquiry_id:inquiry})[0];},
    countOrders(){
      return query(operator,`select to_jsonb(count(*)) from public.orders o,request
        where o.user_id=(p->>'owner')::uuid and dk_quote_private.require_operator()=:'actor'::uuid`,{owner},true);
    }
  };
}
