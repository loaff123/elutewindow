// All composition coordinates are in percentage points.
function check(condition,message){
  if(!condition)throw Error(message)
}
const range=(x,l,h)=>Number.isFinite(x)&&x>=l&&x<=h
const keys=(obj,list)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&
  Object.keys(obj).length===list.length&&list.every(k=>Object.hasOwn(obj,k))
const fields=["lo","hi","plates","dead","cap","target","drift","error","peaks"]
function prepare(input){
  check(keys(input,fields),"Unexpected or missing input field")
  const {lo,hi,plates,dead,cap,target,drift,error,peaks}=input
  check(range(lo,0,99)&&range(hi,lo+1,100),"Use a range of at least 1 percentage point")
  check(Number.isInteger(plates)&&range(plates,100,200000),"Use 100–200000 plates")
  check(range(dead,.01,100)&&range(cap,.01,100000),"Check time bounds")
  check(range(drift,0,(hi-lo)/2+1e-13)&&range(error,0,.5)&&range(target,.01,20),"Check drift, error and target")
  check(Array.isArray(peaks)&&range(peaks.length,2,32),"Use 2–32 peaks")
  const names=new Set()
  const lines=Array.from(peaks,p=>{
    check(keys(p,["name","a","b"])&&typeof p.name==="string"&&
      /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,19}$/.test(p.name)&&p.name.trim()===p.name&&!names.has(p.name),"Invalid or repeated peak name")
    names.add(p.name)
    check(range(p.a,-4,4)&&range(p.b,-4,p.a),"Endpoints must be nonincreasing within -4 to 4")
    const rate=(p.a-p.b)/(hi-lo)
    return {...p,rate,log:x=>x<=lo?p.a:x>=hi?p.b:p.a-rate*(x-lo)}
  })
  return {lines,scale:Math.sqrt(plates)/2}
}
const time=(log,dead)=>dead*(1+10**log)
const logT=log=>Math.log1p(10**log)
const gap=(late,early)=>logT(late)-logT(early)

export function at(input,x){
  const model=prepare(input)
  check(range(x,input.lo+input.drift-1e-11,input.hi-input.drift+1e-11),"Outside the drift-safe interval")
  return probe(input,model,x)
}
function probe({dead,drift,error},{lines,scale},x){
  const peaks=lines.map(l=>{
    const t=time(l.log(x),dead)
    return {name:l.name,time:t,low:time(l.log(x+drift)-error,dead),
      high:time(l.log(x-drift)+error,dead),width:2*t/scale}
  })
  let worst=Infinity,nominal=Infinity,pair,blend,offset
  for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++){
    let a=lines[i],b=lines[j]
    if(a.log(x)<b.log(x))[a,b]=[b,a]
    nominal=Math.min(nominal,gap(a.log(x),b.log(x)))
    const margin=y=>gap(a.log(y)-error,b.log(y)+error)
    const left=margin(x-drift),right=margin(x+drift)
    const bound=Math.max(0,Math.min(left,right))
    if(bound<worst){
      worst=bound
      pair=[b.name,a.name]
      blend=left<=right?x-drift:x+drift
      offset=error
      if(!bound){
        // Return an actual coelution. Do not merely swap the two peaks
        // past each other at an error-box corner.
        const delta=y=>a.log(y)-b.log(y)
        if(delta(blend)<0){
          const d=delta(x)
          blend=x+(blend-x)*d/(d-delta(blend))
        }
        offset=Math.max(0,Math.min(error,delta(blend)/2))
      }
    }
  }
  const witness={blend,offset,peaks:lines.map((l,j)=>{
    const shift=l.name===pair[0]?offset:l.name===pair[1]?-offset:0
    const t=time(l.log(blend)+shift,dead)
    return {...peaks[j],time:t,width:2*t/scale}
  })}
  return {x,witness,rs:scale*Math.tanh(worst/2),nominal:scale*Math.tanh(nominal/2),pair,
    last:Math.max(...peaks.map(p=>p.high)),peaks}
}

// Bisect from a failing point towards a passing point. Works in both directions.
function boundary(out,inside,pass){
  for(let j=0;j<55;j++){
    const m=(out+inside)/2
    if(m===out||m===inside)break
    if(pass(m))inside=m
    else out=m
  }
  return inside
}

