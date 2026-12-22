// Merge inline text fragments by visual line; never bridge a sizable gap.
export function mergeLineRects(rects){
  const valid=rects.filter(r=>r.width>0&&r.height>0)
    .map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}))
    .sort((a,b)=>(a.top+a.bottom-b.top-b.bottom)/2||a.left-b.left);
  const lines=[];
  for(const r of valid){
    const line=lines.find(l=>{
      const overlap=Math.min(l.bottom,r.bottom)-Math.max(l.top,r.top);
      return overlap>Math.min(l.bottom-l.top,r.bottom-r.top)*.55;
    });
    if(line){line.parts.push(r);line.top=Math.min(line.top,r.top);line.bottom=Math.max(line.bottom,r.bottom)}
    else lines.push({top:r.top,bottom:r.bottom,parts:[r]});
  }
  const result=[];
  for(const line of lines){
    const parts=line.parts.sort((a,b)=>a.left-b.left);
    let group=null;
    for(const r of parts){
      if(group&&r.left<=group.right+1.5){group.right=Math.max(group.right,r.right);group.top=Math.min(group.top,r.top);group.bottom=Math.max(group.bottom,r.bottom)}
      else {group={...r};result.push(group)}
    }
  }
  return result;
}
export function paddedRect(r,clip,lineHeight){
  const height=r.bottom-r.top;
  // Increase glyph-box height by 38%, capped at 4 CSS pixels each side.
  // Never consume more than available line spacing.
  const pad=Math.max(0,Math.min(4,Math.max(2,height*.19),Number.isFinite(lineHeight)?Math.max(0,(lineHeight-height)/2+1):4));
  const left=Math.max(clip.left,r.left),right=Math.min(clip.right,r.right);
  const top=Math.max(clip.top,r.top-pad),bottom=Math.min(clip.bottom,r.bottom+pad);
  return right>left&&bottom>top?{left,right,top,bottom,width:right-left,height:bottom-top}:null;
}
