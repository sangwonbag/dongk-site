import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter, Routes, Route, useLocation, useNavigate} from 'react-router-dom';
import OrderHistory from '../../src/pages/Cart/OrderHistory.jsx';
import {seedQuoteItems, quotePayloadItems} from '../../src/utils/quickOrder.mjs';

function Destination() {
  const {state,pathname}=useLocation();
  const navigate=useNavigate();
  const inquiry=pathname==='/estimate/request' ? quotePayloadItems(seedQuoteItems(state, [{id:'must-not-leak'}])) : [];
  return <>
    <button onClick={()=>navigate('/orders',{state:{reorderDraft:state.reorderDraft}})}>다시 선택</button>
    <button onClick={()=>navigate(-1)}>브라우저 뒤로</button>
    {pathname==='/checkout' && <button onClick={()=>navigate('/estimate/request',{state:{quoteItems:[...state.reorderItems,...state.remainingQuoteItems],reorderDraft:state.reorderDraft}})}>결제에서 견적문의</button>}
    <pre data-testid="route-state">{JSON.stringify({...state,inquiry})}</pre>
  </>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/orders']}>
  <Routes>
    <Route path="/orders" element={<OrderHistory/>}/>
    <Route path="/checkout" element={<Destination/>}/>
    <Route path="/estimate/request" element={<Destination/>}/>
  </Routes>
</MemoryRouter>);
