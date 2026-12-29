import {Grid,RangeReport,br} from './PrintReport'
import {pages,records,related} from './reportData'
const businessDate=(ts:string)=>new Date(ts).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})
import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, FileText, RefreshCw, Save, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { usePersistentDraft } from '../lib/usePersistentDraft'

const db = supabase as any
type Activity = 'FCO' | 'FCI' | 'FCF'
type Direction = 'entrada' | 'saida'
type Movement = { id: string; date: string; description: string; direction: Direction; activity: Activity; amount: number; detail: string }
type Opening = { movement_date: string; opening_balance: number; notes: string }
type OpeningDraft = { value: string; notes: string; dirty: boolean }
type StockOutMovement = {
  id:string;quantity_bags:number;cpv_301:number;cpv_302:number;cpv_303:number;cpv_304:number;cpv_305:number
  products:{name:string}|null
}
const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0)
const localDate = (value: Date) => value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0')
const shiftDate = (value: string, days: number) => { const date = new Date(value + 'T12:00:00'); date.setDate(date.getDate() + days); return localDate(date) }
const dateLabel = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString('pt-BR')
const number = (value:number) => new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(value||0)
const startTimestamp = (value: string) => new Date(value + 'T00:00:00-03:00').toISOString()
const endTimestamp = (value: string) => new Date(value + 'T23:59:59.999-03:00').toISOString()
const activityForGroup = (group: number): Activity => group === 6 ? 'FCI' : group === 7 ? 'FCF' : 'FCO'

async function fetchMovements(fromDate: string, toDate: string): Promise<Movement[]> {
  if (fromDate > toDate) return []
  const [settlementResult, receiptResult] = await Promise.all([
    pages(db.from('financial_settlements')
      .select('id,settlement_date,amount,description,financial_entries!inner(description,entry_type,active,chart_accounts(dre_group,code,name))')
      .eq('financial_entries.active', true)
      .gte('settlement_date', fromDate).lte('settlement_date', toDate)
      .order('settlement_date')),
    pages(db.from('commercial_order_installments')
      .select('id,order_id,installment_number,amount,received_at,commercial_orders(order_number)')
      .not('received_at', 'is', null)
      .gte('received_at', startTimestamp(fromDate)).lte('received_at', endTimestamp(toDate))
      .order('received_at')),
  ])
  if (settlementResult.error) throw settlementResult.error
  if (receiptResult.error) throw receiptResult.error

  const settlements: Movement[] = (settlementResult.data || []).map((row: any):Movement|null => {
    const entry = Array.isArray(row.financial_entries) ? row.financial_entries[0] : row.financial_entries
    const account = Array.isArray(entry?.chart_accounts) ? entry.chart_accounts[0] : entry?.chart_accounts
    if (account?.code === '7.01' || Number(account?.dre_group || 0) === 8) return null
    const accountLabel = account ? String(account.code || '') + ' · ' + String(account.name || '') : 'Conta financeira'
    return {
      id: 'settlement-' + row.id,
      date: row.settlement_date,
      description: entry?.description || row.description || 'Baixa de conta',
      direction: entry?.entry_type === 'entrada' ? 'entrada' : 'saida',
      activity: activityForGroup(Number(account?.dre_group || 0)),
      amount: Number(row.amount || 0),
      detail: accountLabel,
    }
  }).filter((row: Movement | null): row is Movement => row !== null)
  const receipts: Movement[] = (receiptResult.data || []).map((row: any) => {
    const order = Array.isArray(row.commercial_orders) ? row.commercial_orders[0] : row.commercial_orders
    const orderNumber = order?.order_number ? String(order.order_number).padStart(5, '0') : String(row.order_id).slice(0, 8)
    return {
      id: 'receipt-' + row.id,
      date: businessDate(row.received_at),
      description: 'Recebimento do pedido #' + orderNumber + ' · parcela ' + row.installment_number,
      direction: 'entrada',
      activity: 'FCO',
      amount: Number(row.amount || 0),
      detail: 'Recebimento de cliente',
    }
  })
  return [...settlements, ...receipts].sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description))
}