// Where late > early, log(t_late/t_early) has at most one peak.
// Its derivative has the sign of the decreasing expression below.
function lobe(late,early,{lo,hi,error}){
  const a=x=>late.log(x)-error,b=x=>early.log(x)+error
  const ordered=x=>a(x)>b(x)
  if(!ordered(lo)&&!ordered(hi))return null
  const l=ordered(lo)?lo:boundary(lo,hi,ordered)
  const r=ordered(hi)?hi:boundary(hi,lo,ordered)
  const slope=x=>early.rate*(1+10**-a(x))-late.rate*(1+10**-b(x))
  const peak=slope(l)<=0?l:slope(r)>=0?r:boundary(l,r,x=>slope(x)<=0)
  const score=x=>gap(a(x),b(x))
  const top=score(peak),left=score(l),right=score(r)
  return {top,span(level,drift){
    // Avoid losing equality at a maximum or on a flat segment.
    if(top+1e-14<level)return null
    if(!drift&&peak>l&&peak<r&&Math.abs(top-level)<1e-14&&Math.max(left,right)+1e-14<level)return [peak,peak]
    level=Math.min(top,level)
    const ok=x=>score(x)>=level
    const from=(left+1e-14>=level?l:boundary(l,peak,ok))+drift
    const to=(right+1e-14>=level?r:boundary(r,peak,ok))-drift
    if(from>to+1e-12)return null
    return from>to?[(from+to)/2,(from+to)/2]:[from,to]
  }}
}
function intersect(a,b){
  const out=[]
  for(let i=0,j=0;i<a.length&&j<b.length;){
    const start=Math.max(a[i][0],b[j][0]),end=Math.min(a[i][1],b[j][1])
    if(start<=end)out.push([start,end])
    else if(start-end<=1e-12)out.push([(start+end)/2,(start+end)/2])
    if(a[i][1]<b[j][1])i++
    else j++
  }
  return out
}
export function solve(input){
  const model=prepare(input),{lines,scale}=model
  const {lo,hi,cap,drift,error,dead,target}=input
  const end=hi-drift,start=Math.min(lo+drift,end)
  const fast=x=>lines.every(l=>time(l.log(x-drift)+error,dead)<=cap)
  const onCap=x=>lines.every(l=>time(l.log(x-drift)+error,dead)<=cap*(1+2e-14))
  if(!onCap(end))return {input,windows:[],best:null,domain:null,status:"time"}
  const domain=[onCap(start)?start:fast(end)?boundary(start,end,fast):end,end]
  const pairs=[]
  for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++){
    const a=lines[i],b=lines[j]
    const options=[lobe(a,b,input),lobe(b,a,input)].filter(Boolean)
    pairs.push({options,top:Math.max(0,...options.map(p=>p.top))})
  }
  pairs.sort((a,b)=>a.top-b.top)
  function feasible(rs){
    if(rs>=scale)return []
    const level=2*Math.atanh(rs/scale)
    let valid=[domain]
    for(const {options} of pairs){
      const intervals=options.map(p=>p.span(level,drift)).filter(Boolean).sort((a,b)=>a[0]-b[0])
      valid=intersect(valid,intervals)
      if(!valid.length)break
    }
    return valid
  }
  const windows=feasible(target)
  let low=0,high=scale,sites=[domain]
  for(let j=0;j<46;j++){
    const mid=(low+high)/2,v=feasible(mid)
    if(v.length){sites=v;low=mid}
    else high=mid
  }
  if(windows.length&&low<target)sites=windows
  const [l,r]=sites.reduce((a,b)=>b[1]-b[0]>a[1]-a[0]?b:a)
  const best=probe(input,model,(l+r)/2)
  check(Math.abs(best.rs-low)<1e-7,"Numerical resolution mismatch")
  return {input,windows,domain,best,status:windows.length?"ok":"target"}
}
export function csv(result){
  const {input,windows,status}=result
  const out=["status,from_pct_B,to_pct_B,mid_pct_B,min_Rs_at_mid,latest_min_at_mid,first_peak,second_peak"]
  if(!windows.length)out.push(status+",,,,,,,")
  for(const [a,b] of windows){
    const p=at(input,(a+b)/2)
    out.push([status,a,b,p.x,p.rs,p.last,...p.pair].join(","))
  }
  return out.join("\r\n")+"\r\n"
}
