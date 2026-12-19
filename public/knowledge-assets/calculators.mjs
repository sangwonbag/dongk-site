import { calculateTileQuantity } from './guideQuantity.mjs';
import { calculateWallpaper } from './wallpaper.mjs';
function val(v,min,max){if(String(v??'').trim()===''||!Number.isFinite(Number(v))||Number(v)<min||Number(v)>max)throw Error('입력값의 범위를 확인하세요.');return Number(v)}
const fmt=v=>Number(v).toLocaleString('ko-KR',{maximumFractionDigits:3});
export function calculate(type,d) {
  if(type==='decotile'){
    const r=calculateTileQuantity(d.area,d.box,d.waste);
    if(!r)throw Error('평수·박스 면적·여유율을 확인하세요.');
    return '필요 수량: '+fmt(r.boxes)+'박스\n순면적 '+fmt(r.netArea)+'㎡ · 여유 포함 '+fmt(r.orderArea)+'㎡';
  }
  if(type==='vinyl'){
    const l=val(d.length,.01,1000),w=val(d.width,.01,1000),roll=val(d.roll,.01,20),trim=val(d.trim,0,1000)/100;
    const strips=Math.ceil(w/roll-1e-10), cut=l+trim;
    return '필요 롤 재단 길이: '+fmt(strips*cut)+'m\n'+strips+'줄 × '+fmt(cut)+'m · 롤 폭 '+fmt(roll)+'m';
  }
  if(type==='wallpaper'){
    const walls=String(d.walls).split(',').map(v=>v.trim());
    if(walls.length>80)throw Error('벽은 80개 이하로 나누어 입력하세요.');
    const r=calculateWallpaper({...d,mode:'walls',walls});
    return r.rolls+'롤 · '+r.strips+'폭'+(r.extra?' + 여유 '+r.extra+'폭':'')+'\n롤당 '+r.yieldPerRoll+'폭 · 한 폭 '+fmt(r.cut/1000)+'m';
  }
  if(type==='freight'){
    const boxes=val(d.boxes,1,100000),kg=val(d.kg,.01,1000),pack=val(d.pack,0,100000),quote=val(d.quote,0,1000000000);
    if(!Number.isInteger(boxes))throw Error('박스 수는 정수로 입력하세요.');
    return '예상 총중량: '+fmt(boxes*kg+pack)+'kg\n'+(quote?'입력한 운송사 견적 '+fmt(quote)+'원 (박스당 약 '+fmt(quote/boxes)+'원)':'실제 운임 미확인 · 운송사 견적 필요');
  }
  throw Error('지원하지 않는 계산입니다.');
}
if(typeof document!=='undefined'){
  const form=document.querySelector('#calculator'),output=document.querySelector('#answer');
  if(form&&output){const run=()=>{try{output.textContent=calculate(form.dataset.type,Object.fromEntries(new FormData(form)))}catch(e){output.textContent=e.message}};form.addEventListener('submit',e=>{e.preventDefault();run()});run();}
}
