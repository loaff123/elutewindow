// Original teaching scenarios. None of these are measured chromatograms.
function scene(en,zh,lines,options={}){
  return {en,zh,input:{lo:20,hi:70,dead:1,plates:10000,cap:18,target:1.5,drift:.5,error:.01,
    peaks:lines.map(([a,b],j)=>({name:String.fromCharCode(65+j),a,b})),...options}}
}
const mix=[[.72,-.87],[1.45,-1.32],[1.12,-.42],[1.86,-.3],[1.58,.22]]
export const cases=[
  scene('Switching order','出峰顺序变化',mix),
  scene('Narrow passage','狭窄窗口',[[1,-.3],[1.06,-.6],[1.8,-.35]],{cap:35,target:4.93}),
  scene('Overlapping bands','误差带重叠',mix,{error:.13}),
  scene('Too little time','时限不足',mix,{cap:2}),
  scene('Parallel lines','平行线',[[1.1,-.3],[1.5,.1],[1.9,.5]],{cap:26})
]
