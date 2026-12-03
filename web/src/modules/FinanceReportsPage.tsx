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
type PeriodMode = 'week' | 'month'

const number = (value:number,digits=2) => new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)
const money = (value:number) => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value)
function localISO(date:Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` }
function startOfWeek() { const d=new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return d }
function startOfMonth() { const d=new Date(); d.setDate(1); d.setHours(0,0,0,0); return d }

function useProductionData(mode:PeriodMode) {
  const [rows,setRows]=useState<Row[]>([])
  const [products,setProducts]=useState<Product[]>([])
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')
  const since=mode==='week'?localISO(startOfWeek()):localISO(startOfMonth())

  async function load() {
    setLoading(true); setMessage('')
    const [records,productData]=await Promise.all([
      supabase.from('production_records').select('id,product_id,production_date,bags,total_kg,ingredient_cost,estimated_revenue,stoppage_minutes,notes').gte('production_date',since).order('production_date',{ascending:false}),
      supabase.from('products').select('id,name,brand'),
    ])
    if(records.error||productData.error) setMessage(records.error?.message||productData.error?.message||'Não foi possível carregar os dados.')
    else { setRows(records.data||[]); setProducts(productData.data||[]) }
    setLoading(false)
  }
  useEffect(()=>{void load()},[since])
  const productMap=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products])
  return {rows,products,productMap,loading,message,load,since}
}

export function FinancePage() {
  const [mode,setMode]=useState<PeriodMode>('month')
  const {rows,productMap,loading,message,load,since}=useProductionData(mode)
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
      <div className="period-switch"><button className={mode==='week'?'selected':''} onClick={()=>setMode('week')} type="button">Esta semana</button><button className={mode==='month'?'selected':''} onClick={()=>setMode('month')} type="button">Este mês</button><button className="period-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button></div>
      <p className="report-range">Período a partir de {new Date(since+'T12:00:00').toLocaleDateString('pt-BR')} · Valores baseados nos registros de produção.</p>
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

export function ReportsPage() {
  const [mode,setMode]=useState<PeriodMode>('week')
  const {rows,productMap,loading,message,load,since}=useProductionData(mode)
  const summary=useMemo(()=>{
    const grouped=new Map<string,{name:string;bags:number;kg:number;cost:number;revenue:number;stoppage:number;count:number}>()
    for(const r of rows){
      const p=productMap.get(r.product_id)
      const key=r.product_id
      const old=grouped.get(key)||{name:p?.name||'Produto',bags:0,kg:0,cost:0,revenue:0,stoppage:0,count:0}
      old.bags+=Number(r.bags); old.kg+=Number(r.total_kg); old.cost+=Number(r.ingredient_cost); old.revenue+=Number(r.estimated_revenue); old.stoppage+=Number(r.stoppage_minutes||0); old.count++
      grouped.set(key,old)
    }
    return [...grouped.values()].sort((a,b)=>b.kg-a.kg)
  },[rows,productMap])
  const totals=summary.reduce((a,r)=>({bags:a.bags+r.bags,kg:a.kg+r.kg,stoppage:a.stoppage+r.stoppage,cost:a.cost+r.cost,revenue:a.revenue+r.revenue}),{bags:0,kg:0,stoppage:0,cost:0,revenue:0})
  return <div className="module-stack">
    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">INDICADORES INDUSTRIAIS</span><h2>Relatório de produção</h2></div><div className="module-icon blue"><BarChart3 size={19}/></div></div>
      <div className="period-switch"><button className={mode==='week'?'selected':''} onClick={()=>setMode('week')} type="button">Esta semana</button><button className={mode==='month'?'selected':''} onClick={()=>setMode('month')} type="button">Este mês</button><button className="period-refresh" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button></div>
      <p className="report-range">Período a partir de {new Date(since+'T12:00:00').toLocaleDateString('pt-BR')}.</p>
    </section>
    <section className="metric-grid">
      <article className="metric-card"><div className="metric-heading"><span>Sacos produzidos</span><div className="metric-icon green"><Factory size={18}/></div></div><div className="metric-value">{number(totals.bags,0)}</div><div className="metric-foot"><span className="foot-neutral">{rows.length} apontamentos</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Toneladas produzidas</span><div className="metric-icon blue"><BarChart3 size={18}/></div></div><div className="metric-value">{number(totals.kg/1000)} <small>ton</small></div><div className="metric-foot"><span className="foot-neutral">Volume total no período</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Tempo parado</span><div className="metric-icon amber"><CalendarDays size={18}/></div></div><div className="metric-value">{number(totals.stoppage/60)} <small>h</small></div><div className="metric-foot"><span className="foot-neutral">Horas informadas nos apontamentos</span></div></article>
      <article className="metric-card"><div className="metric-heading"><span>Resultado bruto estimado</span><div className="metric-icon violet"><CircleDollarSign size={18}/></div></div><div className="metric-value">{money(totals.revenue-totals.cost)}</div><div className="metric-foot"><span className="foot-neutral">Receita potencial menos ingredientes</span></div></article>
    </section>
    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">PRODUÇÃO POR PRODUTO</span><h2>Resumo do período</h2></div></div>
      {loading?<div className="module-empty">Carregando relatórios...</div>:summary.length===0?<div className="module-empty"><BarChart3 size={23}/><strong>Não há dados neste período.</strong><span>Registros de produção serão agrupados por produto aqui.</span></div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Produto</th><th>Apontamentos</th><th>Sacos</th><th>Toneladas</th><th>Paradas</th><th>Custos</th><th>Receita potencial</th></tr></thead><tbody>{summary.map(r=><tr key={r.name}><td><strong>{r.name}</strong></td><td>{r.count}</td><td>{number(r.bags,0)}</td><td>{number(r.kg/1000)}</td><td>{number(r.stoppage/60)} h</td><td>{money(r.cost)}</td><td>{money(r.revenue)}</td></tr>)}</tbody></table></div>}
    </section>
    {message&&<div className="notice">{message}</div>}
  </div>
}
