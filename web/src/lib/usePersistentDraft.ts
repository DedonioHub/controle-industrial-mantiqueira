import {createContext,useContext,useCallback,useRef,useState} from 'react'
import type {Dispatch,SetStateAction} from 'react'

export const DraftScope=createContext('')
const fallback=new Map<string,string>()

export function readDraftValue(key:string,temporary=false){
  if(fallback.has(key))return fallback.get(key)
  try{return (temporary?sessionStorage:localStorage).getItem(key)}
  catch{return null}
}

export function writeDraftValue(key:string,value:unknown,temporary=false){
  const serialized=JSON.stringify(value)
  try{
    const store=temporary?sessionStorage:localStorage
    if(value===undefined)store.removeItem(key)
    else store.setItem(key,serialized)
    fallback.delete(key)
  }catch{
    fallback.set(key,serialized)
    window.dispatchEvent(new Event('mp-draft-unavailable'))
  }
}

// One key per user and field. Read only on mount so another window cannot
// replace the form currently being typed into.
export function usePersistentDraft<T>(key:string,initialValue:T,temporary=false):[T,Dispatch<SetStateAction<T>>]{
  const storageKey='mantiqueira-industrial:draft:'+useContext(DraftScope)+key
  const [value,setValue]=useState<T>(()=>{
    try{
      const saved=readDraftValue(storageKey,temporary)
      return saved==null?initialValue:JSON.parse(saved) as T
    }catch{return initialValue}
  })
  const ref=useRef(value)
  const change=useCallback<Dispatch<SetStateAction<T>>>(update=>{
    const next=typeof update==='function'?(update as (prev:T)=>T)(ref.current):update
    ref.current=next
    writeDraftValue(storageKey,next,temporary)
    setValue(next)
  },[storageKey,temporary])
  return [value,change]
}

// Filters and personal data stay in this browser tab across reloads.
export function useTabDraft<T>(key:string,initial:T){
  return usePersistentDraft(key,initial,true)
}
