import { useEffect, useState } from 'react'
import { ArrowDownCircle, ArrowUpCircle, CircleDollarSign, RefreshCw, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'

const db = supabase as any
type Entry = { id: string; description: string; entry_type: 'entrada' | 'saida'; amount: number; due_date: string; remaining: number }
type Installment = { id: string; order_id: string; installment_number: number; payment_method: string; due_date: string; amount: number; received_at: string | null }
type CashMovement = { date: string; direction: 'entrada' | 'saida'; amount: number }
const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0)
const localDate = (value: Date) => value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0')
const weekStartFor = (value: Date) => { const date = new Date(value.getFullYear(), value.getMonth(), value.getDate()); date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); return localDate(date) }
const shiftDate = (value: string, days: number) => { const date = new Date(value + 'T12:00:00'); date.setDate(date.getDate() + days); return localDate(date) }
const startTimestamp = (value: string) => new Date(value + 'T00:00:00-03:00').toISOString()
const endTimestamp = (value: string) => new Date(value + 'T23:59:59.999-03:00').toISOString()
const dateLabel = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString('pt-BR')

async function fetchCashMovements(fromDate: string, toDate: string): Promise<CashMovement[]> {
  if (fromDate > toDate) return []
  const [settlementResult, receiptResult] = await Promise.all([
    db.from('financial_settlements')
      .select('id,settlement_date,amount,financial_entries!inner(entry_type,active,chart_accounts(dre_group))')
      .eq('financial_entries.active', true)
      .gte('settlement_date', fromDate).lte('settlement_date', toDate),
    db.from('commercial_order_installments')
      .select('id,amount,received_at')
      .not('received_at', 'is', null)
      .gte('received_at', startTimestamp(fromDate)).lte('received_at', endTimestamp(toDate)),
  ])
  if (settlementResult.error) throw settlementResult.error
  if (receiptResult.error) throw receiptResult.error
  const settlements: CashMovement[] = (settlementResult.data || []).map((row: any) => {
    const entry=Array.isArray(row.financial_entries)?row.financial_entries[0]:row.financial_entries
    const account=Array.isArray(entry?.chart_accounts)?entry.chart_accounts[0]:entry?.chart_accounts
    if(Number(account?.dre_group||0)===8)return null
    return {
      date: row.settlement_date,
      direction: entry?.entry_type === 'entrada' ? 'entrada' : 'saida',
      amount: Number(row.amount || 0),
    }
  }).filter((row: CashMovement|null): row is CashMovement => row!==null)
  const receipts: CashMovement[] = (receiptResult.data || []).map((row: any) => ({
    date: String(row.received_at).slice(0, 10),
    direction: 'entrada',
    amount: Number(row.amount || 0),
  }))
  return [...settlements, ...receipts]
}

