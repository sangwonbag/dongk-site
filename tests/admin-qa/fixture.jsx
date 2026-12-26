import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import '../../src/pages/Admin/Inquiries.css';
import InquiryWorkspace from '../../src/pages/Admin/InquiryWorkspace.jsx';
const inquiry = {id:'qa-inquiry-1',name:'테스트업체',items:[
  {name:'센스타일 트랜디',code:'TS5548P',brand:'KCC',spec:'457.2 × 457.2mm',unit:'BOX',quantity:4}
]};
function SampleQuote() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('new');
  const [, setDirty] = useState(false);
  return <div className="inbox-panel"><div className="inbox-scroll">
    <InquiryWorkspace inquiry={{...inquiry,status}} onDirty={setDirty} onStatus={setStatus} busy={busy} setBusy={setBusy}/>
  </div></div>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><SampleQuote/></MemoryRouter>);
