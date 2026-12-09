import { useEffect, useMemo, useState } from 'react'
import { BarChart3, CalendarDays, CircleDollarSign, Factory, RefreshCw, TrendingUp, Wheat } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Row = {
  id: string
  product_id: string
  production_date: string
  bags: number
  total_kg: number
  ingredient_cost: number
  estimated_revenue: number
  stoppage_minutes: number
  notes: string
}
type Product = { id:string; name:string; brand:string }

const number = (value:number,digits=2) => new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)
const money = (value:number) => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value)
function localISO(date:Date) { return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0') }
function startOfWeek() { const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d }
function startOfMonth() { const d=new Date();d.setDate(1);d.setHours(0,0,0,0);return d }
function useProductionData(since:string,until:string) {
  const [rows,setRows]=useState<Row[]>([])
  const [products,setProducts]=useState<Product[]>([])
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')

  async function load() {
    if(!since||!until||since>until){setMessage('Informe um intervalo de datas válido.');return}
    setLoading(true);setMessage('')
    const [records,productData]=await Promise.all([
      supabase.from('production_records').select('id,product_id,production_date,bags,total_kg,ingredient_cost,estimated_revenue,stoppage_minutes,notes').gte('production_date',since).lte('production_date',until).order('production_date',{ascending:false}),
      supabase.from('products').select('id,name,brand'),
    ])
    if(records.error||productData.error) setMessage(records.error?.message||productData.error?.message||'Não foi possível carregar os dados.')
    else {setRows(records.data||[]);setProducts(productData.data||[])}
    setLoading(false)
  }
  useEffect(()=>{void load()},[since,until])
  const productMap=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products])
  return {rows,products,productMap,loading,message,load}
}

