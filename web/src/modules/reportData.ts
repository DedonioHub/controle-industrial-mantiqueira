import {supabase} from '../lib/supabase'
export const reportDb=supabase as any
// Use a deterministic secondary key for records sharing the same date.
export async function pages(query:any,key='id'){
  const data:any[]=[]
  const ordered=query.order(key)
  for(;;){
    const result=await ordered.range(data.length,data.length+499)
    if(result.error)return {data:[],error:result.error}
    data.push(...result.data)
    if(result.data.length<500)return {data,error:null}
  }
}
export async function records(query:any,key='id'){
  const result=await pages(query,key)
  if(result.error)throw new Error(result.error.message)
  return result.data
}

// Keep UUID filters small enough for a GET request, even for annual reports.
export async function related(ids:string[],make:(batch:string[])=>any){
  const data:any[]=[]
  for(let i=0;i<ids.length;i+=100){
    const result=await pages(make(ids.slice(i,i+100)))
    if(result.error)return result
    data.push(...result.data)
  }
  return {data,error:null}
}
