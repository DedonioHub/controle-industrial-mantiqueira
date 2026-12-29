import {useTabDraft} from '../lib/usePersistentDraft'
import {pages,related} from './reportData'
import {RangeReport,Grid} from './PrintReport'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, CheckCircle2, ChevronDown, CircleDollarSign, Edit3, MessageSquareWarning, RefreshCw, Repeat2, Save, Search, Target, Trash2, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'

const db=supabase as any
const money=(value:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value||0)
const number=(value:number,digits=0)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value||0)
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const monthNow=()=>today().slice(0,7)
const monthStart=(month:string)=>month+'-01'
const nextMonthStart=(month:string)=>{const [y,m]=month.split('-').map(Number);const d=new Date(y,m,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01'}
const previousMonth=(month:string)=>{const [y,m]=month.split('-').map(Number);const d=new Date(y,m-2,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
const dateLabel=(value:string|null|undefined)=>value?new Date(value.slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—'
const monthLabel=(value:string)=>new Date(value+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'})
const timestampDate=(value:string)=>value.length>10?new Date(value).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}):value

type Seller={id:string;full_name:string;active:boolean;email?:string;phone?:string}
type Client={id:string;name:string;trade_name:string;document?:string;phone?:string;whatsapp?:string;email?:string;city?:string;state?:string;active?:boolean}
type Order={id:string;order_number:number;client_id:string;seller_id:string|null;order_date:string;total_amount:number;status:string;payment_method:string;expected_delivery_date:string|null;delivered_at:string|null}
type Item={id:string;order_id:string;product_id:string;quantity_bags:number;unit_price:number;line_total:number;commission_rate:number}
type Installment={id:string;order_id:string;installment_number:number;due_date:string;amount:number;received_at:string|null;payment_method:string}
type Complaint={id:string;seller_id:string;client_id:string;order_id:string|null;complaint_date:string;category:string;description:string;status:string;resolution:string;resolved_at:string|null;created_at:string;updated_at:string}
type ComplaintForm={client_id:string;order_id:string;complaint_date:string;category:string;description:string;status:string;resolution:string}
const emptyComplaint=():ComplaintForm=>({client_id:'',order_id:'',complaint_date:today(),category:'Atendimento',description:'',status:'aberta',resolution:''})
const complaintStatus:Record<string,string>={aberta:'Aberta',em_andamento:'Em andamento',resolvida:'Resolvida',cancelada:'Cancelada'}

type SellerClientRow={client:Client;orders:number;revenue:number;lastPurchase:string;open:number;overdue:number;repeat:boolean}

export default function SellerDashboardPage(){
  const [sellers,setSellers]=useState<Seller[]>([])
  const [selectedSeller,setSelectedSeller]=useTabDraft('SellerDashboardPage.selectedSeller','')
  const [clients,setClients]=useState<Client[]>([])
  const [orders,setOrders]=useState<Order[]>([])
  const [items,setItems]=useState<Item[]>([])
  const [installments,setInstallments]=useState<Installment[]>([])
  const [complaints,setComplaints]=useState<Complaint[]>([])
  const [month,setMonth]=useTabDraft('SellerDashboardPage.month',monthNow())
  const [search,setSearch]=useTabDraft('SellerDashboardPage.search','')
  const [complaintSearch,setComplaintSearch]=useTabDraft('SellerDashboardPage.complaintSearch','')
  const [complaintStatusFilter,setComplaintStatusFilter]=useTabDraft('SellerDashboardPage.complaintStatusFilter','')
  const [complaintFrom,setComplaintFrom]=useTabDraft('SellerDashboardPage.complaintFrom','')
  const [complaintTo,setComplaintTo]=useTabDraft('SellerDashboardPage.complaintTo','')
  const [showComplaintForm,setShowComplaintForm]=useTabDraft('SellerDashboardPage.showComplaintForm',false)
  const [editingComplaint,setEditingComplaint]=useTabDraft<string|null>('SellerDashboardPage.editingComplaint',null)
  const [complaintForm,setComplaintForm]=useTabDraft<ComplaintForm>('SellerDashboardPage.complaintForm',emptyComplaint())
  const [saving,setSaving]=useState(false)
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')
  const [activePanel,setActivePanel]=useTabDraft<'overview'|'clients'|'complaints'>('SellerDashboardPage.activePanel','overview')

  async function load(){
    setLoading(true);setMessage('')
    const [sellerResult,clientResult,orderResult,complaintResult]=await Promise.all([
      pages(db.from('sellers').select('id,full_name,active,email,phone').order('full_name')),
      pages(db.from('clients').select('id,name,trade_name,document,phone,whatsapp,email,city,state,active').order('name')),
      pages(db.from('commercial_orders').select('id,order_number,client_id,seller_id,order_date,total_amount,status,payment_method,expected_delivery_date').order('order_date',{ascending:false})),
      pages(db.from('seller_customer_complaints').select('*').order('complaint_date',{ascending:false})),
    ])
    const error=sellerResult.error||clientResult.error||orderResult.error||complaintResult.error
    if(error){setMessage(error.message);setLoading(false);return}
    const orderRows=(orderResult.data||[]) as Order[]
    const ids=orderRows.map(row=>row.id)
    let itemRows:Item[]=[]
    let installmentRows:Installment[]=[]
    let dateMap:Record<string,string>={}
    if(ids.length){
      const [itemResult,installmentResult,historyResult]=await Promise.all([
        related(ids,batch=>db.from('commercial_order_items').select('id,order_id,product_id,quantity_bags,unit_price,line_total,commission_rate').in('order_id',batch)),
        related(ids,batch=>db.from('commercial_order_installments').select('id,order_id,installment_number,due_date,amount,received_at,payment_method').in('order_id',batch)),
        related(ids,batch=>db.from('commercial_order_status_history').select('order_id,changed_at').in('order_id',batch).eq('new_status','entregue')),
      ])
      const childError=itemResult.error||installmentResult.error||historyResult.error
      if(childError){setMessage(childError.message);setLoading(false);return}
      itemRows=(itemResult.data||[]) as Item[]
      installmentRows=(installmentResult.data||[]) as Installment[]
      for(const row of historyResult.data||[])dateMap[row.order_id]=row.changed_at
    }
    const delivered=orderRows.map(row=>({...row,delivered_at:dateMap[row.id]||null}))
    setSellers((sellerResult.data||[]) as Seller[])
    setClients((clientResult.data||[]) as Client[])
    setOrders(delivered)
    setItems(itemRows)
    setInstallments(installmentRows)
    setComplaints((complaintResult.data||[]) as Complaint[])
    setSelectedSeller(current=>current||((sellerResult.data||[]).find((row:any)=>row.active)?.id||''))
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const seller=useMemo(()=>sellers.find(row=>row.id===selectedSeller)||null,[sellers,selectedSeller])
  const clientMap=useMemo(()=>new Map(clients.map(row=>[row.id,row])),[clients])
  const itemByOrder=useMemo(()=>{
    const map=new Map<string,Item[]>()
    for(const row of items){const list=map.get(row.order_id)||[];list.push(row);map.set(row.order_id,list)}
    return map
  },[items])
  const installmentsByOrder=useMemo(()=>{
    const map=new Map<string,Installment[]>()
    for(const row of installments){const list=map.get(row.order_id)||[];list.push(row);map.set(row.order_id,list)}
    return map
  },[installments])

  const sellerOrders=useMemo(()=>orders.filter(row=>row.seller_id===selectedSeller),[orders,selectedSeller])
  const deliveredOrders=useMemo(()=>sellerOrders.filter(row=>row.status==='entregue'&&Boolean(row.delivered_at)),[sellerOrders])
  const orderCommission=useMemo(()=>{
    const map=new Map<string,number>()
    for(const order of sellerOrders){
      const total=(itemByOrder.get(order.id)||[]).reduce((sum,item)=>sum+Number(item.line_total??item.quantity_bags*item.unit_price)*Number(item.commission_rate||0)/100,0)
      map.set(order.id,total)
    }
    return map
  },[sellerOrders,itemByOrder])
  const installmentCommission=useMemo(()=>{
    const paidByOrder=new Map<string,number>()
    const commissionPaidByOrder=new Map<string,number>()
    const commissionByMonth=new Map<string,number>()
    const commissionByReceivedDate=new Map<string,number>()
    for(const installment of installments){
      const order=sellerOrders.find(row=>row.id===installment.order_id)
      if(!order||order.status!=='entregue')continue
      const commission=orderCommission.get(order.id)||0
      if(installment.received_at){
        const amount=Number(installment.amount)
        const released=Number(order.total_amount)>0?commission*amount/Number(order.total_amount):0
        paidByOrder.set(order.id,(paidByOrder.get(order.id)||0)+amount)
        commissionPaidByOrder.set(order.id,(commissionPaidByOrder.get(order.id)||0)+released)
        const receivedMonth=timestampDate(installment.received_at).slice(0,7)
        commissionByReceivedDate.set(receivedMonth,(commissionByReceivedDate.get(receivedMonth)||0)+released)
      }
    }
    for(const order of deliveredOrders){
      const key=(order.delivered_at||order.order_date).slice(0,7)
      commissionByMonth.set(key,(commissionByMonth.get(key)||0)+(orderCommission.get(order.id)||0))
    }
    return {paidByOrder,commissionPaidByOrder,commissionByMonth,commissionByReceivedDate}
  },[installments,sellerOrders,deliveredOrders,orderCommission])

  const monthStartDate=monthStart(month)
  const nextMonthDate=nextMonthStart(month)
  const prevMonth=previousMonth(month)
  const previousStart=monthStart(prevMonth)
  const currentMonthOrders=deliveredOrders.filter(row=>timestampDate(row.delivered_at||row.order_date)>=monthStartDate&&timestampDate(row.delivered_at||row.order_date)<nextMonthDate)
  const previousMonthOrders=deliveredOrders.filter(row=>timestampDate(row.delivered_at||row.order_date)>=previousStart&&timestampDate(row.delivered_at||row.order_date)<monthStartDate)
  const currentSales=currentMonthOrders.reduce((sum,row)=>sum+Number(row.total_amount),0)
  const previousSales=previousMonthOrders.reduce((sum,row)=>sum+Number(row.total_amount),0)
  const salesToGoal=Math.max(0,previousSales-currentSales)
  const currentCommissionTotal=currentMonthOrders.reduce((sum,row)=>sum+(orderCommission.get(row.id)||0),0)
  const currentWeightedRate=currentSales>0?currentCommissionTotal/currentSales*100:0
  const releasedCommissionThisMonth=installmentCommission.commissionByReceivedDate.get(month)||0
  const allDeliveredCommission=deliveredOrders.reduce((sum,row)=>sum+(orderCommission.get(row.id)||0),0)
  const allReleasedCommission=deliveredOrders.reduce((sum,row)=>sum+(installmentCommission.commissionPaidByOrder.get(row.id)||0),0)
  const commissionPending=Math.max(0,allDeliveredCommission-allReleasedCommission)
  const sellerClientRows=useMemo(()=>{
    const map=new Map<string,SellerClientRow>()
    const todayValue=today()
    for(const order of sellerOrders){
      const client=clientMap.get(order.client_id)
      if(!client)continue
      const current=map.get(client.id)||{client,orders:0,revenue:0,lastPurchase:'',open:0,overdue:0,repeat:false}
      if(order.status==='entregue'){
        current.orders++
        current.revenue+=Number(order.total_amount)
        const when=order.delivered_at||order.order_date
        if(when>current.lastPurchase)current.lastPurchase=when
      }
      if(order.status==='entregue')for(const installment of installmentsByOrder.get(order.id)||[]){
        if(!installment.received_at){
          current.open+=Number(installment.amount)
          if(installment.due_date<todayValue)current.overdue+=Number(installment.amount)
        }
      }
      map.set(client.id,current)
    }
    for(const row of map.values())row.repeat=row.orders>1
    return [...map.values()].sort((a,b)=>b.revenue-a.revenue)
  },[sellerOrders,clientMap,installmentsByOrder])
  const distinctBuyers=sellerClientRows.filter(row=>row.orders>0)
  const repeatClients=distinctBuyers.filter(row=>row.repeat)
  const rebuyRate=distinctBuyers.length?repeatClients.length/distinctBuyers.length*100:0
  const overdueClients=sellerClientRows.filter(row=>row.overdue>0).sort((a,b)=>b.overdue-a.overdue)
  const totalOpen=sellerClientRows.reduce((sum,row)=>sum+row.open,0)
  const totalOverdue=sellerClientRows.reduce((sum,row)=>sum+row.overdue,0)
  const paidInstallments=installments.filter(row=>{
    const order=sellerOrders.find(item=>item.id===row.order_id)
    return order?.status==='entregue'&&row.received_at
  })
  const onTimePaid=paidInstallments.filter(row=>timestampDate(row.received_at!)<=row.due_date).length
  const onTimeRate=paidInstallments.length?onTimePaid/paidInstallments.length*100:0

  const monthlyHistory=useMemo(()=>{
    const months=new Map<string,number>()
    for(const order of deliveredOrders){
      const key=(order.delivered_at||order.order_date).slice(0,7)
      months.set(key,(months.get(key)||0)+Number(order.total_amount))
    }
    return [...months.entries()].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12)
  },[deliveredOrders])
  const monthSalesPercent=previousSales>0?currentSales/previousSales*100:(currentSales>0?100:0)

  const visibleClients=sellerClientRows.filter(row=>{
    const hay=[row.client.name,row.client.trade_name,row.client.document||'',row.client.city||''].join(' ').toLowerCase()
    return !search||hay.includes(search.toLowerCase())
  })
  const topClients=sellerClientRows.filter(row=>row.orders>0).slice(0,5)
  const sellerComplaints=complaints.filter(row=>row.seller_id===selectedSeller)
  const visibleComplaints=sellerComplaints.filter(row=>{
    const client=clientMap.get(row.client_id)
    const hay=[client?.name||'',client?.trade_name||'',row.description,row.category].join(' ').toLowerCase()
    return (!complaintSearch||hay.includes(complaintSearch.toLowerCase()))&&(!complaintStatusFilter||row.status===complaintStatusFilter)&&(!complaintFrom||row.complaint_date>=complaintFrom)&&(!complaintTo||row.complaint_date<=complaintTo)
  })

  function resetComplaint(){setComplaintForm(emptyComplaint());setEditingComplaint(null);setShowComplaintForm(false)}
  function editComplaint(row:Complaint){
    setComplaintForm({client_id:row.client_id,order_id:row.order_id||'',complaint_date:row.complaint_date,category:row.category,description:row.description,status:row.status,resolution:row.resolution||''})
    setEditingComplaint(row.id);setShowComplaintForm(true)
  }
  async function saveComplaint(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!selectedSeller||!complaintForm.client_id||!complaintForm.description.trim()){setMessage('Selecione o vendedor, cliente e descreva a reclamação.');return}
    setSaving(true);setMessage('')
    const payload={
      seller_id:selectedSeller,client_id:complaintForm.client_id,order_id:complaintForm.order_id||null,
      complaint_date:complaintForm.complaint_date,category:complaintForm.category,description:complaintForm.description.trim(),
      status:complaintForm.status,resolution:complaintForm.resolution.trim(),
      resolved_at:complaintForm.status==='resolvida'?new Date().toISOString():null,
      updated_at:new Date().toISOString(),
    }
    const result=editingComplaint
      ? await db.from('seller_customer_complaints').update(payload).eq('id',editingComplaint)
      : await db.from('seller_customer_complaints').insert({...payload,created_by:(await db.auth.getUser()).data.user?.id})
    if(result.error)setMessage(result.error.message)
    else{setMessage(editingComplaint?'Reclamação atualizada.':'Reclamação registrada.');resetComplaint();await load()}
    setSaving(false)
  }
  async function deleteComplaint(row:Complaint){
    if(!window.confirm('Excluir a reclamação deste cliente?'))return
    setSaving(true)
    const {error}=await db.from('seller_customer_complaints').delete().eq('id',row.id)
    if(error)setMessage(error.message);else{setMessage('Reclamação excluída.');await load()}
    setSaving(false)
  }

  const receivedOnTimeText=paidInstallments.length?number(onTimeRate,1)+'% das parcelas recebidas foram pagas no prazo':'Ainda sem pagamentos confirmados para avaliar pontualidade'
  const currentMonthOpenCommission=currentMonthOrders.reduce((sum,order)=>{
    const paid=installmentCommission.commissionPaidByOrder.get(order.id)||0
    return sum+Math.max(0,(orderCommission.get(order.id)||0)-paid)
  },0)

  return <div className="seller-dashboard">
    <section className="content-card seller-dashboard-header">
      <div><span className="overline">DESEMPENHO INDIVIDUAL</span><h2>Painel do vendedor</h2><p>Vendas, recebimentos, comissões, carteira de clientes e reclamações.</p></div>
      <div className="seller-dashboard-controls">
        <label>Vendedor<select value={selectedSeller} onChange={e=>setSelectedSeller(e.target.value)}><option value="">Selecione</option>{sellers.filter(row=>row.active).map(row=><option key={row.id} value={row.id}>{row.full_name}</option>)}</select></label>
        <label>Mês de referência<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
        <button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button>
      </div>
    </section>
    {seller&&month&&!loading&&<RangeReport key={month} title={'Painel · '+seller.full_name} initial={monthStartDate} until={new Date(Date.parse(nextMonthDate)-86400000).toISOString().slice(0,10)} build={async(a,b)=>{
        const inRange=(s:string)=>timestampDate(s)>=a&&timestampDate(s)<=b
        const delivered=deliveredOrders.filter(r=>inRange(r.delivered_at||r.order_date))
        const sales=delivered.reduce((s,r)=>s+Number(r.total_amount),0)
        const generated=delivered.reduce((s,r)=>s+(orderCommission.get(r.id)||0),0)
        const payments=paidInstallments.filter(r=>r.received_at&&inRange(r.received_at))
        const released=payments.reduce((s,r)=>{
          const total=Number(deliveredOrders.find(o=>o.id===r.order_id)?.total_amount||0)
          return s+(total?(orderCommission.get(r.order_id)||0)*Number(r.amount)/total:0)
        },0)
        return <>
          <Grid title="Resultado do período" columns={['Entregas','Vendas','Recebimentos','Ticket médio']} rows={[[delivered.length,money(sales),money(payments.reduce((s,r)=>s+Number(r.amount),0)),money(delivered.length?sales/delivered.length:0)]]}/>
          {a===monthStartDate&&b===new Date(Date.parse(nextMonthDate)-86400000).toISOString().slice(0,10)&&<p>Mês anterior · {money(previousSales)} · Falta para igualar · {money(salesToGoal)}</p>}
          <Grid title="Comissões" columns={['Gerada no período','Taxa média','Liberada no período','Pendente acumulada']} rows={[[money(generated),number(sales?generated*100/sales:0,2)+'%',money(released),money(commissionPending)]]}/>
          <Grid title="Entregas no período" columns={['Pedido','Entrega','Cliente','Valor','Comissão']} rows={delivered.map(r=>[r.order_number,dateLabel(timestampDate(r.delivered_at||r.order_date)),clientMap.get(r.client_id)?.name,money(r.total_amount),money(orderCommission.get(r.id)||0)])}/>
          <Grid title="Carteira acumulada até a emissão" columns={['Recompra','Pagamentos em dia','Em aberto','Vencido']} rows={[[number(rebuyRate,1)+'%',receivedOnTimeText,money(totalOpen),money(totalOverdue)]]}/>
          <Grid title="Clientes da carteira" columns={['Cliente','Pedidos','Vendas','Em aberto','Vencido']} rows={sellerClientRows.map(r=>[r.client.trade_name||r.client.name,r.orders,money(r.revenue),money(r.open),money(r.overdue)])}/>
          <Grid title="Ocorrências do período" columns={['Data','Cliente','Descrição','Situação','Resolução']} rows={sellerComplaints.filter(r=>inRange(r.complaint_date)).map(r=>[dateLabel(r.complaint_date),clientMap.get(r.client_id)?.name,r.description,r.status,r.resolution])}/>
        </>
      }}/>}
    {!selectedSeller?<section className="content-card"><div className="module-empty"><Users size={23}/><strong>Selecione um vendedor para consultar o painel.</strong></div></section>:<>
      <nav className="seller-dashboard-tabs">
        <button type="button" className={activePanel==='overview'?'active':''} onClick={()=>setActivePanel('overview')}>Resumo</button>
        <button type="button" className={activePanel==='clients'?'active':''} onClick={()=>setActivePanel('clients')}>Banco de clientes <span>{sellerClientRows.length}</span></button>
        <button type="button" className={activePanel==='complaints'?'active':''} onClick={()=>setActivePanel('complaints')}>Reclamações <span>{sellerComplaints.filter(row=>row.status==='aberta'||row.status==='em_andamento').length}</span></button>
      </nav>

      {activePanel==='overview'&&<>
        <section className="seller-welcome-strip"><div><span className="overline">VENDEDOR SELECIONADO</span><h3>{seller?.full_name}</h3><p>{monthLabel(month)} · Comparação com {monthLabel(prevMonth)}</p></div><div className="seller-month-progress"><strong>{number(monthSalesPercent,1)}%</strong><span>da venda do mês anterior</span><div className="seller-progress-track"><i style={{width:Math.min(100,monthSalesPercent)+'%'}}/></div></div></section>
        <section className="metric-grid seller-metrics">
          <article className="metric-card"><div className="metric-heading"><span>Vendas entregues no mês</span><CircleDollarSign size={17}/></div><div className="metric-value">{money(currentSales)}</div><div className="metric-foot">{currentMonthOrders.length} pedido(s) entregues</div></article>
          <article className="metric-card"><div className="metric-heading"><span>Falta para igualar mês anterior</span><Target size={17}/></div><div className="metric-value">{money(salesToGoal)}</div><div className="metric-foot">Mês anterior: {money(previousSales)}</div></article>
          <article className="metric-card"><div className="metric-heading"><span>Comissão liberada no mês</span><CheckCircle2 size={17}/></div><div className="metric-value">{money(releasedCommissionThisMonth)}</div><div className="metric-foot">Calculada sobre parcelas recebidas em {monthLabel(month)}</div></article>
          <article className="metric-card"><div className="metric-heading"><span>Comissão prevista a receber</span><CircleDollarSign size={17}/></div><div className="metric-value">{money(commissionPending)}</div><div className="metric-foot">Saldo de comissões dos pedidos entregues</div></article>
          <article className="metric-card"><div className="metric-heading"><span>% médio de comissão no mês</span><TrendingUpIcon/></div><div className="metric-value">{number(currentWeightedRate,2)}%</div><div className="metric-foot">Média ponderada dos percentuais dos produtos vendidos</div></article>
          <article className="metric-card"><div className="metric-heading"><span>Índice de recompra</span><Repeat2 size={17}/></div><div className="metric-value">{number(rebuyRate,1)}%</div><div className="metric-foot">{repeatClients.length} de {distinctBuyers.length} clientes compraram novamente</div></article>
          <article className="metric-card"><div className="metric-heading"><span>Contas de clientes vencidas</span><AlertCircle size={17}/></div><div className="metric-value">{money(totalOverdue)}</div><div className="metric-foot">{overdueClients.length} cliente(s) com parcela vencida</div></article>
          <article className="metric-card"><div className="metric-heading"><span>Em aberto a receber</span><CircleDollarSign size={17}/></div><div className="metric-value">{money(totalOpen)}</div><div className="metric-foot">{receivedOnTimeText}</div></article>
        </section>

        <section className="content-card seller-dashboard-card">
          <div className="seller-section-heading"><div><span className="overline">COMISSÃO E RECEBIMENTOS</span><h3>Como a comissão é liberada</h3><p>A comissão de cada produto é calculada sobre o valor da venda; a parcela correspondente só é liberada quando o recebimento é confirmado no Faturamento.</p></div></div>
          <div className="seller-commission-summary">
            <div><span>Comissão total dos pedidos entregues</span><strong>{money(allDeliveredCommission)}</strong></div>
            <div><span>Já liberada por recebimentos</span><strong>{money(allReleasedCommission)}</strong></div>
            <div><span>Saldo pendente de recebimento</span><strong>{money(commissionPending)}</strong></div>
            <div><span>Comissão ainda pendente dos pedidos deste mês</span><strong>{money(currentMonthOpenCommission)}</strong></div>
          </div>
          <div className="seller-section-heading compact"><div><span className="overline">CLIENTES COM PENDÊNCIAS</span><h3>Quem precisa de acompanhamento</h3></div><button type="button" className="small-action" onClick={()=>setActivePanel('clients')}>Abrir carteira <ChevronDown size={13}/></button></div>
          {overdueClients.length===0?<div className="seller-inline-empty">Nenhum cliente com parcela vencida neste momento.</div>:<div className="seller-overdue-list">{overdueClients.slice(0,6).map(row=><div key={row.client.id}><div><strong>{row.client.trade_name||row.client.name}</strong><small>{row.client.phone||row.client.whatsapp||'Sem telefone cadastrado'}</small></div><b>{money(row.overdue)} vencidos</b></div>)}</div>}
        </section>

        <div className="seller-overview-grid">
          <section className="content-card seller-dashboard-card">
            <div className="seller-section-heading"><div><span className="overline">CARTEIRA</span><h3>Top 5 clientes do vendedor</h3><p>Clientes com maior valor em vendas entregues no histórico.</p></div></div>
            {topClients.length===0?<div className="seller-inline-empty">Ainda não há vendas entregues para este vendedor.</div>:<div className="seller-top-clients">{topClients.map((row,index)=><div key={row.client.id}><span className="sales-rank">{index+1}</span><div><strong>{row.client.trade_name||row.client.name}</strong><small>{row.orders} pedidos · última compra {dateLabel(row.lastPurchase)}</small></div><b>{money(row.revenue)}</b></div>)}</div>}
          </section>
          <section className="content-card seller-dashboard-card">
            <div className="seller-section-heading"><div><span className="overline">EVOLUÇÃO</span><h3>Vendas por mês</h3><p>Últimos 12 meses com vendas entregues.</p></div></div>
            {monthlyHistory.length===0?<div className="seller-inline-empty">Sem histórico de vendas.</div>:<div className="seller-month-history">{monthlyHistory.map(([key,value])=><div key={key}><span>{monthLabel(key)}</span><div><i style={{width:(value/Math.max(...monthlyHistory.map(item=>item[1]),1)*100)+'%'}}/></div><b>{money(value)}</b></div>)}</div>}
          </section>
        </div>
      </>}

      {activePanel==='clients'&&<section className="content-card seller-dashboard-card">
        <div className="seller-section-heading"><div><span className="overline">BANCO DE CLIENTES</span><h3>Carteira de {seller?.full_name}</h3><p>Clientes relacionados aos pedidos do vendedor, com histórico de recompra e situação dos recebimentos.</p></div></div>
        <div className="seller-client-summary"><div><span>Clientes na carteira</span><strong>{sellerClientRows.length}</strong></div><div><span>Clientes recorrentes</span><strong>{repeatClients.length}</strong></div><div><span>Clientes com atraso</span><strong>{overdueClients.length}</strong></div><div><span>Saldo vencido</span><strong>{money(totalOverdue)}</strong></div></div>
        <div className="seller-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar cliente, cidade ou nome..."/></div>
        {visibleClients.length===0?<div className="seller-inline-empty">Nenhum cliente encontrado.</div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Cliente</th><th>Contato</th><th>Pedidos entregues</th><th>Vendas</th><th>Última compra</th><th>Recompra</th><th>Em aberto</th><th>Vencido</th></tr></thead><tbody>{visibleClients.map(row=><tr key={row.client.id}><td><strong>{row.client.trade_name||row.client.name}</strong><small className="cell-subtitle">{row.client.city?row.client.city+' / '+row.client.state:''}</small></td><td>{row.client.phone||row.client.whatsapp||'—'}<small className="cell-subtitle">{row.client.email||''}</small></td><td>{row.orders}</td><td>{money(row.revenue)}</td><td>{dateLabel(row.lastPurchase)}</td><td><span className={'table-status '+(row.repeat?'ok':'')}>{row.repeat?'Recorrente':'Sem recompra'}</span></td><td>{money(row.open)}</td><td className={row.overdue>0?'seller-overdue-value':''}>{money(row.overdue)}</td></tr>)}</tbody></table></div>}
      </section>}

      {activePanel==='complaints'&&<section className="content-card seller-dashboard-card">
        <div className="seller-section-heading"><div><span className="overline">RELACIONAMENTO COM CLIENTES</span><h3>Reclamações e ocorrências</h3><p>Registre, acompanhe e resolva reclamações relacionadas ao vendedor.</p></div><button type="button" className="primary-button" onClick={()=>{setComplaintForm(emptyComplaint());setEditingComplaint(null);setShowComplaintForm(v=>!v)}}>{showComplaintForm?'Fechar':'Nova reclamação'}</button></div>
        {showComplaintForm&&<form className="seller-complaint-form" onSubmit={saveComplaint}>
          <div className="seller-complaint-fields">
            <label>Cliente<select value={complaintForm.client_id} onChange={e=>setComplaintForm(v=>({...v,client_id:e.target.value,order_id:''}))} required><option value="">Selecione o cliente</option>{sellerClientRows.map(row=><option key={row.client.id} value={row.client.id}>{row.client.trade_name||row.client.name}</option>)}</select></label>
            <label>Pedido relacionado<select value={complaintForm.order_id} onChange={e=>setComplaintForm(v=>({...v,order_id:e.target.value}))}><option value="">Sem pedido específico</option>{sellerOrders.filter(row=>row.client_id===complaintForm.client_id).map(row=><option key={row.id} value={row.id}>#{String(row.order_number).padStart(5,'0')} · {dateLabel(row.order_date)}</option>)}</select></label>
            <label>Data da reclamação<input type="date" value={complaintForm.complaint_date} onChange={e=>setComplaintForm(v=>({...v,complaint_date:e.target.value}))} required/></label>
            <label>Categoria<select value={complaintForm.category} onChange={e=>setComplaintForm(v=>({...v,category:e.target.value}))}><option>Atendimento</option><option>Qualidade do produto</option><option>Entrega / prazo</option><option>Preço / cobrança</option><option>Pedido incorreto</option><option>Outro</option></select></label>
            <label>Status<select value={complaintForm.status} onChange={e=>setComplaintForm(v=>({...v,status:e.target.value}))}>{Object.entries(complaintStatus).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
            <label className="wide">Descrição da reclamação<textarea rows={3} value={complaintForm.description} onChange={e=>setComplaintForm(v=>({...v,description:e.target.value}))} required/></label>
            <label className="wide">Providência / solução<textarea rows={2} value={complaintForm.resolution} onChange={e=>setComplaintForm(v=>({...v,resolution:e.target.value}))}/></label>
          </div>
          <div className="seller-complaint-actions"><span className="form-hint">O histórico fica vinculado ao vendedor e ao cliente, mesmo se o pedido for arquivado.</span><div><button type="button" className="secondary-button" onClick={resetComplaint}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}><Save size={14}/>{saving?'Salvando...':editingComplaint?'Salvar alterações':'Registrar reclamação'}</button></div></div>
        </form>}
        <div className="seller-complaint-toolbar"><div className="seller-search"><Search size={15}/><input value={complaintSearch} onChange={e=>setComplaintSearch(e.target.value)} placeholder="Pesquisar cliente, categoria ou descrição..."/></div><label>De <input type="date" value={complaintFrom} onChange={e=>setComplaintFrom(e.target.value)}/></label><label>Até <input type="date" value={complaintTo} onChange={e=>setComplaintTo(e.target.value)}/></label><select value={complaintStatusFilter} onChange={e=>setComplaintStatusFilter(e.target.value)}><option value="">Todos os status</option>{Object.entries(complaintStatus).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>
        {visibleComplaints.length===0?<div className="seller-inline-empty"><MessageSquareWarning size={20}/>Nenhuma reclamação cadastrada para este vendedor.</div>:<div className="seller-complaint-list">{visibleComplaints.map(row=><article className="seller-complaint-row" key={row.id}>
          <div className="seller-complaint-date">{dateLabel(row.complaint_date)}</div>
          <div className="seller-complaint-main"><strong>{clientMap.get(row.client_id)?.trade_name||clientMap.get(row.client_id)?.name||'Cliente'}</strong><small>{row.category}{row.order_id?' · Pedido #'+String(sellerOrders.find(item=>item.id===row.order_id)?.order_number||'').padStart(5,'0'):''}</small><p>{row.description}</p>{row.resolution&&<div className="seller-complaint-resolution"><b>Providência:</b> {row.resolution}</div>}</div>
          <span className={'table-status '+(row.status==='resolvida'?'ok':row.status==='aberta'?'warning':'')}>{complaintStatus[row.status]||row.status}</span>
          <div className="table-actions"><button type="button" className="small-action" onClick={()=>editComplaint(row)}><Edit3 size={13}/> Editar</button><button type="button" className="small-action danger-text" onClick={()=>void deleteComplaint(row)} disabled={saving}><Trash2 size={13}/> Excluir</button></div>
        </article>)}</div>}
      </section>}
    </>}
    {loading&&<div className="module-message">Atualizando informações do vendedor...</div>}
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}

function TrendingUpIcon(){return <Target size={17}/>}