export function FinancePage() {
  const [fromDate,setFromDate]=useState(localISO(startOfMonth()))
  const [toDate,setToDate]=useState(localISO(new Date()))
  const [appliedFrom,setAppliedFrom]=useState(localISO(startOfMonth()))
  const [appliedTo,setAppliedTo]=useState(localISO(new Date()))
  const {rows,productMap,loading,message,load}=useProductionData(appliedFrom,appliedTo)
  const totals=useMemo(()=>rows.reduce((a,r)=>({
    bags:a.bags+Number(r.bags),
    tons:a.tons+Number(r.total_kg)/1000,
    cost:a.cost+Number(r.ingredient_cost),
    revenue:a.revenue+Number(r.estimated_revenue),
    stops:a.stops+Number(r.stoppage_minutes||0),
  }),{bags:0,tons:0,cost:0,revenue:0,stops:0}),[rows])
  const result=totals.revenue-totals.cost
  return <div className="module-stack">
    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">ANÁLISE FINANCEIRA</span><h2>Resultado da produção</h2></div><div className="module-icon green"><CircleDollarSign size={19}/></div></div>
      <div className="finance-date-controls">
        <label>Data inicial<input type="date" value={fromDate} max={toDate||undefined} onChange={e=>setFromDate(e.target.value)}/></label>
        <label>Data final<input type="date" value={toDate} min={fromDate||undefined} onChange={e=>setToDate(e.target.value)}/></label>
        <button type="button" className="primary-button" onClick={()=>{setAppliedFrom(fromDate);setAppliedTo(toDate)}} disabled={loading||!fromDate||!toDate||fromDate>toDate}>Aplicar período</button>
        <button className="secondary-button period-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button>
      </div>
      <p className="report-range">Período personalizado: {new Date(appliedFrom+'T12:00:00').toLocaleDateString('pt-BR')} até {new Date(appliedTo+'T12:00:00').toLocaleDateString('pt-BR')}.</p>
    </section>
    <section className="metric-grid">
      <article className="metric-card"><div className="metric-heading"><span>Receita potencial</span><div className="metric-icon green"><TrendingUp size={18}/></div></div><div className="metric-value">{money(totals.revenue)}</div><div className="metric-foot"><span className="foot-neutral">Estimativa de venda da produção</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Custo dos ingredientes</span><div className="metric-icon amber"><Wheat size={18}/></div></div><div className="metric-value">{money(totals.cost)}</div><div className="metric-foot"><span className="foot-neutral">Custo registrado nos apontamentos</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Resultado bruto estimado</span><div className="metric-icon blue"><CircleDollarSign size={18}/></div></div><div className="metric-value">{money(result)}</div><div className="metric-foot"><span className="foot-neutral">Receita potencial menos ingredientes</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Volume produzido</span><div className="metric-icon violet"><Factory size={18}/></div></div><div className="metric-value">{number(totals.tons)} <small>ton</small></div><div className="metric-foot"><span className="foot-neutral">{number(totals.bags,0)} sacos</span></div></article>
    </section>
    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">DETALHAMENTO</span><h2>Apontamentos considerados</h2></div></div>
      {loading?<div className="module-empty">Carregando dados...</div>:rows.length===0?<div className="module-empty"><CircleDollarSign size={23}/><strong>Sem apontamentos neste período.</strong><span>Os valores aparecerão após os registros de produção.</span></div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Produto</th><th>Sacos</th><th>Toneladas</th><th>Receita potencial</th><th>Custo ingredientes</th><th>Resultado</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{new Date(r.production_date+'T12:00:00').toLocaleDateString('pt-BR')}</td><td><strong>{productMap.get(r.product_id)?.name||'Produto'}</strong></td><td>{number(r.bags,0)}</td><td>{number(Number(r.total_kg)/1000)}</td><td>{money(Number(r.estimated_revenue))}</td><td>{money(Number(r.ingredient_cost))}</td><td>{money(Number(r.estimated_revenue)-Number(r.ingredient_cost))}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="module-message">A receita exibida é uma estimativa calculada a partir do preço cadastrado do produto e da quantidade produzida. Não representa necessariamente vendas efetivas ou notas fiscais. Custos de embalagem, mão de obra, energia, frete e despesas ainda não estão incluídos.</div>
    {message&&<div className="notice">{message}</div>}
  </div>
}


type ReportRow = {
  id:string; product_id:string; production_date:string; bags:number; total_kg:number;
  ingredient_cost:number; estimated_revenue:number; start_time:string|null; end_time:string|null;
  total_minutes:number; stoppage_minutes:number; notes:string
}
type ReportPeriod = {
  production_id:string; period_number:number; start_time:string; end_time:string;
  duration_minutes:number; frequency_hz:number; bags:number; total_kg:number
}
type ReportMovement = {
  production_id:string|null; movement_date:string; raw_material_id:string; quantity_kg:number; unit:string;
  raw_materials:{name:string;unit:string}|null
}
type ReportPreset = 'week'|'month'|'year'|'custom'
type ChartDatum = {label:string;value:number;detail?:string}

function parseDateISO(value:string) {
  const [year,month,day]=value.split('-').map(Number)
  return new Date(year,month-1,day)
}
function startOfYear() {
  const date=new Date()
  return new Date(date.getFullYear(),0,1)
}
function rangeFor(preset:Exclude<ReportPreset,'custom'>) {
  const end=localISO(new Date())
  if(preset==='week') return {from:localISO(startOfWeek()),to:end}
  if(preset==='month') return {from:localISO(startOfMonth()),to:end}
  return {from:localISO(startOfYear()),to:end}
}
function minutesOf(value:string|null) {
  if(!value)return null
  const [hours,minutes]=value.slice(0,5).split(':').map(Number)
  if(!Number.isFinite(hours)||!Number.isFinite(minutes))return null
  return hours*60+minutes
}
function downtimeByDate(rows:ReportRow[]) {
  const grouped=new Map<string,ReportRow[]>()
  for(const row of rows) {
    const list=grouped.get(row.production_date)||[]
    list.push(row);grouped.set(row.production_date,list)
  }
  const result=new Map<string,number>()
  for(const [date,records] of grouped) {
    const intervals:Array<[number,number]>=[]
    let manualStop=0,fallbackActive=0
    for(const row of records) {
      const start=minutesOf(row.start_time)
      let end=minutesOf(row.end_time)
      if(start!==null&&end!==null) {
        if(end<start)end+=1440
        const clippedStart=Math.max(start,420)
        const clippedEnd=Math.min(end,1380)
        if(clippedEnd>clippedStart)intervals.push([clippedStart,clippedEnd])
      } else fallbackActive+=Math.max(0,Number(row.total_minutes||0))
      manualStop+=Math.max(0,Number(row.stoppage_minutes||0))
    }
    intervals.sort((a,b)=>a[0]-b[0])
    let covered=0,currentStart:number|null=null,currentEnd=0
    for(const [intervalStart,intervalEnd] of intervals) {
      if(currentStart===null){currentStart=intervalStart;currentEnd=intervalEnd}
      else if(intervalStart<=currentEnd)currentEnd=Math.max(currentEnd,intervalEnd)
      else {covered+=currentEnd-currentStart;currentStart=intervalStart;currentEnd=intervalEnd}
    }
    if(currentStart!==null)covered+=currentEnd-currentStart
    if(intervals.length===0)covered=Math.min(960,fallbackActive)
    result.set(date,Math.min(16,Math.max(0,960-covered+manualStop)/60))
  }
  return result
}
function periodDuration(period:Pick<ReportPeriod,'start_time'|'end_time'|'duration_minutes'>) {
  const start=minutesOf(period.start_time)
  let end=minutesOf(period.end_time)
  if(start===null||end===null)return Math.max(0,Number(period.duration_minutes||0))
  if(end<start)end+=1440
  return end-start
}

function BarChart({title,subtitle,items,unit}:{title:string;subtitle:string;items:ChartDatum[];unit:string}) {
  const width=860,height=270,left=50,right=18,top=18,bottom=55
  const chartWidth=width-left-right,chartHeight=height-top-bottom
  const maxValue=Math.max(1,...items.map(item=>item.value))
  const step=items.length?chartWidth/items.length:chartWidth
  const barWidth=Math.max(3,Math.min(42,step*.62))
  const tickEvery=Math.max(1,Math.ceil(items.length/12))
  return <section className="content-card chart-card">
    <div className="chart-heading"><div><span className="overline">GRÁFICO</span><h3>{title}</h3><p>{subtitle}</p></div></div>
    {items.length===0?<div className="chart-empty">Sem dados suficientes neste período.</div>:<div className="chart-svg-wrap">
      <svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={title}>
        {[0,1,2,3,4].map(tick=>{
          const y=top+chartHeight-(tick/4)*chartHeight
          return <g key={tick}><line x1={left} y1={y} x2={width-right} y2={y} stroke="rgba(222,190,111,.14)" strokeDasharray="4 5"/><text x={left-9} y={y+4} textAnchor="end" fill="#a89b7a" fontSize="10">{number(maxValue*tick/4,0)}</text></g>
        })}
        {items.map((item,index)=>{
          const barHeight=(item.value/maxValue)*chartHeight
          const x=left+index*step+(step-barWidth)/2
          const y=top+chartHeight-barHeight
          return <g key={index}><rect x={x} y={y} width={barWidth} height={Math.max(1,barHeight)} rx="3" fill="#d6aa3f"><title>{item.detail||item.label+': '+number(item.value)+' '+unit}</title></rect>
            {(index%tickEvery===0||items.length<=14)&&<text x={left+index*step+step/2} y={height-26} textAnchor="middle" fill="#b6a984" fontSize="9">{item.label}</text>}
          </g>
        })}
      </svg>
    </div>}
    <div className="chart-unit">{unit}</div>
  </section>
}

function LineChart({title,subtitle,items,unit}:{title:string;subtitle:string;items:ChartDatum[];unit:string}) {
  const width=860,height=290,left=58,right=24,top=22,bottom=52
  const chartWidth=width-left-right,chartHeight=height-top-bottom
  const rawMax=Math.max(1,...items.map(item=>item.value))
  const maxValue=Math.max(10,Math.ceil(rawMax/10)*10)
  const tickEvery=Math.max(1,Math.ceil(items.length/12))
  const x=(index:number)=>left+(items.length<=1?chartWidth/2:index/(items.length-1))*chartWidth
  const y=(value:number)=>top+chartHeight-(value/maxValue)*chartHeight
  const points=items.map((item,index)=>x(index)+','+y(item.value)).join(' ')
  return <section className="content-card chart-card">
    <div className="chart-heading"><div><span className="overline">GRÁFICO</span><h3>{title}</h3><p>{subtitle}</p></div></div>
    {items.length===0?<div className="chart-empty">Sem dados suficientes neste período.</div>:<div className="chart-svg-wrap">
      <svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={title}>
        {[0,1,2,3,4].map(tick=>{
          const value=maxValue*tick/4
          const yy=y(value)
          return <g key={tick}><line x1={left} y1={yy} x2={width-right} y2={yy} stroke="rgba(222,190,111,.14)" strokeDasharray="4 5"/><text x={left-10} y={yy+4} textAnchor="end" fill="#c5b588" fontSize="10">{number(value,0)}</text></g>
        })}
        <polyline points={points} fill="none" stroke="#d6aa3f" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
        {items.map((item,index)=><g key={index}>
          <circle cx={x(index)} cy={y(item.value)} r="5" fill="#f0cf70" stroke="#17130a" strokeWidth="1.5"><title>{item.detail||item.label+': '+number(item.value)+' '+unit}</title></circle>
          {(index%tickEvery===0||items.length<=14)&&<text x={x(index)} y={height-25} textAnchor="middle" fill="#b6a984" fontSize="9">{item.label}</text>}
        </g>)}
      </svg>
    </div>}
    <div className="chart-axis-note">Eixo Y: {unit} · Cada ponto representa uma hora; passe o cursor para ver o valor.</div>
  </section>
}

function MultiLineChart({title,subtitle,labels,series}:{title:string;subtitle:string;labels:string[];series:Array<{name:string;color:string;values:number[]}>}) {
  const width=860,height=290,left=58,right=22,top=20,bottom=52
  const plotWidth=width-left-right,plotHeight=height-top-bottom
  const maxValue=Math.max(1,...series.flatMap(item=>item.values))
  const x=(index:number)=>left+(labels.length<=1?plotWidth/2:index/(labels.length-1))*plotWidth
  const y=(value:number)=>top+plotHeight-(value/maxValue)*plotHeight
  const tickEvery=Math.max(1,Math.ceil(labels.length/12))
  return <section className="content-card chart-card">
    <div className="chart-heading"><div><span className="overline">GRÁFICO</span><h3>{title}</h3><p>{subtitle}</p></div></div>
    {labels.length===0||series.length===0?<div className="chart-empty">Sem consumo de matéria-prima registrado no período.</div>:<div className="chart-svg-wrap">
      <svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={title}>
        {[0,1,2,3,4].map(tick=>{
          const yy=top+plotHeight-(tick/4)*plotHeight
          return <g key={tick}><line x1={left} y1={yy} x2={width-right} y2={yy} stroke="rgba(222,190,111,.14)" strokeDasharray="4 5"/><text x={left-9} y={yy+4} textAnchor="end" fill="#a89b7a" fontSize="10">{number(maxValue*tick/4,0)}</text></g>
        })}
        {series.map(item=>{
          const points=item.values.map((value,index)=>x(index)+','+y(value)).join(' ')
          return <g key={item.name}><polyline points={points} fill="none" stroke={item.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
            {item.values.map((value,index)=><circle key={index} cx={x(index)} cy={y(value)} r="3.5" fill={item.color}><title>{item.name} · {labels[index]}: {number(value)} kg</title></circle>)}
          </g>
        })}
        {labels.map((label,index)=>(index%tickEvery===0||labels.length<=14)?<text key={index} x={x(index)} y={height-22} textAnchor="middle" fill="#a89b7a" fontSize="9">{label}</text>:null)}
      </svg>
    </div>}
    <div className="chart-legend">{series.map(item=><span key={item.name}><i style={{background:item.color}}/>{item.name}</span>)}</div>
    <div className="chart-unit">Quantidade consumida (kg)</div>
  </section>
}

export function ReportsPage() {
  const initial=rangeFor('week')
  const [preset,setPreset]=useState<ReportPreset>('week')
  const [fromDate,setFromDate]=useState(initial.from)
  const [toDate,setToDate]=useState(initial.to)
  const [appliedFrom,setAppliedFrom]=useState(initial.from)
  const [appliedTo,setAppliedTo]=useState(initial.to)
  const [rows,setRows]=useState<ReportRow[]>([])
  const [products,setProducts]=useState<Product[]>([])
  const [periods,setPeriods]=useState<ReportPeriod[]>([])
  const [movements,setMovements]=useState<ReportMovement[]>([])
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')

  function choosePreset(value:ReportPreset) {
    setPreset(value)
    if(value!=='custom') {
      const range=rangeFor(value)
      setFromDate(range.from);setToDate(range.to)
      setAppliedFrom(range.from);setAppliedTo(range.to)
    }
  }

  async function load() {
    if(!appliedFrom||!appliedTo||appliedFrom>appliedTo) {
      setMessage('Informe um intervalo de datas válido.')
      return
    }
    setLoading(true);setMessage('')
    const [recordsResult,productsResult,movementResult]=await Promise.all([
      supabase.from('production_records')
        .select('id,product_id,production_date,bags,total_kg,ingredient_cost,estimated_revenue,start_time,end_time,total_minutes,stoppage_minutes,notes')
        .gte('production_date',appliedFrom).lte('production_date',appliedTo)
        .order('production_date',{ascending:true}),
      supabase.from('products').select('id,name,brand'),
      supabase.from('stock_movements')
        .select('production_id,movement_date,raw_material_id,quantity_kg,unit,raw_materials(name,unit)')
        .eq('movement_type','exit').gte('movement_date',appliedFrom).lte('movement_date',appliedTo)
        .order('movement_date',{ascending:true}),
    ])
    if(recordsResult.error||productsResult.error||movementResult.error) {
      setMessage(recordsResult.error?.message||productsResult.error?.message||movementResult.error?.message||'Não foi possível carregar os relatórios.')
      setLoading(false);return
    }
    const baseRows=(recordsResult.data||[]) as ReportRow[]
    const ids=baseRows.map(row=>row.id)
    if(ids.length) {
      const periodResult=await supabase.from('production_periods')
        .select('production_id,period_number,start_time,end_time,duration_minutes,frequency_hz,bags,total_kg')
        .in('production_id',ids).order('production_id').order('period_number')
      if(periodResult.error) {
        setMessage(periodResult.error.message||'Não foi possível carregar os detalhes dos gráficos.')
        setLoading(false);return
      }
      setPeriods((periodResult.data||[]) as unknown as ReportPeriod[])
    } else {
      setPeriods([])
    }
    setMovements((movementResult.data||[]) as unknown as ReportMovement[])
    setRows(baseRows)
    setProducts(productsResult.data||[])
    setLoading(false)
  }

  useEffect(()=>{void load()},[appliedFrom,appliedTo])

  const productMap=useMemo(()=>new Map(products.map(product=>[product.id,product])),[products])
  const downtimeMap=useMemo(()=>downtimeByDate(rows),[rows])
  const totals=useMemo(()=>rows.reduce((total,row)=>({
    bags:total.bags+Number(row.bags),
    kg:total.kg+Number(row.total_kg),
    revenue:total.revenue+Number(row.estimated_revenue),
    cost:total.cost+Number(row.ingredient_cost),
  }),{bags:0,kg:0,revenue:0,cost:0}),[rows])
  const totalDowntime=Array.from(downtimeMap.values()).reduce((sum,value)=>sum+value,0)

  const byDateAndProduct=useMemo(()=>{
    const grouped=new Map<string,{key:string;date:string;name:string;bags:number;kg:number;cost:number;revenue:number;count:number;stopped:number}>()
    for(const row of rows) {
      const key=row.production_date+'|'+row.product_id
      const old=grouped.get(key)||{key,date:row.production_date,name:productMap.get(row.product_id)?.name||'Produto',bags:0,kg:0,cost:0,revenue:0,count:0,stopped:downtimeMap.get(row.production_date)||0}
      old.bags+=Number(row.bags);old.kg+=Number(row.total_kg);old.cost+=Number(row.ingredient_cost);old.revenue+=Number(row.estimated_revenue);old.count++
      grouped.set(key,old)
    }
    return [...grouped.values()].sort((a,b)=>b.date.localeCompare(a.date)||b.kg-a.kg)
  },[rows,productMap,downtimeMap])

  const unitsPerDay=useMemo(()=>{
    const grouped=new Map<string,number>()
    for(const row of rows)grouped.set(row.production_date,(grouped.get(row.production_date)||0)+Number(row.bags))
    return [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,value])=>({
      label:parseDateISO(date).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}),
      value,
      detail:parseDateISO(date).toLocaleDateString('pt-BR')+': '+number(value,0)+' sacos',
    }))
  },[rows])

  const unitsPerHour=useMemo(()=>{
    const buckets=Array.from({length:16},(_,index)=>({label:String(index+7).padStart(2,'0')+'h',value:0}))
    const allocate=(bags:number,startValue:string,endValue:string,duration:number)=>{
      const start=minutesOf(startValue),endRaw=minutesOf(endValue)
      if(start===null||endRaw===null||duration<=0)return
      const end=endRaw<start?endRaw+1440:endRaw
      const totalMinutes=Math.max(1,end-start)
      for(let index=0;index<16;index++){
        const hourStart=(index+7)*60,hourEnd=hourStart+60
        const overlap=Math.max(0,Math.min(end,hourEnd)-Math.max(start,hourStart))
        if(overlap>0)buckets[index].value+=bags*overlap/totalMinutes
      }
    }
    const periodsById=new Map<string,ReportPeriod[]>()
    for(const period of periods) {
      const list=periodsById.get(period.production_id)||[]
      list.push(period);periodsById.set(period.production_id,list)
    }
    for(const row of rows) {
      const rowPeriods=periodsById.get(row.id)||[]
      if(rowPeriods.length) {
        for(const period of rowPeriods)allocate(Number(period.bags),period.start_time,period.end_time,periodDuration(period))
      } else if(row.start_time&&row.end_time)allocate(Number(row.bags),row.start_time,row.end_time,Number(row.total_minutes))
    }
    return buckets.map(item=>({...item,detail:item.label+': '+number(item.value,0)+' sacos estimados pela distribuição do período'}))
  },[rows,periods])

  const dailyConsumption=useMemo(()=>{
    const grouped=new Map<string,{key:string;date:string;name:string;unit:string;quantity:number}>()
    for(const item of movements){
      const unit=item.unit||item.raw_materials?.unit||'kg'
      const name=item.raw_materials?.name||'Matéria-prima'
      const key=item.movement_date+'|'+item.raw_material_id
      const old=grouped.get(key)||{key,date:item.movement_date,name,unit,quantity:0}
      old.quantity+=Number(item.quantity_kg||0)
      grouped.set(key,old)
    }
    return [...grouped.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name))
  },[movements])

  const kgMovements=useMemo(()=>movements.filter(item=>(item.unit||item.raw_materials?.unit||'kg')==='kg'),[movements])
  const materialChart=useMemo(()=>{
    const daySet=new Set(kgMovements.map(item=>item.movement_date))
    const labels=[...daySet].sort()
    const names=[...new Set(kgMovements.map(item=>item.raw_materials?.name||'Matéria-prima'))]
    const palette=['#d8af49','#82b8d1','#9dc78d','#bd9bd8','#d68d75','#7fc7ba']
    const series=names.map((name,index)=>({
      name,color:palette[index%palette.length],
      values:labels.map(date=>kgMovements.filter(item=>item.movement_date===date&&(item.raw_materials?.name||'Matéria-prima')===name).reduce((sum,item)=>sum+Number(item.quantity_kg),0)),
    }))
    return {labels:labels.map(date=>parseDateISO(date).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})),series}
  },[kgMovements])

  const rangeLabel=parseDateISO(appliedFrom).toLocaleDateString('pt-BR')+' até '+parseDateISO(appliedTo).toLocaleDateString('pt-BR')

  return <div className="module-stack">
    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">INDICADORES INDUSTRIAIS</span><h2>Relatório de produção</h2></div><div className="module-icon blue"><BarChart3 size={19}/></div></div>
      <div className="period-switch report-presets">
        <button className={preset==='week'?'selected':''} onClick={()=>choosePreset('week')} type="button">Semanal</button>
        <button className={preset==='month'?'selected':''} onClick={()=>choosePreset('month')} type="button">Mensal</button>
        <button className={preset==='year'?'selected':''} onClick={()=>choosePreset('year')} type="button">Anual</button>
        <button className={preset==='custom'?'selected':''} onClick={()=>setPreset('custom')} type="button">Personalizado</button>
        <button className="period-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button>
      </div>
      <div className="report-date-controls">
        <label>De <input type="date" value={fromDate} max={toDate||undefined} onChange={event=>{setPreset('custom');setFromDate(event.target.value)}}/></label>
        <label>Até <input type="date" value={toDate} min={fromDate||undefined} onChange={event=>{setPreset('custom');setToDate(event.target.value)}}/></label>
        <button className="primary-button" type="button" onClick={()=>{setAppliedFrom(fromDate);setAppliedTo(toDate);setPreset('custom')}} disabled={loading||!fromDate||!toDate||fromDate>toDate}>Aplicar período</button>
      </div>
      <p className="report-range">Período analisado: {rangeLabel}. Os dados podem ser consultados retroativamente escolhendo as datas.</p>
    </section>

    <section className="metric-grid report-metrics">
      <article className="metric-card"><div className="metric-heading"><span>Unidades produzidas</span><div className="metric-icon green"><Factory size={18}/></div></div><div className="metric-value">{number(totals.bags,0)}</div><div className="metric-foot"><span className="foot-neutral">{rows.length} apontamentos</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Toneladas produzidas</span><div className="metric-icon blue"><BarChart3 size={18}/></div></div><div className="metric-value">{number(totals.kg/1000)} <small>ton</small></div><div className="metric-foot"><span className="foot-neutral">Volume total no período</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Horas paradas</span><div className="metric-icon amber"><CalendarDays size={18}/></div></div><div className="metric-value">{number(totalDowntime,1)} <small>h</small></div><div className="metric-foot"><span className="foot-neutral">Calculadas pelo expediente 07h–23h e horários registrados</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Resultado bruto estimado</span><div className="metric-icon violet"><CircleDollarSign size={18}/></div></div><div className="metric-value">{money(totals.revenue-totals.cost)}</div><div className="metric-foot"><span className="foot-neutral">Receita potencial menos ingredientes</span></div></article>
    </section>

    <section className="report-chart-grid">
      <BarChart title="Unidades produzidas por dia" subtitle="Total de sacos registrados em cada dia." items={unitsPerDay} unit="Sacos produzidos"/>
      <LineChart title="Unidades produzidas por hora" subtitle="Cada ponto mostra quantos sacos foram estimados em cada hora, distribuindo o total do apontamento pela duração dos períodos." items={unitsPerHour} unit="Sacos estimados por hora"/>
      <MultiLineChart title="Matéria-prima consumida por dia" subtitle="Consumo de matérias-primas controladas em kg, baixado do estoque." labels={materialChart.labels} series={materialChart.series}/>
    </section>

    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">CONSUMO DE ESTOQUE</span><h2>Histórico de consumo diário de matéria-prima</h2><p className="form-hint">Quantidades baixadas por dia, apresentadas na unidade cadastrada de cada material.</p></div></div>
      {loading?<div className="module-empty">Carregando consumo diário...</div>:dailyConsumption.length===0?<div className="module-empty"><Wheat size={23}/><strong>Nenhum consumo registrado neste período.</strong><span>As saídas de matérias-primas, embalagens e lenha aparecerão aqui.</span></div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Matéria-prima</th><th>Quantidade consumida</th><th>Unidade</th></tr></thead><tbody>{dailyConsumption.map(item=><tr key={item.key}><td>{parseDateISO(item.date).toLocaleDateString('pt-BR')}</td><td><strong>{item.name}</strong></td><td>{number(item.quantity,3)}</td><td>{item.unit==='unidade'?'unidades':item.unit==='metro'?'metros':item.unit}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">PRODUÇÃO POR PRODUTO</span><h2>Detalhamento por data e produto</h2></div></div>
      {loading?<div className="module-empty">Carregando relatórios...</div>:byDateAndProduct.length===0?<div className="module-empty"><BarChart3 size={23}/><strong>Não há dados neste período.</strong><span>Registros de produção serão agrupados por data e produto aqui.</span></div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Produto</th><th>Apontamentos</th><th>Unidades</th><th>Toneladas</th><th>Horas paradas no dia</th><th>Custos</th><th>Receita potencial</th></tr></thead><tbody>{byDateAndProduct.map(row=><tr key={row.key}><td>{parseDateISO(row.date).toLocaleDateString('pt-BR')}</td><td><strong>{row.name}</strong></td><td>{row.count}</td><td>{number(row.bags,0)}</td><td>{number(row.kg/1000)}</td><td>{number(row.stopped,1)} h</td><td>{money(row.cost)}</td><td>{money(row.revenue)}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="module-message">As horas paradas são calculadas por dia a partir dos intervalos entre 07h e 23h cobertos pelos horários de início e término registrados, evitando somar a mesma parada duas vezes quando houver mais de um produto no dia. A produção por hora é estimada pela distribuição proporcional do volume de cada período pela sua duração. A receita exibida é potencial, não representa necessariamente venda ou nota fiscal.</div>
    {message&&<div className="notice">{message}</div>}
  </div>
}
