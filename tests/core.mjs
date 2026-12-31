import {solve,at,csv} from "../engine.mjs"
import {cases} from "../cases.mjs"
import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {mkdirSync,writeFileSync} from "node:fs"
const base=cases[0].input
const check=cases.map(({en,input},j)=>{
  const r=solve(input)
  assert.equal(r.status,["ok","ok","target","time","ok"][j])
  if(r.best)assert.deepEqual(r.best,at(input,r.best.x))
  const rows=csv(r).trim().split("\r\n")
  assert.equal(rows.length,1+Math.max(1,r.windows.length))
  for(const row of rows)assert.equal(row.split(",").length,8)
  for(const [l,h] of r.windows)for(const x of [l,(h+l)/2,h]){
    const p=at(input,x)
    assert(p.last<=input.cap+1e-8&&p.rs>=input.target-1e-8)
  }
  return {en,status:r.status,windows:r.windows,x:r.best?.x,rs:r.best?.rs}
})
assert.equal(check[0].windows.length,2)
assert(check[1].windows[0][0]>56&&check[1].windows[0][1]<57)
const test=(a,b,props={})=>({...base,cap:100000,drift:0,error:0,
  peaks:[{name:"A",a:a[0],b:a[1]},{name:"B",a:b[0],b:b[1]}],...props})
const flat=test([3,3],[1,1],{lo:0,hi:100,plates:529,target:11.25})
assert.deepEqual(solve(flat).windows,[[0,100]])
const tangent=test([.25,-.25],[.375,-2.375],{plates:961,target:4.5})
const [[a,b]]=solve(tangent).windows
assert(a===b&&Math.abs(a-45)<1e-8)
assert.equal(solve({...tangent,target:4.50000001}).windows.length,0)
assert.deepEqual(solve(test([4,1],[-4,-4],{lo:0,hi:47,cap:11})).windows,[[47,47]])
const single=solve({...flat,lo:.1,hi:1.2,drift:.55})
assert.equal(single.status,"ok")
assert.equal(single.windows[0][0],single.windows[0][1])
const reversal=test([2,-2],[0,0],{drift:10,error:.01})
const p=at(reversal,40)
assert.equal(p.rs,0)
assert.equal(p.witness.blend,45)
assert.equal(p.witness.peaks[0].time,p.witness.peaks[1].time)
// Shared blend drift matters. Two overlapping marginal time intervals
// need not imply coelution under a single mixture.
const common=at(test([2,0],[1.9,-.1],{drift:10}),45)
assert(common.peaks[0].low<common.peaks[1].high&&common.rs>1.5)
const bad=[null,[],{},...Object.entries({lo:-1,hi:20.5,plates:100.1,cap:0,dead:-2,error:.51,target:0,drift:26,foo:1,
  peaks:null}).map(([k,v])=>({...base,[k]:v})),...["<script>","=D2"," A","B","A ","q\n","a".repeat(21)].map(name=>({...base,peaks:[{name,a:1,b:0},base.peaks[1]]})),
  {...base,peaks:[base.peaks[0]]},{...base,peaks:Array(33).fill(base.peaks[0])},
  test([0,1],[1,0]),test([4.01,0],[1,0]),test([NaN,0],[1,0]),test([1,-5],[1,0])]
for(const i of bad)assert.throws(()=>solve(i))
assert.throws(()=>at(base,20))
const cli=(op,input)=>spawnSync(process.execPath,["cli.mjs",op],{input,encoding:"utf8"})
const raw=JSON.stringify(base)
for(const text of [raw.replace('"drift":0.5','"drift":-1e-400'),raw.replace('10000','10000.0000000000001'),
  raw.replace('"lo":20','"lo":20,"l\\u006f":21')," ".repeat(2097153),Buffer.from([255])])assert.equal(cli("-",text).status,1)
const broken=structuredClone(single)
broken.windows[0][0]+=5e-9
mkdirSync("dist",{recursive:true})
writeFileSync("dist/broken.json",JSON.stringify(broken))
const fail=cli("--verify",JSON.stringify(broken))
assert.equal(fail.status,1);assert.match(fail.stderr,/Report differs from replay/)
assert.deepEqual(JSON.parse(cli("--probe",JSON.stringify({input:reversal,x:40})).stdout),p)
console.log(JSON.stringify({check,tangent:[a,b],commonRs:common.rs,reversal:p.witness.blend,
  malformed:bad.length,cliRejections:5,negative:fail.stderr.trim()},null,2))
