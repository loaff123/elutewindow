export function parse(text){
  const value=JSON.parse(text,(key,x,context)=>{
    if(typeof x==="number"&&(!Number.isFinite(x)||
      !Number.isSafeInteger(x)&&Number.isInteger(x)))throw Error("Invalid number")
    if(typeof x==="number"&&context?.source){
      const raw=context.source
      if(x===0&&/[1-9]/.test(raw.split(/[eE]/)[0]))throw Error("Number underflow")
      if(key==="plates"&&!/^\d+$/.test(raw))throw Error("Use a plain integer for plates")
    }
    return x
  })
  // Scan quoted keys after syntax
  // validation, decoding escapes before checking each object's names.
  const stack=[]
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?|[{}]/g)){
    if(token==="{")stack.push(new Set())
    else if(token==="}")stack.pop()
    else if(stack.length&&token.endsWith(":")){
      const name=JSON.parse(token.slice(0,-1)),keys=stack.at(-1)
      if(keys.has(name))throw Error("Duplicate key")
      keys.add(name)
    }
  }
  return value
}
