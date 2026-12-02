import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChartNoAxesCombined, Clock, Factory, Package, Search, TrendingUp, RefreshCw, Gauge } from 'lucide-react'
import { formatCurrency, formatNumber } from './utils/calculations'

interface ProductionRecord {
  id: number
  production_date: string
  product_id: string
  product_name?: string
  bags: number
  total_kg: number
  total_minutes: number
  stoppage_minutes: number
  estimated_revenue?: number
  ingredient_cost?: number
  periods?: Array<{ duration_minutes: number; frequency_hz: number }>
}

function Reports() {
  const [records, setRecords] = useState<ProductionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [productFilter, setProductFilter] = useState('all')
  const [periodFilter, setPeriodFilter] = useState('week')
  const [refreshing, setRefreshing] = useState(false)

  async function loadRecords(showRefresh = false) {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setLoadError('')
    try {
      const data = await window.mantiqueira.production.list()
      setRecords(data)
    } catch (error) {
      console.error(error)
      setLoadError('Não foi possível carregar o histórico do banco local.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => { loadRecords() }, [])

  const filteredRecords = useMemo(() => records.filter((record) => {
    const name = (record.product_name || record.product_id).toLowerCase()
    const matchesSearch = name.includes(search.toLowerCase())
    const matchesProduct = productFilter === 'all' || record.product_id === productFilter
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const monday = new Date(today)
    monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const recordDate = new Date(`${record.production_date}T12:00:00`)
    const matchesPeriod = periodFilter === 'all' ||
      (periodFilter === 'week' && recordDate >= monday && recordDate <= today) ||
      (periodFilter === 'month' && recordDate >= monthStart && recordDate <= today)
    return matchesSearch && matchesProduct && matchesPeriod
  }), [records, search, productFilter, periodFilter])

  const totalBags = filteredRecords.reduce((sum, item) => sum + Number(item.bags || 0), 0)
  const totalTons = filteredRecords.reduce((sum, item) => sum + Number(item.total_kg || 0), 0) / 1000
  const totalHours = filteredRecords.reduce((sum, item) => sum + Number(item.total_minutes || 0), 0) / 60
  const totalStoppages = filteredRecords.reduce((sum, item) => sum + Number(item.stoppage_minutes || 0), 0) / 60
  const totalRevenue = filteredRecords.reduce((sum, item) => sum + Number(item.estimated_revenue || 0), 0)
  const totalIngredientCost = filteredRecords.reduce((sum, item) => sum + Number(item.ingredient_cost || 0), 0)
  const grossResult = totalRevenue - totalIngredientCost
  const productivity = totalHours > 0 ? totalTons / totalHours : 0
  const dailyTotals = Array.from(filteredRecords.reduce((map, record) => {
    map.set(record.production_date, (map.get(record.production_date) || 0) + Number(record.total_kg || 0) / 1000)
    return map
  }, new Map<string, number>()).entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-7)
  const maxDailyTons = Math.max(1, ...dailyTotals.map(([, tons]) => tons))
  const productOptions = Array.from(new Map(records.map((record) => [
    record.product_id,
    { id: record.product_id, name: record.product_name || record.product_id },
  ])).values())

  return (
    <div className="reports-page">
      <section className="reports-hero">
        <div><span className="eyebrow">INTELIGÊNCIA OPERACIONAL</span><h2>Relatórios de produção</h2><p>Analise volume produzido, produtividade, paradas e desempenho por produto com base nos apontamentos salvos.</p></div>
        <button className="stock-refresh" onClick={() => loadRecords(true)} disabled={refreshing}><RefreshCw size={16}/>{refreshing ? 'Atualizando...' : 'Atualizar dados'}</button>
      </section>
      <section className="reports-kpis">
        <article className="kpi-card"><div className="kpi-top"><span>Total produzido</span><Package size={18} /></div><strong>{formatNumber(totalBags, 0)} <small>sacos</small></strong><p>Registros do período selecionado</p></article>
        <article className="kpi-card"><div className="kpi-top"><span>Produção total</span><Factory size={18} /></div><strong>{formatNumber(totalTons)} <small>ton</small></strong><p>Massa real registrada</p></article>
        <article className="kpi-card"><div className="kpi-top"><span>Horas trabalhadas</span><Clock size={18} /></div><strong>{formatNumber(totalHours)} <small>h</small></strong><p>Tempo total dos apontamentos</p></article>
        <article className="kpi-card"><div className="kpi-top"><span>Produtividade média</span><TrendingUp size={18} /></div><strong>{formatNumber(productivity)} <small>ton/h</small></strong><p>Produção dividida pelas horas registradas</p></article>
        <article className="kpi-card"><div className="kpi-top"><span>Faturamento registrado</span><TrendingUp size={18} /></div><strong>{formatCurrency(totalRevenue)}</strong><p>Receita estimada salva nos apontamentos</p></article>
        <article className="kpi-card"><div className="kpi-top"><span>Custo de matéria-prima</span><Package size={18} /></div><strong>{formatCurrency(totalIngredientCost)}</strong><p>Custos registrados na produção</p></article>
        <article className="kpi-card"><div className="kpi-top"><span>Resultado bruto</span><ChartNoAxesCombined size={18} /></div><strong>{formatCurrency(grossResult)}</strong><p>Faturamento menos matéria-prima</p></article>
      </section>

      <section className="panel reports-trend">
        <div className="section-heading"><div><span className="eyebrow">EVOLUÇÃO RECENTE</span><h2>Produção por dia</h2><p className="section-description">Toneladas registradas nos últimos sete dias com apontamento.</p></div><Gauge size={22}/></div>
        {dailyTotals.length > 0 ? <div className="reports-bars">{dailyTotals.map(([date, tons]) => <div className="reports-bar-column" key={date}><strong>{formatNumber(tons)}</strong><div className="reports-bar-track"><i style={{height: `${Math.max(4, tons / maxDailyTons * 100)}%`}}/></div><span>{new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', {day:'2-digit',month:'2-digit'})}</span></div>)}</div> : <div className="empty-state"><Package size={24}/><strong>Sem dados para montar o gráfico.</strong></div>}
      </section>
      <section className="panel reports-panel">
        <div className="section-heading"><div><span className="eyebrow">DESEMPENHO INDUSTRIAL</span><h2>Histórico detalhado</h2></div><ChartNoAxesCombined size={22} /></div>
        <div className="reports-filters">
          <label className="stock-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto..." /></label>
          <label className="field"><span>Produto</span><select value={productFilter} onChange={(event) => setProductFilter(event.target.value)}><option value="all">Todos os produtos</option>{productOptions.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
          <label className="field"><span>Período</span><select value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)}><option value="week">Semana atual</option><option value="month">Mês atual</option><option value="all">Todo o histórico</option></select></label>
        </div>
        {loading ? <div className="empty-state"><strong>Carregando histórico...</strong></div> : loadError ? <div className="stock-message stock-error">{loadError}</div> : (
          <div className="table-scroll"><table className="consumption-table"><thead><tr><th>Data</th><th>Produto</th><th>Sacos</th><th>Toneladas</th><th>Horas</th><th>Hz médio</th><th>Produtividade</th><th>Paradas</th></tr></thead><tbody>
            {filteredRecords.map((record) => {
              const tons = Number(record.total_kg || 0) / 1000
              const hours = Number(record.total_minutes || 0) / 60
              const minutes = (record.periods || []).reduce((sum, period) => sum + Number(period.duration_minutes || 0), 0)
              const frequency = minutes > 0 ? (record.periods || []).reduce((sum, period) => sum + Number(period.frequency_hz || 0) * Number(period.duration_minutes || 0), 0) / minutes : 0
              return <tr key={record.id}><td>{new Date(`${record.production_date}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{record.product_name || record.product_id}</td><td>{formatNumber(record.bags, 0)}</td><td>{formatNumber(tons)}</td><td>{formatNumber(hours)}</td><td>{formatNumber(frequency)} Hz</td><td>{formatNumber(hours > 0 ? tons / hours : 0)} ton/h</td><td>{formatNumber(Number(record.stoppage_minutes || 0) / 60)} h</td></tr>
            })}
          </tbody></table></div>
        )}
        {!loading && !loadError && filteredRecords.length === 0 && <div className="empty-state"><CalendarDays size={28} /><strong>Nenhum registro encontrado.</strong><span>Não há registros para os filtros selecionados.</span></div>}
        <div className="report-footer"><span>{filteredRecords.length} apontamentos encontrados</span><strong>{formatNumber(totalBags, 0)} sacos no período</strong></div>
      </section>
      <section className="panel stoppage-summary"><div><span className="eyebrow">EFICIÊNCIA OPERACIONAL</span><h2>Resumo de paradas</h2><p>Tempo total de paradas registrado nos apontamentos selecionados.</p></div><strong>{formatNumber(totalStoppages)} <small>horas</small></strong></section>
    </div>
  )
}

export default Reports