export default function FinancialDashboardPage() {
  const today = localDate(new Date())
  const weekStart = weekStartFor(new Date())
  const weekEnd = shiftDate(weekStart, 6)
  const [cashBalance, setCashBalance] = useState(0)
  const [payable, setPayable] = useState<Entry[]>([])
  const [receivableEntries, setReceivableEntries] = useState<Entry[]>([])
  const [receivableInstallments, setReceivableInstallments] = useState<Installment[]>([])
  const [boletos, setBoletos] = useState(0)
  const [dailyRows, setDailyRows] = useState<Array<{ date: string; incoming: number; outgoing: number }>>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')

  async function load() {
    setLoading(true)
    setMessage('')
    try {
      const [entryResult, orderResult, openingResult] = await Promise.all([
        db.from('financial_entries').select('id,description,entry_type,amount,due_date')
          .eq('active', true).gte('due_date', weekStart).lte('due_date', weekEnd)
          .order('due_date').limit(2000),
        db.from('commercial_orders').select('id,order_number').eq('status', 'entregue')
          .order('order_date', { ascending: false }).limit(1500),
        db.from('cash_flow_daily_openings').select('movement_date,opening_balance')
          .lte('movement_date', today).order('movement_date', { ascending: false }).limit(1).maybeSingle(),
      ])
      if (entryResult.error) throw entryResult.error
      if (orderResult.error) throw orderResult.error
      if (openingResult.error) throw openingResult.error

      const entries = (entryResult.data || []) as Entry[]
      const entryIds = entries.map(row => row.id)
      let settlementRows: Array<{ entry_id: string; amount: number }> = []
      if (entryIds.length) {
        const result = await db.from('financial_settlements').select('entry_id,amount').in('entry_id', entryIds)
        if (result.error) throw result.error
        settlementRows = result.data || []
      }
      const paidByEntry = new Map<string, number>()
      for (const row of settlementRows) paidByEntry.set(row.entry_id, (paidByEntry.get(row.entry_id) || 0) + Number(row.amount || 0))
      const openEntry = (row: Entry) => Math.max(0, Number(row.amount) - (paidByEntry.get(row.id) || 0))
      const duePayables = entries.filter(row => row.entry_type === 'saida' && openEntry(row) > 0.01)
      const dueReceivables = entries.filter(row => row.entry_type === 'entrada' && openEntry(row) > 0.01)

      const orderIds = (orderResult.data || []).map((row: any) => row.id)
      let installments: Installment[] = []
      if (orderIds.length) {
        const result = await db.from('commercial_order_installments')
          .select('id,order_id,installment_number,payment_method,due_date,amount,received_at')
          .in('order_id', orderIds).order('due_date').limit(6000)
        if (result.error) throw result.error
        installments = (result.data || []) as Installment[]
      }
      const pendingInstallments = installments.filter(row => !row.received_at)
      const weekInstallments = pendingInstallments.filter(row => row.due_date >= weekStart && row.due_date <= weekEnd)
      const openBoletos = pendingInstallments.filter(row => row.payment_method === 'boleto').reduce((sum, row) => sum + Number(row.amount), 0)

      const opening = openingResult.data
      const balanceFrom = opening?.movement_date || '1900-01-01'
      const [balanceMovements, chartMovements] = await Promise.all([
        fetchCashMovements(balanceFrom, today),
        fetchCashMovements(weekStart, weekEnd),
      ])
      const balanceNet = balanceMovements.reduce((sum, row) => sum + (row.direction === 'entrada' ? row.amount : -row.amount), 0)
      setCashBalance(Number(opening?.opening_balance || 0) + balanceNet)

      const daily = Array.from({ length: 7 }, (_, index) => {
        const date = shiftDate(weekStart, index)
        const dayRows = chartMovements.filter(row => row.date === date)
        return {
          date,
          incoming: dayRows.filter(row => row.direction === 'entrada').reduce((sum, row) => sum + row.amount, 0),
          outgoing: dayRows.filter(row => row.direction === 'saida').reduce((sum, row) => sum + row.amount, 0),
        }
      })
      setDailyRows(daily)
      setPayable(duePayables.map(row => ({ ...row, remaining: openEntry(row) })))
      setReceivableEntries(dueReceivables.map(row => ({ ...row, remaining: openEntry(row) })))
      setReceivableInstallments(weekInstallments)
      setBoletos(openBoletos)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível carregar o painel financeiro.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const receivableTotal = receivableEntries.reduce((sum, row) => sum + row.remaining, 0) + receivableInstallments.reduce((sum, row) => sum + Number(row.amount), 0)
  const maxDaily = Math.max(1, ...dailyRows.flatMap(row => [row.incoming, row.outgoing]))

  return <div className="finance-module-stack">
    <section className="content-card finance-dashboard-header">
      <div><span className="overline">GESTÃO FINANCEIRA · MANTIQUEIRA PET</span><h2>Painel Financeiro</h2><p>Posição de caixa, compromissos e recebimentos da semana.</p></div>
      <button type="button" className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''}/> Atualizar dados</button>
    </section>

    {loading ? <div className="module-empty">Carregando indicadores financeiros...</div> : <>
      <section className="metric-grid financial-dashboard-metrics">
        <article className="metric-card"><div className="metric-heading"><span>Valor em caixa</span><div className="metric-icon green"><Wallet size={18}/></div></div><div className="metric-value">{money(cashBalance)}</div><div className="metric-foot"><span className="foot-neutral">Saldo inicial mais movimentações efetivadas</span></div></article>
        <article className="metric-card"><div className="metric-heading"><span>Boletos faturados</span><div className="metric-icon blue"><CircleDollarSign size={18}/></div></div><div className="metric-value">{money(boletos)}</div><div className="metric-foot"><span className="foot-neutral">Parcelas em boleto ainda não recebidas</span></div></article>
        <article className="metric-card"><div className="metric-heading"><span>Contas a pagar · semana</span><div className="metric-icon amber"><ArrowDownCircle size={18}/></div></div><div className="metric-value">{money(payable.reduce((sum, row) => sum + row.remaining, 0))}</div><div className="metric-foot"><span className="foot-neutral">{payable.length} conta(s) em aberto com vencimento na semana</span></div></article>
        <article className="metric-card"><div className="metric-heading"><span>Contas a receber · semana</span><div className="metric-icon violet"><ArrowUpCircle size={18}/></div></div><div className="metric-value">{money(receivableTotal)}</div><div className="metric-foot"><span className="foot-neutral">{receivableEntries.length + receivableInstallments.length} recebimento(s) previsto(s) na semana</span></div></article>
      </section>

      <section className="content-card finance-dashboard-daily">
        <div className="module-card-title"><div><span className="overline">DEMONSTRATIVO DIA A DIA</span><h2>Entradas e saídas realizadas</h2><p>Movimentações efetivadas na semana de {dateLabel(weekStart)} a {dateLabel(weekEnd)}.</p></div></div>
        <div className="finance-daily-chart">
          {dailyRows.map(row => <div className="finance-daily-column" key={row.date}>
            <div className="finance-daily-bars">
              <div className="finance-daily-bar incoming" style={{ height: Math.max(2, row.incoming / maxDaily * 100) + '%' }} title={'Entradas: ' + money(row.incoming)} />
              <div className="finance-daily-bar outgoing" style={{ height: Math.max(2, row.outgoing / maxDaily * 100) + '%' }} title={'Saídas: ' + money(row.outgoing)} />
            </div>
            <strong>{new Date(row.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</strong>
            <span>{money(row.incoming - row.outgoing)}</span>
          </div>)}
        </div>
        <div className="finance-daily-legend"><span><i className="incoming"/> Entradas</span><span><i className="outgoing"/> Saídas</span></div>
      </section>

      <section className="finance-dashboard-lists">
        <article className="content-card finance-dashboard-list">
          <div className="module-card-title"><div><span className="overline">COMPROMISSOS</span><h2>Contas a pagar esta semana</h2></div></div>
          {payable.length === 0 ? <div className="module-empty">Nenhuma conta a pagar com vencimento nesta semana.</div> : payable.map(row => <div className="finance-dashboard-row" key={row.id}><span><strong>{row.description}</strong><small>Vencimento {dateLabel(row.due_date)}</small></span><b>{money(row.remaining)}</b></div>)}
        </article>
        <article className="content-card finance-dashboard-list">
          <div className="module-card-title"><div><span className="overline">RECEBIMENTOS</span><h2>Contas a receber esta semana</h2></div></div>
          {receivableEntries.length + receivableInstallments.length === 0 ? <div className="module-empty">Nenhum recebimento previsto nesta semana.</div> : <>
            {receivableEntries.map(row => <div className="finance-dashboard-row" key={row.id}><span><strong>{row.description}</strong><small>Vencimento {dateLabel(row.due_date)} · Conta financeira</small></span><b>{money(row.remaining)}</b></div>)}
            {receivableInstallments.map(row => <div className="finance-dashboard-row" key={row.id}><span><strong>Pedido · parcela {row.installment_number}</strong><small>Vencimento {dateLabel(row.due_date)} · {row.payment_method}</small></span><b>{money(row.amount)}</b></div>)}
          </>}
        </article>
      </section>
    </>}
    <div className="module-message">Os valores a pagar e receber consideram apenas saldos em aberto. O caixa considera baixas de contas e parcelas efetivamente recebidas, somadas ao último caixa inicial registrado na DFC.</div>
    {message && <div className="module-message" role="status">{message}</div>}
  </div>
}
