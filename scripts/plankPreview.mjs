import sharp from 'sharp';

// A joint across a strip changes most pixels on the same scan line.
// Sample the longest uninterrupted section to avoid baking in extra seams.
function clearRun(data,width,height,left,right) {
  const cuts=[2];
  for(let y=4;y<height-3;y++) {
    let sum=0;
    for(let x=left;x<right;x++) {
      const i=(y*width+x)*3;
      sum+=data[i+1]-data[i+1-width*3];
    }
    if (Math.abs(sum)>5*(right-left)) cuts.push(y);
  }
  cuts.push(height-2);
  let top=2,span=0;
  for(let i=1;i<cuts.length;i++) {
    const length=cuts[i]-cuts[i-1];
    if(length>span) { top=cuts[i-1]; span=length; }
  }
  return span>=height*0.23 ? [top+2,span-4] : [2,height-4];
}

export async function renderPlanks(input,{count=1,turn,ratio,stepCount=4,intact=false}) {
  if(turn===undefined) {
    const meta=await sharp(input).metadata();
    turn=meta.width>meta.height;
  }
  const {data,info}=await sharp(input).rotate(turn?90:0)
    .flatten({background:'#fff'}).toColourspace('srgb').removeAlpha().raw()
    .toBuffer({resolveWithObject:true});
  const {width,height}=info;
  const pitch=width/count;
  const margin=intact ? 0 : Math.max(2,Math.round(pitch*0.06));
  const strips=Array.from({length:count},(_,i)=>{
    const left=Math.round(i*pitch)+margin,right=Math.round((i+1)*pitch)-margin;
    const [top,span]=count===1 ? [2,height-4] : clearRun(data,width,height,left,right);
    return {left,right,top,span};
  });
  const side=1152;
  const columns=intact && ratio===1 ? 4 : intact && ratio<4 ? 8 : 12;
  const boardWidth=side/columns;
  const boardHeight=stepCount*Math.round(boardWidth*ratio/stepCount);
  const frame=Buffer.alloc(side*side*3);
  const raw={width,height,channels:3};
  for(let col=0;col<columns;col++) {
    const offset=(col%stepCount)*boardHeight/stepCount;
    for(let row=0;row*boardHeight-offset<side;row++) {
      const y0=row*boardHeight-offset;
      const s=strips[(col+row*3+Math.floor(col/count))%count];
      const sw=s.right-s.left;
      const cw=intact ? sw : Math.min(sw,Math.max(Math.ceil(sw*(count===1 ? 0.15 : 0.65)),Math.round(s.span*boardWidth/boardHeight)));
      const ch=intact ? s.span : Math.min(s.span,Math.round(cw*boardHeight/boardWidth));
      const left=s.left+Math.round((sw-cw)*((col*7+row*3)%13)/12);
      const top=s.top+Math.round((s.span-ch)*((col*3+row*7)%11)/10);
      const board=await sharp(data,{raw}).extract({left,top,width:cw,height:ch})
        .resize(boardWidth,boardHeight,{fit:'fill'}).raw().toBuffer();
      for(let y=Math.max(0,-y0);y<Math.min(boardHeight,side-y0);y++) {
        const i=((y+y0)*side+col*boardWidth)*3;
        board.copy(frame,i,y*boardWidth*3,(y+1)*boardWidth*3);
        const seam=y===0 || y===1;
        const end=i+(seam ? boardWidth*3 : 6);
        for(let j=i;j<end;j++) {
          const highlight=seam ? y===1 : j>=i+3;
          frame[j]=highlight ? frame[j]+(255-frame[j])*0.10 : frame[j]*0.81;
        }
      }
    }
  }
  return sharp(frame,{raw:{width:side,height:side,channels:3}}).webp({quality:91,effort:3}).toBuffer();
}

