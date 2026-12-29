import {useTabDraft} from '../lib/usePersistentDraft'
import {pages,related} from './reportData'
import {PrintReport,Grid,period} from './PrintReport'
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, CircleDollarSign, RefreshCw, Repeat2, Trophy, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'

const db=supabase as any
const money=(value:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value||0)
const number=(value:number,digits=0)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value||0)
const isoDate=(date:Date)=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')
const today=()=>isoDate(new Date())
const startMonth=()=>isoDate(new Date(new Date().getFullYear(),new Date().getMonth(),1))
const dateLabel=(value:string|null|undefined)=>value?new Date(value.slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—'
const dateTime=(value:string|null|undefined)=>value?new Date(value).toLocaleString('pt-BR'):'—'
const timestampOnDate=(value:string)=>new Date(value+'T12:00:00-03:00').toISOString()
const monthLabel=(value:string)=>new Date(value+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'short',year:'2-digit'}).replace('.','')

type Order = {
  id:string;order_number:number;client_id:string;seller_id:string|null;order_date:string;total_amount:number
  payment_method:string;status:string
}
type Client = {id:string;name:string;trade_name:string}
type Seller = {id:string;full_name:string}
type Installment = {
  id:string;order_id:string;installment_number:number;payment_method:string;due_date:string;amount:number
  received_at:string|null;received_by:string|null;schedule_estimated:boolean
}
type DeliveredOrder = Order & {delivered_at:string}
type SaleItem = {order_id:string;product_id:string;quantity_bags:number;unit_price:number;line_total:number;commission_rate:number}
type SalesPoint = {label:string;value:number;detail:string}
const paymentNames:Record<string,string>={boleto:'Boleto',pix:'Pix',dinheiro:'Dinheiro',cartao_debito:'Cartão débito',cartao_credito:'Cartão crédito',misto:'Misto'}

function ReportDateRange({from,to,onFrom,onTo,onApply,loading}:{from:string;to:string;onFrom:(value:string)=>void;onTo:(value:string)=>void;onApply:()=>void;loading:boolean}) {
  return <div className="sales-date-range">
    <label>De <input type="date" value={from} max={to||undefined} onChange={e=>onFrom(e.target.value)}/></label>
    <label>Até <input type="date" value={to} min={from||undefined} onChange={e=>onTo(e.target.value)}/></label>
    <button type="button" className="primary-button" onClick={onApply} disabled={loading||!from||!to||from>to}>Aplicar período</button>
  </div>
}

