import {isDeepStrictEqual} from "node:util"
import {parse} from "./parse.mjs"
import {openSync,readSync,closeSync} from "node:fs"
import {solve,at,csv} from "./engine.mjs"
import {cases} from "./cases.mjs"

function read(path,mib=2){
  const fd=path?openSync(path,"r"):0, chunks=[]
  try{
    let bytes=0
    for(;;){
      const chunk=Buffer.alloc(65536)
      const n=readSync(fd,chunk)
      if(!n)break
      if((bytes+=n)>mib*1024*1024)throw Error("Input exceeds "+mib+" MiB")
      chunks.push(chunk.subarray(0,n))
    }
    const text=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks))
    return parse(text)
  }finally{if(path)closeSync(fd)}
}

try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file!==undefined&&!["--verify","--probe","--csv"].includes(op))
    throw Error("Use [input.json | --example | --csv input.json | --probe point.json | --verify report.json]")
  if(op==="--batch"){
    const input=read()
    if(!Array.isArray(input)||input.length>1000)throw Error("Use up to 1000 inputs")
    console.log(JSON.stringify(input.map(solve)))
  }else if(op==="--verify"){
    const r=read(file)
    if(!isDeepStrictEqual(r,solve(r.input)))throw Error("Report differs from replay")
    console.log("Verified")
  }else if(op==="--probe"){
    const data=read(file)
    if(Object.keys(data).sort().join()!=="input,x")throw Error("Use input and x")
    console.log(JSON.stringify(at(data.input,data.x),null,2))
  }else if(op==="--csv")process.stdout.write(csv(solve(read(file))))
  else if(op==="--example")console.log(JSON.stringify(cases[0].input,null,2))
  else console.log(JSON.stringify(solve(op?read(op==="-"?undefined:op):cases[0].input),null,2))
}catch(e){console.error(e.message);process.exitCode=1}
