// Reviewed source sheets. Count the parallel boards in each print before
// sampling it. Keep patterned tiles intact when the motif is part of a tile.
export function decoWood(path) {
  const code = path.split('/').at(-1).split('.')[0].replace(/\s/g,'').toUpperCase();
  const horizontal=(count,ratio=5.2)=>({count,turn:true,ratio});
  const vertical=(count=1,ratio=5.2)=>({count,turn:false,ratio});
  const motif=ratio=>({intact:true,ratio});
  if(path.includes('/catalog-20261221/') && /^B5\d{3}B$/.test(code)) return horizontal(2,6.85);
  if(path.includes('/yuseong-fineo-unique/') && /^F(WU|HW)\d{4}$/.test(code))
    return horizontal(6,code.startsWith('FHW')?9.2:6.85);
  if(!path.includes('/materials/데코타일/')) return null;
  const brand=path.split('/')[5];
  switch(brand) {
    case 'KCC':
      if(/^B5\d{3}[BF]$/.test(code)) return horizontal(2,6.8);
      if(path.includes('프로 우드')) return horizontal(2);
      if(/^TW\d{4}G$/.test(code)) return horizontal(3);
      break;
    case 'LX':
      if(/^DEW[24]\d{3}/.test(code)) return vertical(3,5.2);
      if(code.startsWith('DET6523')) return motif(1);
      if(/^HOW003[2-7]/.test(code)) return vertical(12,6);
      if(/^ZOW\d+/.test(code)) return vertical(3,8);
      if(/^DBW\d+/.test(code)) return horizontal(2);
      if(/^PTW796[14]/.test(code)) return motif(3.05);
      if(/^PTW790[24]/.test(code)) return vertical(4,6.66);
      break;
    case '녹수':
      if(code==='NOW-3061') return {intact:true,turn:true,ratio:3.3};
      // NOT stone samples also appear inside the 우드450 directory.
      if(/^(SGW|NEH|NOW|NPW)-?\d+/.test(code) && path.includes('우드')) return vertical();
      break;
    case '대진':
      if(/^HOU00(01|02|04|12|2[123])$/.test(code)) return horizontal(2,5);
      if(/^DW\d+R?$/.test(code)) {
        if(path.endsWith('.webp')) return horizontal(4,5);
        if(/^DW530/.test(code)) return horizontal(2,5);
        return {count:1,ratio:5};
      }
      break;
    case '동신':
      if(/^CH570[01]$/.test(code)) return horizontal(2,4.2);
      if(/^CH570[2-6]$/.test(code)) return vertical(2,4.2);
      if(path.includes('우드') && /^(AH|AB)\d+/.test(code)) return horizontal(4);
      break;
    case '재영':
      if(path.includes('우드') && /^P\d+$/.test(code)) return vertical();
      break;
    case '유성':
      if(/^FWM880[13]$/.test(code)) return motif(6.85);
      break;
    case '현대':
      if(/^(RT-320[1-9]|MTW\d{4}|352[12]|3532|490[12]|497[45]|4982)$/.test(code)) return vertical();
      if(/^(RT-520[1-3]|9843)$/.test(code)) return motif(1);
      break;
  }
  return null;
}