export function CashFlowPage() {
  const [selectedDate, setSelectedDate] = usePersistentDraft<string>('cash-flow-selected-date',localDate(new Date()))
  const [openingDrafts,setOpeningDrafts]=usePersistentDraft<Record<string,OpeningDraft>>('cash-flow-opening-drafts',{})
  const currentOpeningDraft=openingDrafts[selectedDate]
  const openingValue=currentOpeningDraft?.value??'0.00'
  const openingNotes=currentOpeningDraft?.notes??''
  const [rows, setRows] = useState<Movement[]>([])
  const [stockOutRows,setStockOutRows]=useState<StockOutMovement[]>([])
  const [dailyInvoicedSales,setDailyInvoicedSales]=useState({count:0,total:0})
  const [savedOpening, setSavedOpening] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function load() {
    setLoading(true)
    setMessage('')
    try {
      const [currentResult, previousResult] = await Promise.all([
        db.from('cash_flow_daily_openings').select('*').eq('movement_date', selectedDate).maybeSingle(),
        db.from('cash_flow_daily_openings').select('*').lt('movement_date', selectedDate).order('movement_date', { ascending: false }).limit(1).maybeSingle(),
      ])
      if (currentResult.error) throw currentResult.error
      if (previousResult.error) throw previousResult.error

      let opening = 0
      let notes = ''
      let hasSavedOpening = false
      if (currentResult.data) {
        opening = Number(currentResult.data.opening_balance || 0)
        notes = currentResult.data.notes || ''
        hasSavedOpening = true
      } else if (previousResult.data) {
        const previous = previousResult.data as Opening
        const carryRows = await fetchMovements(previous.movement_date, shiftDate(selectedDate, -1))
        opening = Number(previous.opening_balance || 0) + carryRows.reduce((sum, row) => sum + (row.direction === 'entrada' ? row.amount : -row.amount), 0)
      }

      const [dayRows,stockResult,invoiceHistoryResult] = await Promise.all([
        fetchMovements(selectedDate, selectedDate),
        db.from('finished_goods_movements')
          .select('id,quantity_bags,cpv_301,cpv_302,cpv_303,cpv_304,cpv_305,products(name)')
          .eq('movement_type','order_out').eq('movement_date',selectedDate).order('created_at'),
        db.from('commercial_order_status_history').select('order_id')
          .eq('new_status','faturado')
          .gte('changed_at',startTimestamp(selectedDate)).lte('changed_at',endTimestamp(selectedDate)),
      ])
      if(stockResult.error)throw stockResult.error
      if(invoiceHistoryResult.error)throw invoiceHistoryResult.error
      const invoiceIds=[...new Set((invoiceHistoryResult.data||[]).map((row:any)=>row.order_id))]
      let invoiceTotal=0
      let invoiceCount=0
      if(invoiceIds.length){
        const invoiceOrdersResult=await db.from('commercial_orders').select('id,total_amount')
          .in('id',invoiceIds).in('status',['faturado','a_caminho','entregue'])
        if(invoiceOrdersResult.error)throw invoiceOrdersResult.error
        invoiceTotal=(invoiceOrdersResult.data||[]).reduce((sum:any,row:any)=>sum+Number(row.total_amount||0),0)
        invoiceCount=(invoiceOrdersResult.data||[]).length
      }
      setStockOutRows((stockResult.data||[]) as StockOutMovement[])
      setDailyInvoicedSales({count:invoiceCount,total:invoiceTotal})
      if(!openingDrafts[selectedDate]?.dirty){
        setOpeningDrafts(current=>current[selectedDate]?.dirty?current:{...current,[selectedDate]:{value:opening.toFixed(2),notes,dirty:false}})
      }
      setSavedOpening(hasSavedOpening&&!openingDrafts[selectedDate]?.dirty)
      setRows(dayRows)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível carregar o fluxo de caixa.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [selectedDate])

  const totals = useMemo(() => {
    const result: Record<Activity, { entrada: number; saida: number; saldo: number }> = {
      FCO: { entrada: 0, saida: 0, saldo: 0 },
      FCI: { entrada: 0, saida: 0, saldo: 0 },
      FCF: { entrada: 0, saida: 0, saldo: 0 },
    }
    for (const row of rows) result[row.activity][row.direction] += row.amount
    for (const key of ['FCO', 'FCI', 'FCF'] as Activity[]) result[key].saldo = result[key].entrada - result[key].saida
    return result
  }, [rows])
  const variation = totals.FCO.saldo + totals.FCI.saldo + totals.FCF.saldo
  const opening = Math.max(0, Number(openingValue) || 0)
  const closing = opening + variation
  const stockCpvTotal=stockOutRows.reduce((sum,row)=>sum+Number(row.cpv_301||0)+Number(row.cpv_302||0)+Number(row.cpv_303||0)+Number(row.cpv_304||0)+Number(row.cpv_305||0),0)
  const stockBagsTotal=stockOutRows.reduce((sum,row)=>sum+Number(row.quantity_bags||0),0)

  async function saveOpening() {
    const amount = Number(openingValue)
    if (!Number.isFinite(amount) || amount < 0) {
      setMessage('Informe um valor válido para o caixa inicial.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const { error } = await db.from('cash_flow_daily_openings').upsert({
        movement_date: selectedDate,
        opening_balance: amount,
        notes: openingNotes.trim(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'movement_date' })
      if (error) throw error
      setOpeningDrafts(current=>({...current,[selectedDate]:{value:amount.toFixed(2),notes:openingNotes.trim(),dirty:false}}))
      setMessage('Caixa inicial salvo para ' + dateLabel(selectedDate) + '.')
      setSavedOpening(true)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar o caixa inicial.')
    } finally {
      setSaving(false)
    }
  }

  const sections: Array<{ code: Activity; title: string; subtitle: string }> = [
    { code: 'FCO', title: 'Atividades Operacionais', subtitle: 'Recebimentos de clientes e pagamentos da operação' },
    { code: 'FCI', title: 'Atividades de Investimento', subtitle: 'Aquisição e venda de máquinas, equipamentos e investimentos' },
    { code: 'FCF', title: 'Atividades de Financiamento', subtitle: 'Empréstimos, financiamentos e movimentações de capital' },
  ]

  async function cashReport(a:string,b:string){
    const [prior,openings,moves,stock,history]=await Promise.all([
      db.from('cash_flow_daily_openings').select('*').lt('movement_date',a).order('movement_date',{ascending:false}).limit(1).maybeSingle(),
      records(db.from('cash_flow_daily_openings').select('*').gte('movement_date',a).lte('movement_date',b),'movement_date'),
      fetchMovements(a,b),
      records(db.from('finished_goods_movements').select('movement_date,quantity_bags,cpv_301,cpv_302,cpv_303,cpv_304,cpv_305,products(name)').eq('movement_type','order_out').gte('movement_date',a).lte('movement_date',b).order('movement_date')),
      records(db.from('commercial_order_status_history').select('order_id,changed_at').eq('new_status','faturado').gte('changed_at',startTimestamp(a)).lte('changed_at',endTimestamp(b)).order('changed_at'))
    ])
    if(prior.error)throw new Error(prior.error.message)
    const invoices=new Map<string,string>(history.map(r=>[r.order_id,businessDate(r.changed_at)]))
    const sales=await related([...invoices.keys()],ids=>db.from('commercial_orders').select('id,order_number,total_amount').in('id',ids).in('status',['faturado','a_caminho','entregue']))
    if(sales.error)throw new Error(sales.error.message)
    const saved=new Map(openings.map(r=>[r.movement_date,r]))
    const net=(r:Movement)=>r.direction==='entrada'?r.amount:-r.amount
    let balance=Number(saved.get(a)?.opening_balance||0)
    if(!saved.has(a)&&prior.data){
      const carry=await fetchMovements(prior.data.movement_date,shiftDate(a,-1))
      balance=Number(prior.data.opening_balance)+carry.reduce((s,r)=>s+net(r),0)
    }
    const initial=balance
    const days=new Map<string,number[]>()
    for(const r of moves){
      const day=days.get(r.date)||[0,0]
      day[r.direction==='entrada'?0:1]+=r.amount
      days.set(r.date,day)
    }
    const daily=[...new Set([a,...days.keys(),...saved.keys(),b])].sort().map(day=>{
      const [income,out]=days.get(day)||[0,0]
      const start=Number(saved.get(day)?.opening_balance??balance)
      const adjustment=start-balance
      balance=start+income-out
      return [br(day),money(adjustment),money(start),money(income),money(out),money(balance),saved.get(day)?.notes]
    })
    const variation=moves.reduce((s,r)=>s+net(r),0)
    const codes=['301','302','303','304','305']
    return <>
      <Grid title="Regime de caixa · aberturas salvas" columns={['Caixa inicial','Variação','Ajustes de abertura','Caixa final']} rows={[[initial,variation,balance-initial-variation,balance].map(money)]}/>
      <Grid title="Fluxos por atividade" columns={['Atividade','Entradas','Saídas','Saldo']} rows={sections.map(s=>{
        const flow=moves.filter(r=>r.activity===s.code)
        const sum=(d:Direction)=>flow.reduce((v,r)=>v+(r.direction===d?r.amount:0),0)
        return [s.code+' · '+s.title,money(sum('entrada')),money(sum('saida')),money(sum('entrada')-sum('saida'))]
      })}/>
      <Grid title="Aberturas e dias com movimento" columns={['Dia','Ajuste','Inicial','Entradas','Saídas','Final','Notas']} rows={daily}/>
      <Grid title="Movimentações" columns={['Data','Descrição','Atividade','Conta','Entrada','Saída']} rows={moves.map(r=>[br(r.date),r.description,r.activity,r.detail,r.direction==='entrada'?money(r.amount):'—',r.direction==='saida'?money(r.amount):'—'])}/>
      <Grid title={'Vendas faturadas · '+sales.data.length+' pedidos · '+money(sales.data.reduce((s,r)=>s+Number(r.total_amount),0))} columns={['Data','Pedido','Valor']} rows={sales.data.map(r=>[br(invoices.get(r.id)!),r.order_number,money(r.total_amount)])}/>
      <Grid title={'CPV · '+number(stock.reduce((s,r)=>s+Number(r.quantity_bags),0))+' sacos · '+money(stock.reduce((s,r)=>s+codes.reduce((t,c)=>t+Number(r['cpv_'+c]||0),0),0))} columns={['Data / produto','Sacos','3.01','3.02','3.03','3.04','3.05']} rows={stock.map(r=>[br(r.movement_date)+' · '+r.products?.name,r.quantity_bags,...codes.map(c=>money(Number(r['cpv_'+c]||0)))])}/>
    </>
  }

  return <div className="finance-module-stack">
    <section className="content-card cash-flow-header">
      <div className="finance-page-title">
        <div><span className="overline">CONTROLE DIÁRIO DE CAIXA</span><h2>DFC — Demonstrativo de Fluxo de Caixa</h2><p>Acompanhe o dinheiro que efetivamente entrou e saiu em cada dia.</p></div>
        <div className="finance-page-icon"><Wallet size={22}/></div>
      </div>
      <div className="cash-flow-controls">
        <label><CalendarDays size={15}/> Data do movimento <input type="date" value={selectedDate} onChange={event => setSelectedDate(event.target.value)}/></label>
        <button type="button" className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''}/> Atualizar</button>
      </div>
      <RangeReport key={selectedDate} initial={selectedDate} title="DFC · Fluxo de caixa" build={cashReport}/>
      <small>Impressão com saldos de abertura salvos. Salve alterações antes de imprimir.</small>
    </section>

    <section className="content-card cash-flow-opening">
      <div><span className="overline">SALDO DE ABERTURA</span><h3>Caixa Inicial</h3><p>{savedOpening ? 'Saldo de abertura registrado para este dia.' : 'Informe o saldo inicial do primeiro dia. Nos dias seguintes, o sistema calcula o saldo anterior automaticamente.'}</p></div>
      <div className="cash-flow-opening-fields">
        <label>Valor em caixa no início do dia<input type="number" min="0" step="0.01" value={openingValue} disabled={loading} onChange={event => {setOpeningDrafts(current=>({...current,[selectedDate]:{value:event.target.value,notes:current[selectedDate]?.notes||'',dirty:true}}));setSavedOpening(false)}}/></label>
        <label className="cash-flow-notes">Observação<input value={openingNotes} disabled={loading} onChange={event => {setOpeningDrafts(current=>({...current,[selectedDate]:{value:current[selectedDate]?.value||'0.00',notes:event.target.value,dirty:true}}));setSavedOpening(false)}} placeholder="Ex.: saldo bancário e dinheiro disponível"/></label>
        <button type="button" className="primary-button" onClick={() => void saveOpening()} disabled={saving || loading}><Save size={15}/>{saving ? 'Salvando...' : 'Salvar caixa inicial'}</button>
      </div>
    </section>

    {loading ? <div className="module-empty">Calculando fluxo de caixa...</div> : <>
      <section className="cash-flow-statement content-card">
        <div className="cash-flow-statement-heading"><div><span className="overline">MOVIMENTAÇÃO DO DIA</span><h3>{dateLabel(selectedDate)}</h3></div><span className="cash-flow-basis">Valores em reais · Regime de caixa</span></div>
        <div className="cash-flow-line cash-flow-opening-line"><strong>Caixa Inicial</strong><b>{money(opening)}</b></div>
        {sections.map(section => <div className="cash-flow-section" key={section.code}>
          <div className="cash-flow-section-heading"><strong>{section.code}</strong><span>{section.title}</span><small>{section.subtitle}</small></div>
          <div className="cash-flow-line"><span>(+) Entradas</span><b className="cash-positive">{money(totals[section.code].entrada)}</b></div>
          <div className="cash-flow-line"><span>(−) Saídas</span><b className="cash-negative">{money(totals[section.code].saida)}</b></div>
          <div className="cash-flow-line cash-flow-subtotal"><strong>= Saldo {section.code}</strong><b className={totals[section.code].saldo >= 0 ? 'cash-positive' : 'cash-negative'}>{money(totals[section.code].saldo)}</b></div>
        </div>)}
        <div className="cash-flow-line cash-flow-variation"><strong>= Variação de Caixa (FCO + FCI + FCF)</strong><b className={variation >= 0 ? 'cash-positive' : 'cash-negative'}>{money(variation)}</b></div>
        <div className="cash-flow-line cash-flow-final"><strong>Caixa Final</strong><b>{money(closing)}</b></div>
      </section>

      <section className="content-card cash-flow-detail">
        <div className="module-card-title"><div><span className="overline">DETALHAMENTO</span><h2>Movimentações do dia</h2><p>Somente baixas realizadas e parcelas efetivamente recebidas entram no fluxo.</p></div></div>
        {rows.length === 0 ? <div className="module-empty"><FileText size={22}/><strong>Nenhuma movimentação nesta data.</strong><span>Quando uma conta for baixada ou uma parcela for recebida, ela aparecerá aqui.</span></div> :
          <div className="table-scroll"><table className="module-table"><thead><tr><th>Descrição</th><th>Atividade</th><th>Classificação</th><th>Entradas</th><th>Saídas</th></tr></thead><tbody>
            {rows.map(row => <tr key={row.id}>
              <td><strong>{row.description}</strong><small className="cell-subtitle">{row.detail}</small></td>
              <td><span className={'cash-flow-tag ' + row.activity}>{row.activity}</span></td>
              <td>{row.direction === 'entrada' ? 'Entrada' : 'Saída'}</td>
              <td className="cash-positive">{row.direction === 'entrada' ? money(row.amount) : '—'}</td>
              <td className="cash-negative">{row.direction === 'saida' ? money(row.amount) : '—'}</td>
            </tr>)}
          </tbody></table></div>}
      </section>

      <section className="content-card cash-flow-detail">
        <div className="module-card-title"><div><span className="overline">INTEGRAÇÃO COM A DRE E VENDAS</span><h2>Vendas faturadas no dia</h2><p>Valor reconhecido na DRE por competência comercial. Não é somado ao caixa até que o recebimento seja confirmado nas parcelas.</p></div></div>
        <div className="cash-flow-line"><strong>{dailyInvoicedSales.count} pedido(s) faturado(s)</strong><b>{money(dailyInvoicedSales.total)}</b></div>
      </section>

      <section className="content-card cash-flow-detail">
        <div className="module-card-title"><div><span className="overline">BAIXA DE PRODUTOS ACABADOS</span><h2>CPV reconhecido na DRE</h2><p>Saídas de estoque causadas pelo faturamento. Este custo afeta o resultado da DRE, mas não é uma saída de dinheiro no dia.</p></div></div>
        <div className="cash-flow-line"><strong>{number(stockBagsTotal)} saco(s) baixado(s) do estoque</strong><b>{money(stockCpvTotal)}</b></div>
        {stockOutRows.length===0 ? <div className="module-empty">Nenhuma baixa de produto acabado nesta data.</div> :
          <div className="table-scroll"><table className="module-table"><thead><tr><th>Produto</th><th>Sacos</th><th>CPV 3.01</th><th>CPV 3.02</th><th>CPV 3.03</th><th>CPV 3.04</th><th>CPV 3.05</th><th>Total CPV</th></tr></thead><tbody>
            {stockOutRows.map(row=>{
              const total=Number(row.cpv_301||0)+Number(row.cpv_302||0)+Number(row.cpv_303||0)+Number(row.cpv_304||0)+Number(row.cpv_305||0)
              const product=Array.isArray(row.products)?row.products[0]:row.products
              return <tr key={row.id}><td><strong>{product?.name||'Produto acabado'}</strong></td><td>{number(Number(row.quantity_bags||0))}</td><td>{money(Number(row.cpv_301||0))}</td><td>{money(Number(row.cpv_302||0))}</td><td>{money(Number(row.cpv_303||0))}</td><td>{money(Number(row.cpv_304||0))}</td><td>{money(Number(row.cpv_305||0))}</td><td><strong>{money(total)}</strong></td></tr>
            })}
          </tbody></table></div>}
      </section>
    </>}
    <div className="module-message">DFC em regime de caixa: somente baixas efetivas de contas e parcelas realmente recebidas entram no movimento. Pagamentos de compras de estoque aparecem no FCO quando são pagos, mas não viram despesa da DRE nesse momento. O custo dos produtos é reconhecido na DRE quando o estoque acabado é baixado pelo faturamento do pedido. CAPEX e venda de imobilizado ficam no FCI; empréstimos e sócios no FCF. A conta 7.01 (transferências entre contas próprias) e as contas antigas do grupo 8 são excluídas para não duplicar o caixa.</div>
    {message && <div className="module-message" role="status">{message}</div>}
  </div>
}
