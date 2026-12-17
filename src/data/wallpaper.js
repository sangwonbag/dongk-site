// Dimensions in metres except for the two centimetre fields. Resolve to millimetres.
export function calculateWallpaper({ mode, area, walls, height, width, length, repeat, trim, spare }) {
  function read(value, label, scale = 1000, min = 1, max = 1000000) {
    const n = Number(value) * scale
    if (String(value ?? '').trim() === '' || !Number.isFinite(n) || n < min || n > max ||
        Math.abs(n - Math.round(n)) > 1e-7)
      throw new Error(label + ' 값을 확인하세요. ' + (scale === 1 ? '0~100 사이 정수를 입력하세요.' :
        scale === 100 ? '0.01~10,000평까지 입력하세요.' : (min ? '0보다 큰' : '0 이상의') + ' 길이를 mm 단위까지 입력하세요.'))
    return Math.round(n)
  }
  const w = read(width, '벽지 폭'), roll = read(length, '롤 길이')
  const drop = read(height, '천장 높이') + read(trim, '재단 여유', 10, 0)
  const pitch = read(repeat, '무늬 반복', 10, 0)
  const cut = pitch ? Math.ceil(drop / pitch) * pitch : drop
  const yieldPerRoll = Math.floor(roll / cut)
  if (!yieldPerRoll) throw new Error('한 폭의 재단 길이가 롤보다 깁니다. 높이와 규격을 확인하세요.')
  const sides = mode === 'area'
    ? Array(4).fill(Math.sqrt(read(area, '평수', 100) * 4 / 121) * 1000)
    : walls.map((v,i) => read(v, '벽 ' + (i+1)))
  if (!sides.length) throw new Error('벽 길이를 입력하세요.')
  const counts = sides.map(s => Math.ceil(s / w - 1e-10))
  const strips = counts.reduce((a,b) => a+b, 0)
  const extra = Math.ceil(strips * read(spare, '추가 여유율', 1, 0, 100) / 100)
  const rolls = Math.ceil((strips + extra) / yieldPerRoll)
  return { sides, counts, strips, extra, rolls, yieldPerRoll, cut, left: rolls * yieldPerRoll - strips - extra }
}
