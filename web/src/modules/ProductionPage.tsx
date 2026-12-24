import {RangeReport,Grid,fmt as quantity,br} from './PrintReport'
import {records as fetchRows,reportDb} from './reportData'
import { useEffect, useMemo, useState } from 'react'
import { Clock, Edit3, Factory, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Json } from '../types/database'

type Product = { id:string; name:string; brand:string; bag_weight_kg:number; sale_price:number; active?:boolean }
type Period = { id:number; frequency_hz:string; start_time:string; end_time:string }
type Draft = {
  productId:string
  date:string
  bags:string
  start:string
  end:string
  notes:string
  periods:Period[]
}
type RecordRow = {
  id:string; product_id:string; production_date:string; bags:number; total_kg:number
  start_time:string|null; end_time:string|null; notes:string
  stoppage_minutes:number
}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const fmt=(v:number,d=2)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v)
function minutesBetween(start:string,end:string){const [sh,sm]=start.split(':').map(Number);const [eh,em]=end.split(':').map(Number);let diff=eh*60+em-(sh*60+sm);if(diff<0)diff+=1440;return diff}
function readDraft(key:string):Partial<Draft>|null {
  try {
    const raw=localStorage.getItem(key)
    if(!raw)return null
    const value=JSON.parse(raw) as Partial<Draft>
    return value && typeof value==='object' ? value : null
  } catch { return null }
}

