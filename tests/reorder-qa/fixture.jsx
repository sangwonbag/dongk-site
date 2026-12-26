import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter, Routes, Route, useLocation} from 'react-router-dom';
import ReorderPanel from '../../src/pages/Cart/ReorderPanel.jsx';
import '../../src/pages/Cart/OrderHistory.css';
const order={id:'sample-order',order_items:[
  {id:'i1',product_name:'KCC 센스타일 트랜디 TS5548P',product_code:'TS5548P',brand:'KCC',category:'데코타일',spec:'457.2x457.2mm',unit:'BOX',quantity:3,unit_price:11000},
  {id:'i2',product_name:'동신 샘플 자재',product_code:'AH6105',brand:'동신',category:'데코타일',spec:'600x600mm',unit:'BOX',quantity:2,unit_price:22000}
]};
function Sample(){const [open,setOpen]=useState(false);return <main className="qa-frame"><h1>샘플 고객 주문내역</h1><div className="order-card-wrapper"><div className="order-reorder-action"><button className="order-reorder-button" onClick={()=>setOpen(x=>!x)}>다시 주문</button></div>{open&&<ReorderPanel order={order} ownerId="qa-sample-customer" onClose={()=>setOpen(false)}/>}</div></main>}
function Captured(){const {state}=useLocation();return <pre data-testid="route-state">{JSON.stringify(state)}</pre>}
createRoot(document.getElementById('root')).render(<MemoryRouter><Routes><Route path="/" element={<Sample/>}/><Route path="/checkout" element={<Captured/>}/><Route path="/estimate/request" element={<Captured/>}/></Routes></MemoryRouter>);
