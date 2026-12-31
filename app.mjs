import {cases} from './cases.mjs'
import {solve,at,csv} from './engine.mjs'
import {parse} from './parse.mjs'

const $=id=>document.getElementById(id)
let adverse=false
const words={
  nominalTrace:['Nominal','标称状态'],worstTrace:['Worst separation','最差分离状态'],
  tag:['Isocratic LC simulator','等度液相色谱模拟器'],guide:['How it works','使用说明'],close:['Close','关闭'],
  examples:['Scenario','示例'],reset:['Reset','重置'],open:['Open JSON','打开 JSON'],json:['Save JSON','保存 JSON'],csv:['Windows CSV','窗口 CSV'],
  model:['Method settings','方法参数'],peaks:['Compounds','化合物'],name:['Name','名称'],add:['+ Add peak','+ 添加峰'],remove:['Remove peak','移除峰'],
  endpoints:['Enter log₁₀ k at each calibration point.','填写各校准点的 log₁₀ k。'],
  constraint:['Use 2–32 unique names. Values must stay level or decrease from left to right (−4 to 4).','使用 2–32 个不同名称。数值须在 −4 到 4 之间，从左到右不递增。'],
  units:['Solvent B (%)','溶剂 B (%)'],worst:['Worst Rs','最差 Rs'],nominal:['Nominal Rs','标称 Rs'],feasible:['Feasible','可行'],late:['Over time','超时'],
  set:['Setpoint','设定值'],best:['Go to best','最优点'],pair:['Limiting pair','限制峰对'],last:['Latest apex','最晚峰顶'],
  trace:['Simulated chromatogram','模拟色谱图'],tracehint:['Equal-height Gaussian peaks at nominal retention times. All times in minutes.','按标称保留时间绘制等高高斯峰。时间单位均为分钟。'],
  apex:['Apex','峰顶'],range:['Apex range','峰顶范围'],width:['Base width','基线峰宽'],
  note:['Fictional examples. Check model predictions against experimental data. All calculations run in this browser.','示例为虚构数据。模型预测须经实验验证。所有计算均在本浏览器中完成。'],
  lo:['Lower B (%)','B 下限 (%)'],hi:['Upper B (%)','B 上限 (%)'],plates:['Plate count N','理论塔板数 N'],dead:['Void time (min)','死时间 (分)'],
  cap:['Apex limit (min)','峰顶时限 (分)'],target:['Target Rs','目标 Rs'],drift:['± B (pct. points)','± B (百分点)'],error:['± log₁₀ k','± log₁₀ k'],
  time:['No setpoint meets the time limit','所有设定值均超时'],targetMiss:['Target Rs out of reach within time limit','时限内无法达到目标 Rs'],
  plot:['Minimum resolution vs solvent B','最小分离度与溶剂 B 比例的关系'],invalid:['Check the highlighted values.','请检查标记的数值。'],
  names:['Names must be unique, 1–20 characters, starting with an English letter or digit. Internal spaces, dots, hyphens and underscores are allowed.','名称须唯一，长度 1–20，以英文字母或数字开头，允许内部空格、点、连字符和下划线。'],
  badFile:['Cannot open this JSON. Use valid input or a saved report up to 2 MiB.','无法打开此 JSON。请选择不超过 2 MiB 的有效输入或报告。'],
  loaded:['Imported','已导入'],edit:['Edited','已修改'],below:['Below target','低于目标'],min:[' min',' 分'],
}
const help=[
  ['Find solvent B settings that separate every pair of peaks before the apex time limit. Green windows include allowances for both errors. Select a window to visit its midpoint, tap the curve or use the slider and arrow keys.','寻找在峰顶时限内分离所有峰对的溶剂 B 比例。绿色窗口已考虑两类误差。点击窗口跳至中点，或点击曲线、拖动滑块、使用方向键。'],
  ['Best maximises the lowest possible resolution (Rs) under the time limit, even when the target is unreachable. Charts are sampled. Window edges and readouts are rounded. Save JSON for full precision. Opening JSON recalculates the input and ignores saved outputs.','最优点在时限内使最差分离度 (Rs) 最大，即使达不到目标也会给出。曲线为采样绘制，边界和读数经四舍五入。保存 JSON 可保留完整精度。打开 JSON 时会根据输入重新计算，忽略保存的输出。'],
  ['The model interpolates log₁₀ k linearly between endpoints. Blend error shifts B for all compounds together, in percentage points. Each log₁₀ k can vary independently. The chart only covers setpoints that keep B within calibration.','模型在两个端点之间线性插值 log₁₀ k。所有化合物共用同一个 B 比例偏差（百分点），各自的 log₁₀ k 则可独立波动。图中仅包含考虑偏差后仍在校准范围内的设定值。'],
  ['Retention time t = void time × (1 + k). Baseline width w = 4t/√N. Pair resolution Rs = 2|t₂ − t₁| / (w₁ + w₂). The same efficiency N applies to every peak. Real curvature, tailing or efficiency changes may invalidate these predictions.','保留时间 t = 死时间 × (1 + k)。基线峰宽 w = 4t/√N。峰对分离度 Rs = 2|t₂ − t₁| / (w₁ + w₂)。所有峰使用相同的 N。真实曲率、拖尾或柱效变化都可能使预测失效。']
]
let zh=false,result,selected,source=cases[0].input,sourceId=0,dirty=false
const t=k=>words[k][+zh]
const fmt=(n,d=3)=>String(+n.toFixed(d))
const num=n=>n>0&&n<.001?n.toExponential(2):fmt(n,4)
const keys={lo:[0,99],hi:[1,100],dead:[.01,100],plates:[100,200000],target:[.01,20],cap:[.01,100000],drift:[0,50],error:[0,.5]}
const rows=() => [...document.querySelectorAll('#peakTable tbody tr')]
function language(){
  document.documentElement.lang=zh?'zh-Hans':'en'
  document.title='EluteWindow · '+t('tag')
  $('language').lang=zh?'en':'zh-Hans'
  $('language').textContent=zh?'English':'简体中文'
  document.querySelector('nav').ariaLabel=zh?'数据':'Data'
  document.getElementById('preset').ariaLabel=t('examples')
  for(const node of document.querySelectorAll('[data-l]'))node.textContent=t(node.dataset.l)
  $('help').innerHTML=help.map(p=>'<p>'+p[+zh]+'</p>').join('')
  for(const id of ['plot','profile'])$(id).setAttribute('aria-label',t(id==='plot'?'plot':'trace'))
  $('preset').replaceChildren(...cases.map((c,i)=>new Option(c[zh?'zh':'en'],i)))
  if(sourceId<0||dirty)$('preset').add(new Option(t(dirty?'edit':'loaded'),-1))
  $('preset').value=dirty?-1:sourceId
  $('preset').lastElementChild.disabled=sourceId<0||dirty
  compute(selected)
}
for(const group of [['lo','hi','dead','plates'],['target','cap','drift','error']]){
  const section=document.createElement('fieldset')
  section.innerHTML=group.map(k=>'<label><span data-l="'+k+'"></span><input id="'+k+'" required type="number" step="'+(k==='plates'?1:'any')+'" min="'+keys[k][0]+'" max="'+keys[k][1]+'"></label>').join('')
  $('fields').append(section)
}
function append(p){
  const row=$('peakTable').tBodies[0].insertRow()
  row.innerHTML='<td><input required maxlength="20"></td>'+ '<td><input type="number" step="any" required min="-4" max="4"></td>'.repeat(2)+'<td><button class="removePeak">×</button></td>'
  const [name,a,b]=row.querySelectorAll('input')
  name.value=p.name;a.value=p.a;b.value=p.b
  row.querySelector('button').onclick=()=>{
    const next=row.nextElementSibling||row.previousElementSibling
    row.remove()
    edit()
    next.querySelector('input').focus()
  }
  return name
}
function load(data,id){
  source=data;sourceId=id;dirty=false;selected=undefined
  for(const k in keys)$(k).value=data[k]
  $('peakTable').tBodies[0].replaceChildren()
  data.peaks.forEach(append)
  language()
}
function edit(){
  if(!dirty){
    dirty=true
    if(sourceId<0)$('preset').lastElementChild.remove()
    $('preset').add(new Option(t('edit'),-1))
    $('preset').value=-1
    $('preset').lastElementChild.disabled=true
  }
  compute()
}
function compute(x){
  const input={}
  let error=''
  function mark(field,message){
    field.setAttribute('aria-invalid',String(!!message))
    if(message&&!error)error=message
  }
  for(const k in keys){
    input[k]=$(k).valueAsNumber
    mark($(k),!$(k).validity.valid&&t(k)+' · '+keys[k].join(' – ')+(k==='plates'?(zh?' 整数':' integer'):''))
  }
  if(input.hi<input.lo+1)mark($('hi'),zh?'校准点至少相差 1 个百分点。':'Calibration points must differ by at least 1 percentage point.')
  if(input.drift>(input.hi-input.lo)/2+1e-13)mark($('drift'),zh?'偏差不得大于校准范围的一半。':'Blend error cannot exceed half the calibration span.')
  $('leftEnd').textContent=($('lo').value||'–')+'% B'
  $('rightEnd').textContent=($('hi').value||'–')+'% B'
  const list=rows(),names=new Set()
  $('addPeak').disabled=list.length>=32
  input.peaks=list.map((row,i)=>{
    const [name,a,b]=row.querySelectorAll('input')
    name.ariaLabel=t('name')+' '+(i+1)
    a.ariaLabel=name.ariaLabel+' log k · '+t('lo')
    b.ariaLabel=name.ariaLabel+' log k · '+t('hi')
    const button=row.querySelector('button')
    button.ariaLabel=t('remove')+' '+(i+1)
    button.disabled=list.length<=2
    mark(name,(!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,19}$/.test(name.value)||name.value.trim()!==name.value||names.has(name.value))&&t('names'))
    names.add(name.value)
    mark(a,!a.validity.valid&&t('constraint'))
    mark(b,(!b.validity.valid||b.valueAsNumber>a.valueAsNumber)&&t('constraint'))
    return {name:name.value,a:a.valueAsNumber,b:b.valueAsNumber}
  })
  result=null
  if(!error)try{ result=solve(input) }catch{error=t('invalid')}
  $('alert').textContent=error
  $('json').disabled=$('csv').disabled=!result
  document.querySelector('.results').hidden=!result
  if(!result){$('status').dataset.status='invalid';return}
  const {windows,status,best}=result
  $('status').dataset.status=status
  $('status').textContent=status==='ok'?(zh?windows.length+' 个可行窗口':windows.length+' feasible window'+(windows.length===1?'':'s')):t(status==='target'?'targetMiss':'time')
  $('threshold').textContent=t('target')+' '+input.target
  $('windows').replaceChildren(...windows.map(([a,b])=>{
    const btn=document.createElement('button')
    const d=b-a<.01?7:b-a<1?5:3
    btn.textContent=(a===b?fmt(a,d):fmt(a,d)+' – '+fmt(b,d))+'%'
    btn.title=a+' – '+b
    btn.onclick=()=>show((a+b)/2)
    return btn
  }))
  $('best').hidden=!best
  if(best)$('best').textContent=t('best')+' · '+fmt(best.x,5)+'%'
  const end=input.hi-input.drift,start=Math.min(input.lo+input.drift,end)
  Object.assign($('cursor'),{min:start,max:end,disabled:start===end})
  selected=x??best?.x??end
  plot()
}

