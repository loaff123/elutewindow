import {at,solve} from "../engine.mjs"
import {cases} from "../cases.mjs"
import assert from "node:assert/strict"
import {cpus} from "node:os"

const seed=917664
let state=seed
function rand(){
  state=(Math.imul(state,1664525)+1013904223)>>>0
  return state/4294967296
}
function random(){
  const peaks=Array.from({length:3+Math.floor(5*rand())},(_,i)=>({
    name:"P"+i,a:.35+rand()*1.8,b:-1.6+1.9*rand()
  }))
  return {...cases[0].input,peaks,drift:rand(),error:rand()*.03,
    plates:Math.floor(4000+rand()*15000),target:.8+rand()*2,cap:7+rand()*30}
}
// Both screens can test the exact time-limited ends as a courtesy.
// Every probe has the same continuous error model and time ceiling.
function screen({input,domain,windows,best},step){
  const start=performance.now()
  const [l,r]=domain
  const ids=new Set([l,r])
  for(let j=Math.ceil(l/step);j*step<=r;j++)ids.add(j*step)
  let max=0
  const hit=new Set()
  for(const x of ids){
    const p=at(input,x)
    assert(p.last<=input.cap+1e-8)
    max=Math.max(max,p.rs)
    if(p.rs>=input.target){
      const k=windows.findIndex(([a,b])=>x>=a-1e-8&&x<=b+1e-8)
      assert(k>=0)
      hit.add(k)
    }
  }
  const loss=best.rs-max
  assert(loss>=-2e-7)
  return {points:ids.size,missed:windows.length-hit.size,loss,ms:performance.now()-start}
}
function exercise(input){
  const start=performance.now(),r=solve(input)
  const ms=performance.now()-start
  return {n:r.windows.length,rs:r.best.rs,ms,whole:screen(r,1),tenth:screen(r,.1)}
}
const dense={...cases[0].input,peaks:Array.from({length:32},(_,j)=>({
  name:"P"+j,a:3.8-j*.103,b:1.7-j*.103})),cap:5000,plates:50000,drift:.5,error:.005}
const samples=[]
let peak
for(let j=0;j<=16;j++){
  const start=performance.now(),r=solve(dense),ms=performance.now()-start
  assert(r.status==="ok"&&r.windows.length===1)
  if(j)samples.push(ms)
  peak=r.best.rs
}
const peakMiB=process.resourceUsage().maxRSS/1024
const p95ms=samples.slice().sort((a,b)=>a-b)[Math.ceil(samples.length*.95)-1]
const narrow=exercise(cases[1].input)
assert.equal(narrow.whole.missed,1)
const panel=Array.from({length:160},()=>exercise(random()))
const sum=f=>panel.reduce((a,t)=>a+f(t),0)
const summary={n:panel.length,feasible:sum(t=>+(t.n>0)),windows:sum(t=>t.n),solverMs:sum(t=>t.ms)}
for(const k of ["whole","tenth"])summary[k]={
  missed:sum(t=>t[k].missed),falseEmpty:sum(t=>+(t.n>0&&t[k].missed===t.n)),
  tiesWithinOneMillionth:sum(t=>+(t[k].loss<=1e-6)),maxLoss:Math.max(...panel.map(t=>t[k].loss)),
  ms:sum(t=>t[k].ms),probes:sum(t=>t[k].points)}
console.log(JSON.stringify({node:process.version,platform:process.platform,cpu:cpus()[0].model,
  seed,peakMiB,p95ms,samples,peak,narrow,summary,panel},null,2))
assert(peakMiB<300&&p95ms<1000)
