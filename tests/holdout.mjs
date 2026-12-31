import {readFileSync,writeFileSync,mkdirSync} from "node:fs"
import assert from "node:assert/strict"
import {solve,at} from "../engine.mjs"
const {pctB,log10k,source,terms,credit}=JSON.parse(readFileSync("data/retention.json"))
const trials=[]
mkdirSync("dist",{recursive:true})
for(let j=1;j<pctB.length-1;j++){
  const x=pctB[j]
  const peaks=Object.entries(log10k).map(([name,r])=>({name,a:r[j-1],b:r[j+1]}))
  const input={lo:pctB[j-1],hi:pctB[j+1],plates:10000,cap:100,dead:1,target:1.5,drift:0,error:0,peaks}
  const predicted=at(input,x)
  const residuals=peaks.map(p=>(p.a+p.b)/2-log10k[p.name][j])
  // Only log k is observed. Hold-up time and plate count are assumptions.
  const [u,v]=peaks.map(p=>1+10**log10k[p.name][j])
  const implied=Math.sqrt(input.plates)/2*Math.abs(u-v)/(u+v)
  const pass=solve(input).windows.some(([l,r])=>l<=x&&x<=r)
  assert.equal(pass,predicted.rs>=input.target)
  const radius=Math.max(...residuals.map(Math.abs))
  const postHoc=at({...input,error:radius},x).rs
  assert(postHoc<=implied+1e-10)
  trials.push({x,predictedRs:predicted.rs,heldOutImpliedRs:implied,residuals,postHoc,pass,impliedPass:implied>=input.target})
  writeFileSync("dist/holdout-"+x+".json",JSON.stringify(input,null,2))
}
const errors=trials.flatMap(t=>t.residuals.map(Math.abs))
assert.equal(trials.filter(t=>t.pass!==t.impliedPass).length,1)
console.log(JSON.stringify({source,terms,credit,meanAbsLogError:errors.reduce((a,b)=>a+b)/errors.length,
  maxAbsLogError:Math.max(...errors),trials},null,2))