const line=(x,y,X,Y,color,style='')=>'<path d="M'+x+' '+y+'L'+X+' '+Y+'" stroke="'+color+'" '+style+'/>'
const label=(x,y,s,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+s+'</text>'
const tickCount=w=>w<390?2:w<600?4:6
const ticks=n=>Array.from({length:n+1},(_,i)=>i/n)
let X,Y
function plot(){
  if(!result)return
  const {input,windows,domain,best}=result
  const {clientWidth:w,clientHeight:h}=$('plot')
  const a=+$('cursor').min,b=+$('cursor').max
  const points=new Set(ticks(a===b?1:Math.min(500,Math.max(180,w))).map(v=>a+v*(b-a)))
  for(const [l,r] of windows){ points.add(l);points.add(r);points.add((l+r)/2) }
  if(best)points.add(best.x)
  const series=[...points].sort((u,v)=>u-v).map(x=>at(input,x))
  const top=Math.max(input.target,...series.map(p=>p.nominal))*1.08
  const height=h-44,width=Math.max(w-66,1)
  X=x=>42+width*(a===b?.5:(x-a)/(b-a))
  Y=y=>18+height*(1-y/top)
  const area=(x,r,c)=>'<rect x="'+x+'" width="'+Math.max(1,r-x)+'" y="18" height="'+height+'" fill="'+c+'"/>'
  let svg='<defs><pattern id="stripe" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#f3f5f6"/><path d="M0 6L6 0" stroke="#d9dfe2"/></pattern></defs>'
  if(!domain||domain[0]>a)svg+=area(42,domain?X(domain[0]):w-24,'url(#stripe)')
  for(const [l,r] of windows)svg+=area(X(l),X(r),'#d7f6e8')
  for(const v of ticks(4)){
    const y=Y(v*top)
    svg+=line(42,y,w-24,y,v?'#cbd9d8':'#829b99')+label(35,y+4,+((v*top).toPrecision(2)),'end')
  }
  for(const v of a===b?[0]:ticks(tickCount(w))){
    const x=a+v*(b-a)
    svg+=label(X(x),h-6,fmt(x,2))
  }
  const curve=(key,color,style)=>'<path fill="none" stroke="'+color+'" '+style+' d="M'+series.map(p=>fmt(X(p.x),2)+' '+fmt(Y(p[key]),2)).join('L')+'"/>'
  svg+=curve('nominal','#627696','stroke-width="2" stroke-dasharray="5 4"')
  svg+=line(42,Y(input.target),w-24,Y(input.target),'#ad4b15','stroke-width="1.7" stroke-dasharray="8 4"')
  svg+=curve('rs','#00685c','stroke-width="3" stroke-linejoin="round"')
  $('plot').innerHTML=svg+'<g id="pointer"/>'
  show(selected)
}
function show(x){
  const {input,windows}=result
  selected=x
  $('cursor').value=x
  const p=at(input,x)
  const here=windows.findIndex(([a,b])=>a<=x&&x<=b)
  Array.from($('windows').children).forEach((btn,i)=>btn.setAttribute('aria-pressed',i===here))
  $('pointer').innerHTML=line(X(x),15,X(x),Y(0),'#183638','stroke-width="1.5"')+'<circle cx="'+X(x)+'" cy="'+Y(p.rs)+'" r="6" stroke="white" stroke-width="2" fill="#123838"/>'
  const value=fmt(x,6)+'% B'
  $('cursor').ariaValueText=value
  $('point').textContent=value
  $('point').title=x
  const state=here>=0?'feasible':p.last>input.cap?'late':'below'
  $('when').textContent=value+' · '+t(state)
  $('when').className=here>=0?'':'warning'
  $('stats').innerHTML=[['worst',num(p.rs),state==='below'],['nominal',num(p.nominal)],['pair',p.pair.join(' / ')],['last',num(p.last)+t('min'),state==='late']].map(([key,v,warn])=>'<div><dt>'+t(key)+'</dt><dd class="'+(warn?'warning':'')+'">'+v+'</dd></div>').join('')
  $('nominalTrace').setAttribute('aria-pressed',String(!adverse))
  $('worstTrace').setAttribute('aria-pressed',String(adverse))
  const {blend,offset}=p.witness
  const settings=fmt(blend,6)+'% B · '+p.pair[0]+' +'+fmt(offset,6)+' / '+p.pair[1]+' −'+fmt(offset,6)+' log₁₀ k'
  $('tracehint').textContent=adverse?settings+(zh?'。其余峰只受配比影响。时间单位为分钟。':'. Other peaks follow the blend shift alone. Times in minutes.'):t('tracehint')
  trace(adverse?p.witness.peaks:p.peaks)
}
function trace(peaks){
  const {clientWidth:w,clientHeight:h}=$('profile')
  const start=Math.min(...peaks.map(p=>Math.max(0,p.time-p.width*1.3)))
  const end=Math.max(...peaks.map(p=>p.time+p.width*1.3))
  const axis=time=>30+(time-start)*(w-60)/(end-start)
  let svg=''
  const n=end>=1000?Math.max(1,Math.floor(w/100)):tickCount(w)
  for(const f of ticks(n)){
    const time=start+f*(end-start)
    svg+=label(axis(time),h-5,fmt(time,end>=1000?0:3))+line(axis(time),18,axis(time),h-22,'#dce4e3')
  }
  const colors=['#007766','#415eab','#aa4a18','#894899','#886613','#126c85']
  const sorted=peaks.map((p,i)=>({...p,color:colors[i%colors.length]})).sort((a,b)=>a.time-b.time)
  let right=0
  const table=sorted.map(({name,time,width,color,low,high})=>{
    const x=axis(time)
    const coords=ticks(60).map(f=>{
      const sigma=(f-.5)*9
      return fmt(axis(time+sigma*width/4),2)+' '+fmt(h-22-(h-46)*Math.exp(-(sigma**2)/2),2)
    })
    svg+='<path d="M'+coords.join('L')+'" stroke="'+color+'" fill="'+color+'" fill-opacity=".11" stroke-width="2"/>'
    const title=name.length>6?name.slice(0,5)+'…':name
    if(x-4*title.length>right){
      svg+=label(x,15,title)
      right=x+4*title.length+8
    }
    return '<tr><td><i style="background:'+color+'"></i>'+name+'</td><td>'+num(time)+'</td><td>'+num(low)+' – '+num(high)+'</td><td>'+num(width)+'</td></tr>'
  })
  $('profile').innerHTML=svg+line(25,h-22,w-25,h-22,'#849998')
  $('values').tBodies[0].innerHTML=table.join('')
}
$('nominalTrace').onclick=()=>{adverse=false;show(selected)}
$('worstTrace').onclick=()=>{adverse=true;show(selected)}
$('language').onclick=()=>{zh=!zh;language()}
$('guide').onclick=()=>document.querySelector('dialog').showModal()
$('cursor').oninput=e=>show(e.target.valueAsNumber)
$('plot').onclick=e=>{
  const fraction=Math.min(1,Math.max(0,(e.clientX-$('plot').getBoundingClientRect().left-42)/($('plot').clientWidth-66)))
  const a=+$('cursor').min,b=+$('cursor').max
  show(a+fraction*(b-a))
}
$('best').onclick=()=>show(result.best.x)
$('preset').onchange=e=>load(cases[e.target.value].input,+e.target.value)
$('reset').onclick=()=>load(source,sourceId)
$('addPeak').onclick=()=>{
  let i=1
  const names=rows().map(r=>r.querySelector('input').value)
  while(names.includes('P'+i))i++
  const field=append({name:'P'+i,a:1,b:0})
  edit()
  field.select()
}
document.querySelector('.inputs').oninput=edit
new ResizeObserver(plot).observe($('graph'))
function save(data,ext,mime){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([data],{type:mime}))
  link.download='EluteWindow.'+ext
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
$('json').onclick=()=>save(JSON.stringify(result,null,2),'json','application/json')
$('csv').onclick=()=>save(csv(result),'csv','text/csv')
$('open').onclick=()=>$('import').click()
$('import').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>2*1024*1024)throw Error()
    const data=parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
    const input=Object.hasOwn(data,'input')?data.input:data
    solve(input)
    load(input,-1)
  }catch{$('alert').textContent=t('badFile')}
}
load(source,sourceId)