export default function ProductionPage({userId}:{userId:string}) {
  const draftKey='mantiqueira:production-draft:'+userId
  const [draftSeed]=useState(()=>readDraft(draftKey))
  const [products,setProducts]=useState<Product[]>([])
  const [records,setRecords]=useState<RecordRow[]>([])
  const [productId,setProductId]=useState(draftSeed?.productId||'')
  const [date,setDate]=useState(draftSeed?.date||today())
  const [bags,setBags]=useState(draftSeed?.bags||'')
  const [start,setStart]=useState(draftSeed?.start||'07:30')
  const [end,setEnd]=useState(draftSeed?.end||'20:00')
  const [notes,setNotes]=useState(draftSeed?.notes||'')
  const [periods,setPeriods]=useState<Period[]>(draftSeed?.periods?.length ? draftSeed.periods : [{id:1,frequency_hz:'9',start_time:'07:30',end_time:'20:00'}])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [editingId,setEditingId]=useState<string|null>(null)
  const [draftRestored,setDraftRestored]=useState(Boolean(draftSeed && (draftSeed.productId || draftSeed.bags || draftSeed.notes || (draftSeed.periods?.length||0)>1 || (draftSeed.date && draftSeed.date!==today()) || (draftSeed.start && draftSeed.start!=='07:30') || (draftSeed.end && draftSeed.end!=='20:00'))))

  async function load(){
    setLoading(true)
    const [p,r]=await Promise.all([
      supabase.from('products').select('id,name,brand,bag_weight_kg,sale_price,active').order('name'),
      supabase.from('production_records').select('id,product_id,production_date,bags,total_kg,start_time,end_time,stoppage_minutes,notes').order('production_date',{ascending:false}).limit(100),
    ])
    if(p.error||r.error) setMessage(p.error?.message||r.error?.message||'Falha ao carregar o histórico.')
    else {
      const all=p.data||[]
      setProducts(all.filter(item=>item.active))
      setRecords((r.data||[]) as RecordRow[])
    }
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const persistDraft=()=>{
    try {
      const hasContent=Boolean(productId || bags.trim() || notes.trim() || date!==today() || start!=='07:30' || end!=='20:00' || periods.length!==1 || periods.some(period=>period.frequency_hz!=='9' || period.start_time!=='07:30' || period.end_time!=='20:00'))
      if(!hasContent){localStorage.removeItem(draftKey);return}
      const draft:Draft={productId,date,bags,start,end,notes,periods}
      localStorage.setItem(draftKey,JSON.stringify(draft))
    } catch { /* Browser storage may be disabled; the form remains usable. */ }
  }
  useEffect(()=>{
    persistDraft()
    const saveBeforeLeave=()=>persistDraft()
    window.addEventListener('pagehide',saveBeforeLeave)
    document.addEventListener('visibilitychange',saveBeforeLeave)
    return ()=>{
      persistDraft()
      window.removeEventListener('pagehide',saveBeforeLeave)
      document.removeEventListener('visibilitychange',saveBeforeLeave)
    }
  },[draftKey,productId,date,bags,start,end,notes,periods])

  const product=products.find(item=>item.id===productId)
  const totalMinutes=minutesBetween(start,end)
  const totalKg=product?(Number(bags)||0)*Number(product.bag_weight_kg):0
  const periodData=useMemo(()=>periods.map(period=>({...period,duration:minutesBetween(period.start_time,period.end_time),frequency:Number(period.frequency_hz)||0})),[periods])
  const weightSum=periodData.reduce((sum,p)=>sum+p.duration*p.frequency,0)
  const periodMinutes=periodData.reduce((sum,p)=>sum+p.duration,0)
  const extruderTph=periodMinutes>0?totalKg/1000/(periodMinutes/60):0
  const valid=Boolean(product&&Number.isInteger(Number(bags))&&Number(bags)>0&&date&&totalMinutes>0&&periodData.length>0&&periodData.every(p=>p.duration>0&&p.frequency>0)&&periodMinutes<=totalMinutes)

  function changePeriod(id:number,key:keyof Period,value:string){setPeriods(current=>current.map(p=>p.id===id?{...p,[key]:value}:p))}
  function removePeriod(id:number){setPeriods(current=>current.filter(p=>p.id!==id))}

  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!valid||!product)return
    setSaving(true);setMessage('')
    try{
      const mapped=periodData.map((period,index)=>{
        const allocated=weightSum>0?Math.floor(Number(bags)*(period.duration*period.frequency)/weightSum):0
        return {period_number:index+1,start_time:period.start_time,end_time:period.end_time,duration_minutes:period.duration,frequency_hz:period.frequency,bags:allocated,total_kg:allocated*Number(product.bag_weight_kg),tons_per_hour:period.duration>0?(allocated*Number(product.bag_weight_kg))/1000/(period.duration/60):0,is_estimated:true}
      })
      const allocated=mapped.reduce((sum,p)=>sum+p.bags,0)
      let remainder=Number(bags)-allocated
      for(let i=0;remainder>0&&mapped.length;i=(i+1)%mapped.length){mapped[i].bags++;mapped[i].total_kg+=Number(product.bag_weight_kg);remainder--}
      const payload={
        p_product_id:productId,p_production_date:date,p_bags:Number(bags),
        p_start_time:start,p_end_time:end,p_total_minutes:totalMinutes,
        p_stoppage_minutes:0,p_stoppage_notes:'',p_notes:notes,
        p_milling_tons_per_hour:0,
        p_periods:mapped as unknown as Json,
      }
      const {error}=editingId
        ? await supabase.rpc('update_production',{...payload,p_production_id:editingId})
        : await supabase.rpc('create_production',payload)
      if(error)throw error
      localStorage.removeItem(draftKey)
      setMessage(editingId?'Produção atualizada e estoque recalculado com sucesso.':'Produção registrada com sucesso. O estoque foi baixado automaticamente.')
      setEditingId(null)
      setProductId('')
      setBags('')
      setNotes('')
      setDraftRestored(false)
      setDate(today())
      setStart('07:30')
      setEnd('20:00')
      setPeriods([{id:1,frequency_hz:'9',start_time:'07:30',end_time:'20:00'}])
      await load()
    }catch(error){setMessage(error instanceof Error?error.message:'Não foi possível registrar a produção.')}
    finally{setSaving(false)}
  }

  async function editRecord(record:RecordRow){
    setSaving(true);setMessage('')
    try {
      const {data,error}=await supabase.from('production_periods')
        .select('period_number,frequency_hz,start_time,end_time')
        .eq('production_id',record.id).order('period_number')
      if(error)throw error
      setEditingId(record.id)
      setProductId(record.product_id)
      setDate(record.production_date)
      setBags(String(record.bags))
      setStart(record.start_time?.slice(0,5)||'07:30')
      setEnd(record.end_time?.slice(0,5)||'20:00')
      setNotes(record.notes||'')
      const savedPeriods=data||[]
      setPeriods(savedPeriods.length
        ? savedPeriods.map((period,index)=>({id:index+1,frequency_hz:String(period.frequency_hz),start_time:period.start_time.slice(0,5),end_time:period.end_time.slice(0,5)}))
        : [{id:1,frequency_hz:'9',start_time:record.start_time?.slice(0,5)||'07:30',end_time:record.end_time?.slice(0,5)||'20:00'}])
      setDraftRestored(false)
      window.scrollTo({top:0,behavior:'smooth'})
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Não foi possível carregar a produção para edição.')
    } finally {setSaving(false)}
  }

  function cancelEdit(){
    setEditingId(null)
    setProductId('');setDate(today());setBags('');setStart('07:30');setEnd('20:00');setNotes('')
    setPeriods([{id:1,frequency_hz:'9',start_time:'07:30',end_time:'20:00'}])
    localStorage.removeItem(draftKey)
  }

  async function deleteRecord(record:RecordRow){
    if(!window.confirm('Excluir este registro de '+record.bags+' sacos? O estoque consumido será devolvido automaticamente.'))return
    setSaving(true);setMessage('')
    try{
      const {error}=await supabase.rpc('delete_production',{p_production_id:record.id})
      if(error)throw error
      setMessage('Registro excluído e matéria-prima devolvida ao estoque.')
      await load()
    }catch(error){setMessage(error instanceof Error?error.message:'Não foi possível excluir o registro.')}
    finally{setSaving(false)}
  }

  const productById=new Map(products.map(p=>[p.id,p]))

  return <div className="module-stack">
    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">APONTAMENTO INDUSTRIAL</span><h2>{editingId?'Editar produção':'Registrar produção'}</h2></div><div className="module-icon gold"><Factory size={19}/></div></div>
      {draftRestored&&<div className="draft-restored-note">Rascunho recuperado automaticamente. As alterações são salvas neste navegador enquanto você preenche.</div>}
      <form className="module-form" onSubmit={save}>
        <div className="module-form-row three">
          <label>Data<input type="date" value={date} onChange={e=>setDate(e.target.value)} required /></label>
          <label>Produto<select value={productId} onChange={e=>setProductId(e.target.value)} required><option value="">Selecione</option>{products.map(p=><option key={p.id} value={p.id}>{p.brand} · {p.name}</option>)}</select></label>
          <label>Total de sacos<input type="number" min="1" step="1" value={bags} onChange={e=>setBags(e.target.value)} required /></label>
        </div>
        <div className="module-form-row">
          <label>Início<input type="time" value={start} onChange={e=>setStart(e.target.value)} required /></label>
          <label>Término<input type="time" value={end} onChange={e=>setEnd(e.target.value)} required /></label>
        </div>
        {product&&<div className="production-preview"><span>Produção calculada</span><strong>{fmt(totalKg/1000)} ton</strong><span>Tempo registrado: {fmt(totalMinutes/60)} h</span><span>Média da extrusora: <strong>{fmt(extruderTph)} ton/h</strong></span><span>Embalagem: {fmt(Number(product.bag_weight_kg))} kg</span></div>}
        <div className="formula-editor-heading"><strong>Períodos da extrusora</strong><button type="button" className="small-action" onClick={()=>setPeriods(current=>[...current,{id:Math.max(0,...current.map(p=>p.id))+1,frequency_hz:'9',start_time:current[current.length-1]?.end_time||'20:00',end_time:current[current.length-1]?.end_time||'20:00'}])}><Plus size={14}/> Adicionar período</button></div>
        {periods.map((period,index)=><div className="module-form-row formula-line" key={period.id}>
          <label>Frequência (Hz)<input type="number" min="0.1" step="0.1" value={period.frequency_hz} onChange={e=>changePeriod(period.id,'frequency_hz',e.target.value)} required /></label>
          <label>Início<input type="time" value={period.start_time} onChange={e=>changePeriod(period.id,'start_time',e.target.value)} required /></label>
          <label>Término<input type="time" value={period.end_time} onChange={e=>changePeriod(period.id,'end_time',e.target.value)} required /></label>
          <div className="period-duration"><small>Período {index+1}</small><strong>{fmt(periodData[index].duration/60)} h</strong></div>
          <button type="button" className="icon-button danger-button" aria-label="Remover período" onClick={()=>removePeriod(period.id)} disabled={periods.length===1}><Trash2 size={15}/></button>
        </div>)}
        <div className="module-form-row">
          <label className="full-width-field">Observação da produção<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Ocorrências, ajustes, manutenção, falta de matéria-prima..." rows={3} /></label>
        </div>
        {periodMinutes>totalMinutes&&<div className="notice">A soma dos períodos ultrapassa o tempo total registrado.</div>}
        <div className="form-actions"><span className="form-hint">O estoque será recalculado automaticamente conforme a fórmula do produto.</span><div className="form-actions-right">{editingId&&<button type="button" className="secondary-button" onClick={cancelEdit}><X size={15}/> Cancelar edição</button>}<button className="primary-button" disabled={saving||!valid}><Save size={16}/> {saving?'Salvando...':editingId?'Atualizar produção':'Salvar produção'}</button></div></div>
      </form>
    </section>

    <section className="content-card module-card">
      <RangeReport title="Produção industrial" monthly build={async(a,b)=>{
        const list=await fetchRows(reportDb.from('production_records')
          .select('production_date,bags,total_kg,start_time,end_time,stoppage_minutes,notes,products(name),production_periods(period_number,frequency_hz,start_time,end_time)')
          .gte('production_date',a).lte('production_date',b).order('production_date'))
        const totals=new Map<string,number[]>()
        for(const r of list){
          const name=r.products?.name||'Produto sem nome'
          const t=totals.get(name)||[0,0,0]
          t[0]+=Number(r.bags);t[1]+=Number(r.total_kg);t[2]+=Number(r.stoppage_minutes||0)
          totals.set(name,t)
        }
        return <><Grid title="Totais por produto" columns={['Produto','Sacos','Peso (kg)','Paradas (min)']}
          rows={[...[...totals].map(([k,t])=>[k,...t.map(quantity)]),['Total',...[0,1,2].map(i=>quantity([...totals.values()].reduce((s,v)=>s+v[i],0)))]]}/>
          <Grid title="Apontamentos" columns={['Dia / turno','Produto','Sacos / kg','Parada (min)','Extrusora / horários','Observações']}
            rows={list.map(r=>[br(r.production_date)+' '+[r.start_time,r.end_time].map(t=>t?.slice(0,5)).join('–'),r.products?.name,quantity(r.bags)+' / '+quantity(r.total_kg),r.stoppage_minutes,
              r.production_periods.sort((x:any,y:any)=>x.period_number-y.period_number).map((p:any)=><div key={p.period_number}>{p.frequency_hz} Hz · {p.start_time.slice(0,5)}–{p.end_time.slice(0,5)}</div>),r.notes])}/></>
      }}/>
      <div className="module-card-title"><div><span className="overline">HISTÓRICO</span><h2>Últimos apontamentos</h2></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      {loading?<div className="module-empty">Carregando histórico...</div>:records.length===0?<div className="module-empty"><Clock size={23}/><strong>Nenhuma produção registrada.</strong><span>Os apontamentos serão listados aqui.</span></div>:(
        <div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Produto</th><th>Sacos</th><th>Toneladas</th><th>Horário</th><th>Observação</th><th></th></tr></thead><tbody>
          {records.map(record=><tr key={record.id}><td>{new Date(record.production_date+'T12:00:00').toLocaleDateString('pt-BR')}</td><td><strong>{productById.get(record.product_id)?.name||'Produto'}</strong><small className="cell-subtitle">{productById.get(record.product_id)?.brand||''}</small></td><td>{fmt(record.bags,0)}</td><td>{fmt(Number(record.total_kg)/1000,2)}</td><td>{record.start_time?.slice(0,5)||'—'} às {record.end_time?.slice(0,5)||'—'}</td><td>{record.notes||'—'}</td><td><div className="table-actions"><button className="small-action" type="button" onClick={()=>void editRecord(record)} disabled={saving} title="Editar produção"><Edit3 size={14}/> Editar</button><button className="icon-button danger-button" type="button" onClick={()=>void deleteRecord(record)} disabled={saving} title="Excluir e devolver estoque"><Trash2 size={15}/></button></div></td></tr>)}
        </tbody></table></div>
      )}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}
