import { useEffect, useMemo, useState } from 'react'
import { Clock, Factory, Plus, RefreshCw, Save, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Json } from '../types/database'

type Product = { id:string; name:string; brand:string; bag_weight_kg:number; sale_price:number }
type Period = { id:number; frequency_hz:string; start_time:string; end_time:string }
type RecordRow = {
  id:string; product_id:string; production_date:string; bags:number; total_kg:number
  start_time:string|null; end_time:string|null; stoppage_minutes:number; stoppage_notes:string
  notes:string; periods:PeriodRow[]
}
type PeriodRow = { id:string; period_number:number; start_time:string; end_time:string; frequency_hz:number; duration_minutes:number; bags:number; total_kg:number }
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const fmt=(v:number,d=2)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v)
function minutesBetween(start:string,end:string){const [sh,sm]=start.split(':').map(Number);const [eh,em]=end.split(':').map(Number);let diff=eh*60+em-(sh*60+sm);if(diff<0)diff+=1440;return diff}

export default function ProductionPage() {
  const [products,setProducts]=useState<Product[]>([])
  const [records,setRecords]=useState<RecordRow[]>([])
  const [productId,setProductId]=useState('')
  const [date,setDate]=useState(today())
  const [bags,setBags]=useState('')
  const [start,setStart]=useState('07:30')
  const [end,setEnd]=useState('20:00')
  const [stoppage,setStoppage]=useState('0')
  const [stoppageNotes,setStoppageNotes]=useState('')
  const [notes,setNotes]=useState('')
  const [millRate,setMillRate]=useState('')
  const [periods,setPeriods]=useState<Period[]>([{id:1,frequency_hz:'9',start_time:'07:30',end_time:'20:00'}])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')

  async function load(){
    setLoading(true)
    const [p,r]=await Promise.all([
      supabase.from('products').select('id,name,brand,bag_weight_kg,sale_price').eq('active',true).order('name'),
      supabase.from('production_records').select('id,product_id,production_date,bags,total_kg,start_time,end_time,stoppage_minutes,stoppage_notes,notes').order('production_date',{ascending:false}).limit(100),
    ])
    if(p.error||r.error) setMessage(p.error?.message||r.error?.message||'Falha ao carregar o histórico.')
    else {setProducts(p.data||[]);setRecords((r.data||[]).map(row=>({...row,periods:[]})));if(!productId&&p.data?.length)setProductId(p.data[0].id)}
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const product=products.find(item=>item.id===productId)
  const totalMinutes=minutesBetween(start,end)
  const stoppageMinutes=Math.max(0,Math.round((Number(stoppage)||0)*60))
  const netMinutes=Math.max(0,totalMinutes-stoppageMinutes)
  const totalKg=product?(Number(bags)||0)*Number(product.bag_weight_kg):0
  const periodData=useMemo(()=>periods.map(period=>({...period,duration:minutesBetween(period.start_time,period.end_time),frequency:Number(period.frequency_hz)||0})),[periods])
  const weightSum=periodData.reduce((sum,p)=>sum+p.duration*p.frequency,0)
  const periodMinutes=periodData.reduce((sum,p)=>sum+p.duration,0)
  const valid=Boolean(product&&Number.isInteger(Number(bags))&&Number(bags)>0&&date&&totalMinutes>0&&stoppageMinutes<totalMinutes&&periodData.length>0&&periodData.every(p=>p.duration>0&&p.frequency>0)&&periodMinutes<=totalMinutes)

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
      const {data,error}=await supabase.rpc('create_production',{
        p_product_id:productId,p_production_date:date,p_bags:Number(bags),
        p_start_time:start,p_end_time:end,p_total_minutes:totalMinutes,
        p_stoppage_minutes:stoppageMinutes,p_stoppage_notes:stoppageNotes,p_notes:notes,
        p_milling_tons_per_hour:millRate.trim()?Number(millRate):0,
        p_periods:mapped as unknown as Json,
      })
      if(error)throw error
      setMessage(`Produção registrada com sucesso. Código: ${String(data).slice(0,8)}. O estoque foi baixado automaticamente.`)
      setNotes('');setStoppageNotes('');setBags('');setMillRate('');await load()
    }catch(error){setMessage(error instanceof Error?error.message:'Não foi possível registrar a produção.')}
    finally{setSaving(false)}
  }

  async function deleteRecord(record:RecordRow){
    if(!window.confirm(`Excluir este registro de ${record.bags} sacos? O estoque consumido será devolvido automaticamente.`))return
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
      <div className="module-card-title"><div><span className="overline">APONTAMENTO INDUSTRIAL</span><h2>Registrar produção</h2></div><div className="module-icon green"><Factory size={19}/></div></div>
      <form className="module-form" onSubmit={save}>
        <div className="module-form-row">
          <label>Data<input type="date" value={date} onChange={e=>setDate(e.target.value)} required /></label>
          <label>Produto<select value={productId} onChange={e=>setProductId(e.target.value)} required><option value="">Selecione</option>{products.map(p=><option key={p.id} value={p.id}>{p.brand} · {p.name}</option>)}</select></label>
          <label>Total de sacos<input type="number" min="1" step="1" value={bags} onChange={e=>setBags(e.target.value)} required /></label>
        </div>
        <div className="module-form-row">
          <label>Início<input type="time" value={start} onChange={e=>setStart(e.target.value)} required /></label>
          <label>Término<input type="time" value={end} onChange={e=>setEnd(e.target.value)} required /></label>
          <label>Parada (horas)<input type="number" min="0" step="0.25" value={stoppage} onChange={e=>setStoppage(e.target.value)} /></label>
        </div>
        {product&&<div className="production-preview"><span>Produção calculada</span><strong>{fmt(totalKg/1000)} ton</strong><span>Tempo líquido: {fmt(netMinutes/60)} h</span><span>Embalagem: {fmt(Number(product.bag_weight_kg))} kg</span></div>}
        <div className="formula-editor-heading"><strong>Períodos da extrusora</strong><button type="button" className="small-action" onClick={()=>setPeriods(current=>[...current,{id:Math.max(0,...current.map(p=>p.id))+1,frequency_hz:'9',start_time:current[current.length-1]?.end_time||'20:00',end_time:current[current.length-1]?.end_time||'20:00'}])}><Plus size={14}/> Adicionar período</button></div>
        {periods.map((period,index)=><div className="module-form-row formula-line" key={period.id}>
          <label>Frequência (Hz)<input type="number" min="0.1" step="0.1" value={period.frequency_hz} onChange={e=>changePeriod(period.id,'frequency_hz',e.target.value)} required /></label>
          <label>Início<input type="time" value={period.start_time} onChange={e=>changePeriod(period.id,'start_time',e.target.value)} required /></label>
          <label>Término<input type="time" value={period.end_time} onChange={e=>changePeriod(period.id,'end_time',e.target.value)} required /></label>
          <div className="period-duration"><small>Período {index+1}</small><strong>{fmt(periodData[index].duration/60)} h</strong></div>
          <button type="button" className="icon-button danger-button" aria-label="Remover período" onClick={()=>removePeriod(period.id)} disabled={periods.length===1}><Trash2 size={15}/></button>
        </div>)}
        <div className="module-form-row">
          <label>Produtividade medida do moinho (ton/h)<input type="number" min="0" step="0.01" value={millRate} onChange={e=>setMillRate(e.target.value)} placeholder="Ex.: 1,00" /><small className="field-hint">Opcional. Informe a medição real da moagem neste turno; não será estimada pela extrusora.</small></label>
          <label>Observações das paradas<input value={stoppageNotes} onChange={e=>setStoppageNotes(e.target.value)} placeholder="Manutenção, falta de matéria-prima..." /></label>
        </div>
        <div className="module-form-row">
          <label>Observações do turno<input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Ocorrências e ajustes..." /></label>
        </div>
        {periodMinutes>totalMinutes&&<div className="notice">A soma dos períodos ultrapassa o tempo total de produção.</div>}
        <div className="form-actions"><span className="form-hint">O consumo da fórmula será descontado do estoque automaticamente.</span><button className="primary-button" disabled={saving||!valid}><Save size={16}/> {saving?'Salvando...':'Salvar produção'}</button></div>
      </form>
    </section>

    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">HISTÓRICO</span><h2>Últimos apontamentos</h2></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      {loading?<div className="module-empty">Carregando histórico...</div>:records.length===0?<div className="module-empty"><Clock size={23}/><strong>Nenhuma produção registrada.</strong><span>Os apontamentos serão listados aqui.</span></div>:(
        <div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Produto</th><th>Sacos</th><th>Toneladas</th><th>Horário</th><th>Parada</th><th></th></tr></thead><tbody>
          {records.map(record=><tr key={record.id}><td>{new Date(record.production_date+'T12:00:00').toLocaleDateString('pt-BR')}</td><td><strong>{productById.get(record.product_id)?.name||'Produto'}</strong><small className="cell-subtitle">{productById.get(record.product_id)?.brand||''}</small></td><td>{fmt(record.bags,0)}</td><td>{fmt(Number(record.total_kg)/1000,2)}</td><td>{record.start_time?.slice(0,5)||'—'} às {record.end_time?.slice(0,5)||'—'}</td><td>{fmt(Number(record.stoppage_minutes||0)/60)} h</td><td><button className="icon-button danger-button" type="button" onClick={()=>void deleteRecord(record)} disabled={saving} title="Excluir e devolver estoque"><Trash2 size={15}/></button></td></tr>)}
        </tbody></table></div>
      )}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}
