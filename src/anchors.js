// Text-quote anchors with conservative matching when messages rerender.
export function anchor(text, start, end) {
  return { start, end, quote: text.slice(start, end),
    before: text.slice(Math.max(0, start - 48), start),
    after: text.slice(end, end + 48) };
}
function commonSuffix(a,b) {
  let n=0; while(n<a.length&&n<b.length&&a[a.length-1-n]===b[b.length-1-n])n++; return n;
}
function commonPrefix(a,b) {
  let n=0; while(n<a.length&&n<b.length&&a[n]===b[n])n++; return n;
}
export function resolve(text, a) {
  if (!a.quote) return null;
  const candidates=[];
  for(let i=text.indexOf(a.quote);i!==-1;i=text.indexOf(a.quote,i+1)){
    const e=i+a.quote.length;
    const score=commonSuffix(a.before,text.slice(Math.max(0,i-a.before.length),i))+
      commonPrefix(a.after,text.slice(e,e+a.after.length));
    candidates.push({start:i,end:e,score});
  }
  if(candidates.length===1)return candidates[0];
  candidates.sort((a,b)=>b.score-a.score);
  if(candidates.length&&candidates[0].score>0&&candidates[0].score>candidates[1].score)return candidates[0];
  if(candidates.length&&a.before===''&&a.after===''&&text===a.quote)return {start:0,end:text.length};
  return null; // Never guess between indistinguishable repeated phrases.
}
export function overlap(a,b){return a.start<b.end&&b.start<a.end}
