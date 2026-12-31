import { quoteArea } from '../../utils/quoteHandoff.mjs'
import { calculateWallpaper } from '../../data/wallpaper.js'

const sizes = [[1.06,15.6],[0.93,17.75],[0.53,12.5]]
const field = (name,label,value,min=0.001) => `<label>${label}<input name="${name}" type="number" min="${min}" step="any" inputmode="decimal" value="${value}" required></label>`
const template = `
<style>
:host{display:block;margin:24px auto;color:#183631;font:16px/1.6 system-ui,sans-serif;text-align:left;word-break:keep-all}
*{box-sizing:border-box;min-width:0}
section{padding:clamp(14px,4vw,32px);background:#f2f6f3;border-radius:20px;border:1px solid #dbe5de}
h2,p{margin:0 0 12px} h2{font-size:23px;letter-spacing:-1px}
label,small,p{font-size:14px}label{display:block;font-weight:600}
input,select,button{font:inherit;font-size:16px;padding:10px;border-radius:9px;background:white;border:1px solid #b9cdc5;color:inherit}
input,select{display:block;width:100%;margin-top:5px}
button{cursor:pointer;font-weight:600}button[aria-pressed=true],output{background:#124e45;color:white}
.grid,nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}
.row{display:flex;gap:10px;align-items:end;margin-bottom:8px}.row label{flex:1}
output{display:block;padding:20px;border-radius:14px;margin:18px 0 10px;overflow-wrap:anywhere}
strong{display:block;font-size:28px;letter-spacing:-1px}output small{display:block;color:#d8eee6;margin-top:6px}
output.error{background:#7c3627}small{display:block} [hidden]{display:none}
@media(max-width:410px){nav button{font-size:14px;padding:10px 3px}.grid label{display:flex;flex-direction:column;justify-content:end;font-size:13px}}
</style>
<section>
<h2>벽지 수량 계산기</h2>
<nav aria-label="측정 방식"><button data-mode="area">평수로 예상</button><button data-mode="walls">벽별 실측</button></nav>
<div id="area">${field('area','바닥 면적 (평)',15,0.01)}
<small>정사각형 한 칸의 네 벽만 계산합니다. 방과 복도가 나뉜 집은 벽별 실측을 선택하세요.</small></div>
<div id="walls" hidden><div id="rows"></div><button id="add">＋ 벽 추가</button></div>
<div style="margin-top:16px"><label>벽지 규격 예시<select name="size">
<option>실크 · 1.06 × 15.6 m</option><option>장폭 합지 · 0.93 × 17.75 m</option><option>소폭 합지 · 0.53 × 12.5 m</option><option>직접 입력</option></select></label></div>
<div class="grid">
${field('width','벽지 폭 (m)',1.06)}${field('length','롤 길이 (m)',15.6)}
${field('height','천장 높이 (m)',2.3)}${field('trim','위아래 여유 합계 (cm)',10,0)}
${field('repeat','세로 무늬 반복 (cm)',0,0)}${field('spare','추가 여유율 (%)',0,0)}
</div>
<small>무늬를 맞출 필요가 없으면 0을 입력하세요. 일자 맞춤은 한 폭 길이를 반복 간격의 배수로 올립니다. 엇갈림 맞춤과 롤 시작 무늬 손실은 별도로 확인하세요.</small>
<output aria-live="polite"></output>
<small>천장 도배 제외 · 문과 창 면적 포함 · 자투리 재사용 제외. 같은 품번과 높이끼리 계산하세요. 덧붙이는 이음은 실제 덮는 폭으로 입력하세요.</small>
</section>`

class WallpaperCalculator extends HTMLElement {
  constructor() {
    super()
    const root = this.attachShadow({mode:'open'})
    root.innerHTML = template
    const get = selector => root.querySelector(selector)
    const rows = get('#rows'), size = get('select'), out = get('output')
    let mode = 'area'
    let measured = false
    const publish = detail => this.dispatchEvent(new CustomEvent('wallquote', { detail }))
    function update() {
      const data = Object.fromEntries([...root.querySelectorAll('input')].map(el => [el.name,el.value]))
      const walls = [...rows.querySelectorAll('input')].map(el => el.value)
      try {
        const r = calculateWallpaper({...data, mode, walls})
        const total = r.sides.reduce((a,b)=>a+b,0)
        const basis = mode === 'area' ? '바닥 ' + Number(data.area) + '평' : '벽별 실측 합계 ' + (total/1000) + 'm'
        publish((mode === 'walls' || measured) ? {
          calculation: 'wallpaper',
          areaPyeong: mode === 'area' ? quoteArea(data.area) : '',
          requestMemo: '벽지 수량 검토 요청 · ' + basis + ', 높이 ' + Number(data.height) +
            'm, 규격 ' + Number(data.width) + '×' + Number(data.length) + 'm, 예상 ' + r.rolls + '롤 (천장 제외)'
        } : null)
        out.className = ''
        out.innerHTML = `<span>${mode === 'area' ? '간편 예상 · 한 변 약 '+(r.sides[0]/1000).toFixed(3)+' m' : '실측 기준'} · 총 ${(total/1000).toFixed(3)} m</span>
          <strong>${r.rolls}롤 · ${r.strips}폭${r.extra ? ' + 여유 '+r.extra+'폭' : ''}</strong>
          <small>벽별 ${r.counts.join(' + ')}폭<br>한 폭 ${r.cut/1000} m · 롤당 ${r.yieldPerRoll}폭 · 추가 여유 반영 후 ${r.left}폭 남음</small>`
      } catch (error) {
        publish(null)
        out.className = 'error'
        out.textContent = error.message
      }
    }
    function renumber() {
      Array.from(rows.children).forEach((row,i)=>{
        row.querySelector('label').firstChild.nodeValue = '벽 '+(i+1)+' 길이 (m)'
        const remove = row.querySelector('button')
        remove.hidden = rows.children.length === 1
        remove.setAttribute('aria-label','벽 '+(i+1)+' 삭제')
      })
      update()
    }
    function add() {
      const row = document.createElement('div')
      row.className = 'row'
      row.innerHTML = field('wall','벽 길이 (m)','')+'<button>삭제</button>'
      row.querySelector('button').onclick = () => { row.remove(); renumber() }
      rows.append(row)
      renumber()
      row.querySelector('input').focus()
    }
    get('#add').onclick = add
    add()
    function switchMode(value) {
      mode = value
      for (const btn of root.querySelectorAll('[data-mode]')) {
        const active = btn.dataset.mode === mode
        btn.setAttribute('aria-pressed',String(active))
        get('#'+btn.dataset.mode).hidden = !active
        btn.onclick = () => switchMode(btn.dataset.mode)
      }
      update()
    }
    root.addEventListener('input', e=>{
      if (e.target.name === 'area') measured = true
      if (e.target === size) {
        const pair = sizes[size.selectedIndex]
        if (pair) {
          get('[name=width]').value = pair[0]
          get('[name=length]').value = pair[1]
        }
      } else if (['width','length'].includes(e.target.name)) size.selectedIndex = sizes.length
      update()
    })
    switchMode(mode)
  }
}
if (!customElements.get('dk-wallpaper')) customElements.define('dk-wallpaper', WallpaperCalculator)
