// Remove only exactly adjacent repeated words/phrases in generated SEO labels.
// No fuzzy matching, brand guessing, SKU suffix collapsing or product edits.
export function dedupeAdjacentSeoText(value) {
  const words=String(value??'').trim().split(/\s+/).filter(Boolean),out=[];
  for(const word of words){
    out.push(word);
    for(let n=Math.min(4,Math.floor(out.length/2));n>=1;n--){
      const end=out.length, a=out.slice(end-2*n,end-n), b=out.slice(end-n);
      if(a.every((v,i)=>v.toLocaleLowerCase()===b[i].toLocaleLowerCase())){
        out.splice(end-n,n);break;
      }
    }
  }
  return out.join(' ');
}
