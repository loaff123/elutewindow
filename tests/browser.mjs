import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {cases} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","parse.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/elutewindow/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(45000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  const status=async value=>assert.equal(await get("status").getAttribute("data-status"),value)
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    const [dl]=await Promise.all([page.waitForEvent("download"),get("json").click()])
    await dl.saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
  }
  async function table(input){
    const [dl]=await Promise.all([page.waitForEvent("download"),get("csv").click()])
    assert.equal(readFileSync(await dl.path(),"utf8"),execFileSync(process.execPath,["cli.mjs","--csv"],{input:JSON.stringify(input),encoding:"utf8"}))
  }
  const choose=async i=>get("preset").selectOption(String(i))
  await page.goto(url,{waitUntil:"networkidle"})
  assert.equal(await page.locator("html").getAttribute("lang"),"en")
  await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
  await status("ok")
  await shot("demo");await audit()
  await download("demo",cases[0].input)
  await table(cases[0].input)
  const before=await get("values").innerText()
  await get("worstTrace").press("Enter")
  assert.notEqual(before,await get("values").innerText())
  assert.match(await get("tracehint").innerText(),/log₁₀ k/)
  await shot("adverse")
  await get("nominalTrace").click()
  assert.equal(before,await get("values").innerText())
  const buttons=page.locator("#windows button")
  assert.equal(await buttons.count(),2)
  if(width<500)await buttons.last().tap()
  else await buttons.last().click()
  const x=Number(await get("cursor").inputValue())
  assert(x>56&&x<70)
  await get("cursor").press("ArrowLeft")
  assert(Number(await get("cursor").inputValue())<x)
  await get("plot").click()
  await get("best").click()
  assert(Math.abs(Number(await get("cursor").inputValue())-43.9932)<.001)
  await choose(1)
  assert.equal(await buttons.count(),1)
  await buttons.first().press("Enter")
  assert(Math.abs(Number(await get("cursor").inputValue())-56.484)<.001)
  await shot("narrow")
  await download("narrow",cases[1].input)
  await table(cases[1].input)
  for(const i of [2,3,4]){
    await choose(i)
    await status(["target","time","ok"][i-2])
    await download("case"+i,cases[i].input)
    if(i===3){assert(await get("best").isHidden());await audit()}
  }
  await choose(0)
  await get("language").click()
  await page.evaluate(()=>scrollTo(0,0))
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-Hans")
  await shot("zh");await audit()
  await get("guide").click();assert(await page.locator("dialog").isVisible())
  await page.keyboard.press("Escape")
  for(const [id,value] of [["plates","100.2"],["drift","26"],["cap","0"],["error",""],["lo","69.1"]]){
    await get(id).fill(value)
    await status("invalid")
    assert(await get("json").isDisabled()&&await get("csv").isDisabled())
    assert((await get("alert").innerText()).length>0)
    await get("reset").click()
  }
  await get("addPeak").click()
  assert.equal(await page.locator(".removePeak").count(),6)
  await page.locator("#peakTable tbody tr:last-child input").first().fill("A")
  await status("invalid")
  await page.locator(".removePeak").last().click()
  await get("error").fill("0.02")
  await download("custom",{...cases[0].input,error:.02})
  const upload=async obj=>get("import").setInputFiles({name:"model.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(obj))})
  await upload({peaks:[]})
  await page.waitForFunction(()=>document.getElementById("alert").textContent.length>0)
  const loaded=JSON.parse(readFileSync(resolve(dir,width+"-narrow.json")))
  loaded.best.x=0
  await upload(loaded)
  await page.waitForFunction(()=>document.getElementById("target").value==="4.93")
  await download("imported",cases[1].input)
  await audit()
  await page.reload({waitUntil:"networkidle"})
  assert.equal(await get("preset").inputValue(),"0")
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