export function BillingPage() {
  const [orders,setOrders]=useState<Order[]>([])
  const [clients,setClients]=useState<Client[]>([])
  const [sellers,setSellers]=useState<Seller[]>([])
  const [installments,setInstallments]=useState<Installment[]>([])
  const [deliveredAt,setDeliveredAt]=useState<Record<string,string>>({})
  const [loading,setLoading]=useState(true)
  const [savingId,setSavingId]=useState('')
  const [message,setMessage]=useState('')
  const [search,setSearch]=useTabDraft('BillingPage.search','')
  const [fromDate,setFromDate]=useTabDraft('BillingPage.fromDate','')
  const [toDate,setToDate]=useTabDraft('BillingPage.toDate','')
  const [stateFilter,setStateFilter]=useTabDraft<'all'|'open'|'paid'|'overdue'>('BillingPage.stateFilter','open')
  const [expanded,setExpanded]=useTabDraft<Record<string,boolean>>('BillingPage.expanded',{})
  const [receiptDates,setReceiptDates]=useTabDraft<Record<string,string>>('BillingPage.receiptDates',{})

  async function load() {
    setLoading(true);setMessage('')
    const [orderResult,clientResult,sellerResult]=await Promise.all([
      db.from('commercial_orders').select('id,order_number,client_id,seller_id,order_date,total_amount,payment_method,status').eq('status','entregue').order('order_date',{ascending:false}).limit(1500),
      db.from('clients').select('id,name,trade_name'),
      db.from('sellers').select('id,full_name'),
    ])
    const error=orderResult.error||clientResult.error||sellerResult.error
    if(error){setMessage(error.message);setLoading(false);return}
    const rows=(orderResult.data||[]) as Order[]
    const ids=rows.map(item=>item.id)
    if(ids.length){
      const [instResult,historyResult]=await Promise.all([
        db.from('commercial_order_installments').select('*').in('order_id',ids).order('due_date').order('installment_number'),
        db.from('commercial_order_status_history').select('order_id,changed_at').in('order_id',ids).eq('new_status','entregue'),
      ])
      if(instResult.error||historyResult.error){setMessage(instResult.error?.message||historyResult.error?.message||'Não foi possível carregar parcelas.');setLoading(false);return}
      setInstallments((instResult.data||[]) as Installment[])
      const dates:Record<string,string>={}
      for(const row of historyResult.data||[])dates[row.order_id]=row.changed_at
      setDeliveredAt(dates)
    }else{setInstallments([]);setDeliveredAt({})}
    setOrders(rows);setClients((clientResult.data||[]) as Client[]);setSellers((sellerResult.data||[]) as Seller[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const clientMap=useMemo(()=>new Map(clients.map(item=>[item.id,item])),[clients])
  const sellerMap=useMemo(()=>new Map(sellers.map(item=>[item.id,item])),[sellers])
  const todayValue=today()
  const filtered=installments.filter(item=>{
    const order=orders.find(row=>row.id===item.order_id)
    if(!order)return false
    const client=clientMap.get(order.client_id),seller=sellerMap.get(order.seller_id||'')
    const hay=[String(order.order_number),client?.name||'',client?.trade_name||'',seller?.full_name||''].join(' ').toLowerCase()
    const overdue=!item.received_at&&item.due_date<todayValue
    return (!search||hay.includes(search.toLowerCase()))
      &&(!fromDate||item.due_date>=fromDate)&&(!toDate||item.due_date<=toDate)
      &&(stateFilter==='all'||(stateFilter==='paid'&&Boolean(item.received_at))||(stateFilter==='open'&&!item.received_at)||(stateFilter==='overdue'&&overdue))
  })
  const grouped=useMemo(()=>{
    const map=new Map<string,Installment[]>()
    for(const item of filtered){const list=map.get(item.order_id)||[];list.push(item);map.set(item.order_id,list)}
    return [...map.entries()].sort((a,b)=>{
      const oa=orders.find(item=>item.id===a[0]),ob=orders.find(item=>item.id===b[0])
      return (deliveredAt[b[0]]||ob?.order_date||'').localeCompare(deliveredAt[a[0]]||oa?.order_date||'')
    })
  },[filtered,orders,deliveredAt])
  const openAmount=installments.filter(item=>!item.received_at).reduce((sum,item)=>sum+Number(item.amount),0)
  const paidAmount=installments.filter(item=>item.received_at).reduce((sum,item)=>sum+Number(item.amount),0)
  const overdueAmount=installments.filter(item=>!item.received_at&&item.due_date<todayValue).reduce((sum,item)=>sum+Number(item.amount),0)

  async function setReceived(item:Installment,received:boolean) {
    const selectedDate=receiptDates[item.id]||today()
    if(received&&!window.confirm('Confirmar recebimento da parcela '+item.installment_number+' no valor de '+money(Number(item.amount))+' em '+dateLabel(selectedDate)+'?'))return
    if(!received&&!window.confirm('Desfazer a baixa desta parcela e voltar a considerá-la em aberto?'))return
    setSavingId(item.id);setMessage('')
    const {error}=await db.rpc('set_commercial_installment_received',{
      p_installment_id:item.id,
      p_received_at:received?timestampOnDate(selectedDate):null,
    })
    if(error)setMessage(error.message)
    else setMessage(received?'Parcela marcada como recebida.':'Recebimento desfeito.')
    setSavingId('')
    if(!error)await load()
  }

  return <div className="sales-stack">
    <section className="content-card sales-card">
      <div className="sales-page-heading"><div><span className="overline">CONTAS A RECEBER</span><h2>Recebimentos</h2><p>Controle os recebimentos das parcelas de pedidos já entregues.</p></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      <div className="billing-kpis">
        <div><span>Em aberto</span><strong>{money(openAmount)}</strong></div>
        <div><span>Recebido</span><strong>{money(paidAmount)}</strong></div>
        <div className="billing-overdue"><span>Vencido em aberto</span><strong>{money(overdueAmount)}</strong></div>
      </div>
      <div className="sales-filter-bar">
        <div className="sales-search"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar pedido, cliente ou vendedor..."/></div>
        <label>Vencimento de <input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label>
        <label>Até <input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label>
        <select value={stateFilter} onChange={e=>setStateFilter(e.target.value as typeof stateFilter)}>
          <option value="open">Em aberto</option><option value="overdue">Vencidas</option><option value="paid">Recebidas</option><option value="all">Todas</option>
        </select>
      </div>
    </section>

    {loading?<div className="module-empty">Carregando parcelas...</div>:grouped.length===0?<section className="content-card"><div className="module-empty"><CircleDollarSign size={22}/><strong>Nenhuma parcela encontrada.</strong><span>Somente parcelas de pedidos entregues aparecem nesta tela.</span></div></section>:(
      <section className="sales-order-list">
        {grouped.map(([orderId,rows])=>{
          const order=orders.find(item=>item.id===orderId)!
          const client=clientMap.get(order.client_id),seller=sellerMap.get(order.seller_id||'')
          const all=installments.filter(item=>item.order_id===orderId)
          const paid=all.filter(item=>item.received_at).length
          const isExpanded=Boolean(expanded[orderId])
          return <article className="content-card billing-order" key={orderId}>
            <button type="button" className="billing-order-header" onClick={()=>setExpanded(current=>({...current,[orderId]:!current[orderId]}))}>
              <span className="billing-order-main"><strong>Pedido #{String(order.order_number).padStart(5,'0')}</strong><b>{client?.trade_name||client?.name||'Cliente'}</b><small>{seller?.full_name||'Sem vendedor'} · Entregue em {dateTime(deliveredAt[orderId])}</small></span>
              <span className="billing-order-summary"><strong>{money(Number(order.total_amount))}</strong><small>{paid}/{all.length} parcelas recebidas · {rows.length} exibidas</small></span>
              <ChevronDown size={17} className={isExpanded?'rotate':''}/>
            </button>
            {isExpanded&&<div className="billing-installments">
              {rows.map(item=>{
                const overdue=!item.received_at&&item.due_date<todayValue
                return <div className={'billing-installment '+(overdue?'is-overdue':'')} key={item.id}>
                  <div className="billing-installment-ident"><strong>Parcela {item.installment_number}</strong><small>{paymentNames[item.payment_method]||item.payment_method} · Vencimento {dateLabel(item.due_date)}{item.schedule_estimated?' · Data sugerida (30 dias)':''}</small></div>
                  <strong className="billing-installment-value">{money(Number(item.amount))}</strong>
                  {item.received_at
                    ? <div className="billing-received"><span className="table-status ok"><CheckCircle2 size={12}/> Recebida</span><small>{dateTime(item.received_at)}</small><button type="button" className="small-action" onClick={()=>void setReceived(item,false)} disabled={savingId===item.id}>Desfazer</button></div>
                    : <div className="billing-receive-action"><label>Recebida em<input type="date" value={receiptDates[item.id]||today()} onChange={e=>setReceiptDates(current=>({...current,[item.id]:e.target.value}))}/></label><button type="button" className="primary-button" onClick={()=>void setReceived(item,true)} disabled={savingId===item.id}>{savingId===item.id?<RefreshCw className="spin" size={14}/>:<CheckCircle2 size={14}/>} Recebida</button></div>}
                </div>
              })}
            </div>}
          </article>
        })}
      </section>
    )}
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}

type SaleAggregate = {
  client_id:string;seller_id:string|null;order_count:number;revenue:number;commission:number;last_date:string
}
function SalesLineChart({items}:{items:SalesPoint[]}) {
  const width=900,height=300,left=82,right=24,top=22,bottom=54
  const chartWidth=width-left-right,chartHeight=height-top-bottom
  const maxValue=Math.max(1,...items.map(item=>item.value))*1.12
  const x=(index:number)=>left+(items.length<=1?chartWidth/2:index/(items.length-1))*chartWidth
  const y=(value:number)=>top+chartHeight-(value/maxValue)*chartHeight
  const points=items.map((item,index)=>x(index)+','+y(item.value)).join(' ')
  const ticks=[0,1,2,3,4]
  return <section className="content-card sales-card sales-chart-card">
    <div className="sales-panel-heading"><div><span className="overline">EVOLUÇÃO DAS VENDAS</span><h3>Vendas realizadas ao longo do tempo</h3><p>Valores de pedidos marcados como entregues, pela data efetiva da entrega.</p></div></div>
    {items.length===0?<div className="module-empty">Sem vendas entregues no período selecionado.</div>:<div className="sales-chart-wrap"><svg viewBox={'0 0 '+width+' '+height} role="img" aria-label="Gráfico de vendas por data">
      {ticks.map(tick=>{const val=maxValue*tick/4,yy=y(val);return <g key={tick}><line x1={left} y1={yy} x2={width-right} y2={yy} stroke="rgba(220,178,72,.15)" strokeDasharray="4 5"/><text x={left-10} y={yy+4} textAnchor="end" fill="#b9a982" fontSize="10">{money(val)}</text></g>})}
      <polyline points={points} fill="none" stroke="#d8ad43" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
      {items.map((item,index)=><g key={index}><circle cx={x(index)} cy={y(item.value)} r="5" fill="#f1d076" stroke="#17140e" strokeWidth="1.5"><title>{item.detail}</title></circle><text x={x(index)} y={height-24} textAnchor="middle" fill="#b9aa82" fontSize="9">{item.label}</text></g>)}
    </svg></div>}
  </section>
}

export function SalesSummaryPage() {
  const [fromDate,setFromDate]=useTabDraft('SalesSummaryPage.fromDate',startMonth())
  const [toDate,setToDate]=useTabDraft('SalesSummaryPage.toDate',today())
  const [appliedFrom,setAppliedFrom]=useTabDraft('SalesSummaryPage.appliedFrom',startMonth())
  const [appliedTo,setAppliedTo]=useTabDraft('SalesSummaryPage.appliedTo',today())
  const [orders,setOrders]=useState<DeliveredOrder[]>([])
  const [items,setItems]=useState<SaleItem[]>([])
  const [installments,setInstallments]=useState<Installment[]>([])
  const [clients,setClients]=useState<Client[]>([])
  const [sellers,setSellers]=useState<Seller[]>([])
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')

  async function load(){
    if(!appliedFrom||!appliedTo||appliedFrom>appliedTo){setMessage('Informe um período válido.');return}
    setLoading(true);setMessage('')
    const fromTs=timestampOnDate(appliedFrom)
    const toTs=new Date(appliedTo+'T23:59:59.999-03:00').toISOString()
    const historyResult=await pages(db.from('commercial_order_status_history').select('order_id,changed_at')
      .eq('new_status','entregue').gte('changed_at',fromTs).lte('changed_at',toTs).order('changed_at'))
    if(historyResult.error){setMessage(historyResult.error.message);setLoading(false);return}
    const dateByOrder=new Map<string,string>()
    for(const row of historyResult.data||[])dateByOrder.set(row.order_id,new Date(row.changed_at).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}))
    const ids=[...dateByOrder.keys()]
    if(!ids.length){setOrders([]);setItems([]);setInstallments([]);setClients([]);setSellers([]);setLoading(false);return}
    const [orderResult,itemResult,clientResult,sellerResult,installmentResult]=await Promise.all([
      related(ids,batch=>db.from('commercial_orders').select('id,order_number,client_id,seller_id,order_date,total_amount,payment_method,status').in('id',batch).eq('status','entregue')),
      related(ids,batch=>db.from('commercial_order_items').select('order_id,product_id,quantity_bags,unit_price,line_total,commission_rate').in('order_id',batch)),
      pages(db.from('clients').select('id,name,trade_name')),
      pages(db.from('sellers').select('id,full_name')),
      related(ids,batch=>db.from('commercial_order_installments').select('id,order_id,installment_number,due_date,amount,received_at,received_by,schedule_estimated').in('order_id',batch)),
    ])
    const error=orderResult.error||itemResult.error||clientResult.error||sellerResult.error||installmentResult.error
    if(error){setMessage(error.message);setLoading(false);return}
    setOrders((orderResult.data||[]).map((row:Order)=>({...row,delivered_at:dateByOrder.get(row.id)||row.order_date})))
    setItems((itemResult.data||[]) as SaleItem[])
    setInstallments((installmentResult.data||[]) as Installment[])
    setClients((clientResult.data||[]) as Client[])
    setSellers((sellerResult.data||[]) as Seller[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[appliedFrom,appliedTo])

  const clientMap=useMemo(()=>new Map(clients.map(item=>[item.id,item])),[clients])
  const sellerMap=useMemo(()=>new Map(sellers.map(item=>[item.id,item])),[sellers])
  const orderItems=useMemo(()=>{
    const map=new Map<string,SaleItem[]>()
    for(const item of items){const list=map.get(item.order_id)||[];list.push(item);map.set(item.order_id,list)}
    return map
  },[items])
  const totalRevenue=orders.reduce((sum,row)=>sum+Number(row.total_amount),0)
  const ticket=orders.length?totalRevenue/orders.length:0

  const byClient=useMemo(()=>{
    const map=new Map<string,SaleAggregate>()
    for(const order of orders){
      const current=map.get(order.client_id)||{client_id:order.client_id,seller_id:null,order_count:0,revenue:0,commission:0,last_date:''}
      current.order_count++;current.revenue+=Number(order.total_amount)
      current.last_date= current.last_date<order.delivered_at?order.delivered_at:current.last_date
      map.set(order.client_id,current)
    }
    return [...map.values()].sort((a,b)=>b.revenue-a.revenue)
  },[orders])
  const repeatClients=byClient.filter(item=>item.order_count>1)
  const repeatOrders=repeatClients.reduce((sum,item)=>sum+item.order_count-1,0)
  const repeatRate=orders.length?repeatOrders/orders.length*100:0

  const bySeller=useMemo(()=>{
    const map=new Map<string,SaleAggregate&{commissionReleased:number;commissionPending:number;monthly:Record<string,{orders:number;revenue:number}>}>()
    for(const order of orders){
      const key=order.seller_id||'unassigned'
      const current=map.get(key)||{client_id:'',seller_id:order.seller_id,order_count:0,revenue:0,commission:0,commissionReleased:0,commissionPending:0,last_date:'',monthly:{}}
      current.order_count++;current.revenue+=Number(order.total_amount)
      const month=order.delivered_at.slice(0,7)
      current.monthly[month]=current.monthly[month]||{orders:0,revenue:0}
      current.monthly[month].orders++;current.monthly[month].revenue+=Number(order.total_amount)
      current.last_date=current.last_date<order.delivered_at?order.delivered_at:current.last_date
      const orderCommission=(orderItems.get(order.id)||[]).reduce((sum,item)=>sum+Number(item.line_total??item.quantity_bags*item.unit_price)*Number(item.commission_rate||0)/100,0)
      const amountReceived=installments.filter(row=>row.order_id===order.id&&Boolean(row.received_at)).reduce((sum,row)=>sum+Number(row.amount),0)
      const released=Number(order.total_amount)>0?orderCommission*Math.min(1,amountReceived/Number(order.total_amount)):0
      current.commission+=orderCommission
      current.commissionReleased+=released
      current.commissionPending+=Math.max(0,orderCommission-released)
      map.set(key,current)
    }
    return [...map.values()].sort((a,b)=>b.revenue-a.revenue)
  },[orders,orderItems,installments])

  const salesPoints=useMemo(()=>{
    const daily=appliedTo&&appliedFrom?Math.round((new Date(appliedTo+'T12:00:00').getTime()-new Date(appliedFrom+'T12:00:00').getTime())/86400000)<=90:true
    const grouped=new Map<string,number>()
    for(const order of orders){
      const key=daily?order.delivered_at.slice(0,10):order.delivered_at.slice(0,7)
      grouped.set(key,(grouped.get(key)||0)+Number(order.total_amount))
    }
    return [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([key,value])=>({
      label:daily?new Date(key+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):monthLabel(key),
      value,
      detail:(daily?dateLabel(key):monthLabel(key))+': '+money(value),
    }))
  },[orders,appliedFrom,appliedTo])

  return <div className="sales-stack">
    <section className="content-card sales-card">
      <div className="sales-page-heading"><div><span className="overline">GESTÃO COMERCIAL</span><h2>Resumo de vendas</h2><p>Indicadores calculados somente sobre pedidos efetivamente entregues.</p></div><ReportDateRange from={fromDate} to={toDate} onFrom={setFromDate} onTo={setToDate} onApply={()=>{setAppliedFrom(fromDate);setAppliedTo(toDate)}} loading={loading}/></div>
      <PrintReport title="Resumo de vendas" subtitle={period(appliedFrom,appliedTo)} disabled={loading||!!message||fromDate!==appliedFrom||toDate!==appliedTo} build={()=><>
        <Grid title="Pedidos entregues" columns={['Pedidos','Vendas','Ticket médio','Clientes recorrentes','Recompras']} rows={[[orders.length,money(totalRevenue),money(ticket),repeatClients.length,repeatOrders+' · '+number(repeatRate,1)+'%']]}/>
        <Grid title="Desempenho por vendedor" columns={['Vendedor','Pedidos','Vendas','Comissão','Liberada','Pendente']} rows={bySeller.map(r=>[sellerMap.get(r.seller_id||'')?.full_name||'Sem vendedor',r.order_count,money(r.revenue),money(r.commission),money(r.commissionReleased),money(r.commissionPending)])}/>
        <Grid title="Clientes por volume de vendas" columns={['Cliente','Pedidos','Última entrega','Vendas']} rows={byClient.map(r=>[clientMap.get(r.client_id)?.trade_name||clientMap.get(r.client_id)?.name,r.order_count,dateLabel(r.last_date),money(r.revenue)])}/>
        <Grid title="Evolução das vendas" columns={['Período','Valor']} rows={salesPoints.map(r=>[r.label,money(r.value)])}/>
      </>}/>
    </section>
    <section className="metric-grid sales-metrics">
      <article className="metric-card"><div className="metric-heading"><span>Vendas entregues</span><CircleDollarSign size={17}/></div><div className="metric-value">{money(totalRevenue)}</div><div className="metric-foot">{orders.length} pedidos</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Ticket médio</span><Trophy size={17}/></div><div className="metric-value">{money(ticket)}</div><div className="metric-foot">Valor médio por pedido</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Clientes que recompraram</span><Repeat2 size={17}/></div><div className="metric-value">{repeatClients.length}</div><div className="metric-foot">{number(repeatRate,1)}% dos pedidos são recompras</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Pedidos de recompra</span><Users size={17}/></div><div className="metric-value">{repeatOrders}</div><div className="metric-foot">Pedidos além da primeira compra</div></article>
    </section>
    <SalesLineChart items={salesPoints}/>
    <div className="sales-summary-grid">
      <section className="content-card sales-card">
        <div className="sales-panel-heading"><div><span className="overline">RELACIONAMENTO</span><h3>Top 5 clientes</h3><p>Valor vendido, frequência de compras e ticket médio.</p></div></div>
        {loading?<div className="module-empty">Carregando...</div>:byClient.length===0?<div className="module-empty">Sem vendas no período.</div>:<div className="sales-top-list">{byClient.slice(0,5).map((item,index)=>{
          const client=clientMap.get(item.client_id)
          return <article className="sales-top-row" key={item.client_id}><span className="sales-rank">{index+1}</span><div className="sales-top-name"><strong>{client?.trade_name||client?.name||'Cliente'}</strong><small>{item.order_count} pedidos · última compra {dateLabel(item.last_date)}</small></div><div className="sales-top-value"><strong>{money(item.revenue)}</strong><small>Ticket {money(item.revenue/item.order_count)}</small><small>{item.order_count>1?'Cliente recorrente':'Primeira compra no período'}</small></div></article>
        })}</div>}
      </section>
      <section className="content-card sales-card">
        <div className="sales-panel-heading"><div><span className="overline">RECOMPRA</span><h3>Indicadores de recompra</h3><p>Clientes com mais de um pedido entregue no período escolhido.</p></div></div>
        <div className="repurchase-stat"><strong>{repeatClients.length}</strong><span>clientes recorrentes</span></div>
        <div className="repurchase-stat"><strong>{repeatOrders}</strong><span>compras adicionais</span></div>
        <div className="repurchase-stat"><strong>{number(byClient.length?repeatClients.length/byClient.length*100:0,1)}%</strong><span>dos clientes compraram mais de uma vez</span></div>
      </section>
    </div>
    <section className="content-card sales-card">
      <div className="sales-panel-heading"><div><span className="overline">DESEMPENHO COMERCIAL</span><h3>Ranking e indicadores por vendedor</h3><p>Comissão calculada por produto e percentual congelado no item do pedido.</p></div></div>
      {loading?<div className="module-empty">Carregando vendedores...</div>:bySeller.length===0?<div className="module-empty">Sem vendas atribuídas a vendedores no período.</div>:<div className="seller-sales-grid">{bySeller.map((item,index)=>{
        const seller=item.seller_id?sellerMap.get(item.seller_id):null
        return <article className="seller-sales-card" key={item.seller_id||'unassigned'}>
          <div className="seller-sales-top"><span className="sales-rank">{index+1}</span><div><strong>{seller?.full_name||'Sem vendedor atribuído'}</strong><small>{item.order_count} pedidos entregues</small></div></div>
          <div className="seller-sales-value">{money(item.revenue)}</div>
          <div className="seller-sales-kpis"><div><span>Ticket médio</span><strong>{money(item.revenue/item.order_count)}</strong></div><div><span>Comissão média</span><strong>{number(item.revenue>0?item.commission/item.revenue*100:0,2)}%</strong></div><div><span>Comissão liberada</span><strong>{money(item.commissionReleased)}</strong></div><div><span>Comissão pendente</span><strong>{money(item.commissionPending)}</strong></div></div>
          <div className="seller-months"><strong>Pedidos por mês</strong>{Object.entries(item.monthly).sort((a,b)=>a[0].localeCompare(b[0])).map(([month,summary])=><span key={month}>{monthLabel(month)} · {summary.orders} pedidos · {money(summary.revenue)}</span>)}</div>
        </article>
      })}</div>}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}
