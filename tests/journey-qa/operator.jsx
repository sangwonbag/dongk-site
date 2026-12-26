import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {MemoryRouter} from "react-router-dom";
import {readInquiry} from "../../src/utils/inquiryInbox.js";
import "../../src/pages/Admin/Inquiries.css";
import InquiryWorkspace from "../../src/pages/Admin/InquiryWorkspace.jsx";

function Workspace({inquiry}) {
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState(inquiry.status);
  const [,setDirty]=useState(false);
  return <div className="inbox-panel"><div className="inbox-scroll">
    <InquiryWorkspace inquiry={{...inquiry,status}} onDirty={setDirty} onStatus={setStatus} busy={busy} setBusy={setBusy}/>
  </div></div>;
}
window.journeyPg("qa_read_inquiry",{}).then(row=>{
  createRoot(document.getElementById("root")).render(
    <MemoryRouter><Workspace inquiry={readInquiry(row)}/></MemoryRouter>
  );
});
