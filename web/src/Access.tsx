import {useTabDraft} from './lib/usePersistentDraft'
import {useEffect,useState,type FormEvent} from 'react'
import {ArrowUpRight,Settings,type LucideIcon} from 'lucide-react'
import {supabase} from './lib/supabase'
import './access.css'

type Item={label:string;icon:LucideIcon;section:string}
type Member={id:string;full_name:string;email:string;job:string;phone:string;active:boolean;tabs:string[]}
const empty:Member={id:'',full_name:'',email:'',job:'',phone:'',active:true,tabs:[]}
const api=supabase as any
function Choices({items,value,change}:{items:Item[];value:string[];change:(v:string[])=>void}){
 return <div className="mp-options">{items.map(({label})=><label key={label}>
   <input type="checkbox" checked={value.includes(label)} onChange={e=>change(e.target.checked?[...value,label]:value.filter(x=>x!==label))}/>{label}
 </label>)}</div>
}
export function Home({items,saved,navigate,onSave}:{items:Item[];saved:string[]|null;navigate:(page:string)=>void;onSave:(v:string[])=>void}){
 const [editing,edit]=useTabDraft('Home.editing',false)
 const current=saved??items.slice(0,6).map(x=>x.label)
 const [draft,set]=useTabDraft('Home.draft',current)
 const [error,notify]=useState('')
 const [busy,wait]=useState(false)
 const chosen=items.filter(i=>current.includes(i.label))
 async function save(){
  wait(true)
  const next=items.filter(i=>draft.includes(i.label)).map(i=>i.label)
  const {error}=await api.rpc('mp_favorites',{selected:next})
  wait(false)
  if(error)return notify('Não foi possível salvar os atalhos.')
  onSave(next);edit(false);notify('')
 }
 return <section className="content-card mp-access">
  <div className="mp-row"><h2>Meus atalhos</h2>{!!items.length&&!editing&&<button className="secondary-button" onClick={()=>{set(current);edit(true)}}><Settings size={16}/>Editar atalhos</button>}</div>
  {editing?<><Choices items={items} value={draft} change={set}/><div className="mp-row"><button className="secondary-button" disabled={busy} onClick={()=>edit(false)}>Cancelar</button><button className="primary-button" disabled={busy} onClick={save}>Salvar atalhos</button></div></>
  :<div className="mp-options">{chosen.map(({label,icon:Icon,section})=><button key={label} onClick={()=>navigate(label)}><Icon/><span><small>{section}</small>{label}</span><ArrowUpRight size={17}/></button>)}</div>}
  {!editing&&!chosen.length&&<p>{items.length?'Escolha seus atalhos em Editar atalhos.':'A administração ainda não liberou abas para a sua conta.'}</p>}
  {error&&<p role="alert">{error}</p>}
 </section>
}
export function Team({items}:{items:Item[]}){
 const [members,list]=useState<Member[]>([])
 const [form,update]=useTabDraft('Team.form',empty)
 const [password,setPassword]=useState('')
 const [busy,wait]=useState(false)
 const [msg,notify]=useState('')
 async function load(){
  const {data,error}=await api.rpc('mp_team')
  if(error)return notify('Não foi possível consultar os colaboradores.')
  list(data||[])
 }
 useEffect(()=>{void load()},[])
 function start(m:Member){update(m);setPassword('');notify('')}
 async function submit(e:FormEvent){
  e.preventDefault();wait(true);notify('')
  try{
   if(!form.full_name.trim()||!form.job.trim())throw Error('Preencha o nome e o cargo.')
   if(form.id){
    const {error}=await api.rpc('mp_member',{target:form.id,full_name_input:form.full_name,phone_input:form.phone,job_input:form.job,selected:form.tabs,enabled:form.active})
    if(error)throw Error('Não foi possível atualizar o acesso.')
   }else{
    const {data,error}=await supabase.functions.invoke('mantiqueira-create-user',{body:{...form,password}})
    if(error||!data?.ok){
      const reason=await error?.context?.json?.().catch(()=>null)
      throw Error(reason?.error||'Falha ao cadastrar. Verifique a conexão e os dados.')
    }
   }
   start(empty);notify(form.id?'Permissões atualizadas.':'Conta criada com sucesso.');await load()
  }catch(e){notify(e instanceof Error?e.message:'Falha ao salvar.')}finally{wait(false)}
 }
 return <div className="module-stack"><form className="content-card mp-access" onSubmit={submit}>
   <h2>{form.id?'Editar colaborador':'Novo colaborador'}</h2>
   <fieldset disabled={busy}><div className="mp-fields">
    {(['full_name','email','job','phone'] as const).map(k=><label key={k}>{{full_name:'Nome completo',email:'E-mail',job:'Cargo',phone:'Telefone'}[k]}
      <input type={k==='email'?'email':k==='phone'?'tel':'text'} maxLength={180} required={k!=='phone'} disabled={!!form.id&&k==='email'} value={form[k]} onChange={e=>update({...form,[k]:e.target.value})}/></label>)}
    {!form.id?<label>Senha inicial<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="Mínimo de 8 caracteres" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    :<label>Situação<select value={form.active?'yes':'no'} onChange={e=>update({...form,active:e.target.value==='yes'})}><option value="yes">Ativo</option><option value="no">Bloqueado</option></select></label>}
   </div>
   <h3>Abas permitidas</h3><p>Visão geral é comum a todos. Cada aba libera as operações e os dados necessários para usá-la.</p>
   <Choices items={items} value={form.tabs} change={tabs=>update({...form,tabs})}/>
   <div className="mp-row">{form.id&&<button type="button" className="secondary-button" onClick={()=>start(empty)}>Cancelar</button>}<button className="primary-button">{busy?'Salvando…':form.id?'Salvar alterações':'Criar usuário'}</button></div>
   </fieldset>{msg&&<div role="status" className="notice">{msg}</div>}
  </form><section className="content-card mp-access"><h2>Colaboradores</h2>
   {!members.length&&<p>Nenhum colaborador cadastrado.</p>}
   {members.map(m=><div className="mp-row" key={m.id}><span>{m.full_name} · {m.job}<small>{m.email} · {m.active?m.tabs.length+' abas':'Bloqueado'}</small></span><button className="secondary-button" disabled={busy} onClick={()=>{start(m);document.querySelector('.mp-access')?.scrollIntoView()}}>Editar acesso</button></div>)}
  </section></div>
}
