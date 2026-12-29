import {useRef} from 'react'
import {DraftScope,readDraftValue,writeDraftValue} from './lib/usePersistentDraft'
import {Home,Team} from './Access'
import BrandLogo from './BrandLogo'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowUpRight,
  Banknote,
  Bell,
  Building2,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Factory,
  FileText,
  Gauge,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  UserRound,
  ShieldCheck,
  Timer,
  Users,
  Wheat,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
const MaterialsPage = lazy(() => import('./modules/MaterialsPage'))
const ProductsPage = lazy(() => import('./modules/ProductsPage'))
const ProductionPage = lazy(() => import('./modules/ProductionPage'))
const StockPanel = lazy(() => import('./modules/StockPanel'))
const ClientsPage = lazy(() => import('./modules/CommercialPages').then(module => ({ default: module.ClientsPage })))
const OrdersPage = lazy(() => import('./modules/CommercialPages').then(module => ({ default: module.OrdersPage })))
const SellersPage = lazy(() => import('./modules/CommercialPages').then(module => ({ default: module.SellersPage })))
const CashFlowPage = lazy(() => import('./modules/CashFlowPage').then(module => ({ default: module.CashFlowPage })))
const FinancialDashboardPage = lazy(() => import('./modules/FinancialDashboardPage'))
const FinancePage = lazy(() => import('./modules/FinancialPages').then(module => ({ default: module.FinancePage })))
const SuppliersPage = lazy(() => import('./modules/FinancialPages').then(module => ({ default: module.SuppliersPage })))
const ChartAccountsPage = lazy(() => import('./modules/FinancialPages').then(module => ({ default: module.ChartAccountsPage })))
const FinancialEntriesPage = lazy(() => import('./modules/FinancialPages').then(module => ({ default: module.FinancialEntriesPage })))
const BillingPage = lazy(() => import('./modules/SalesPages').then(module => ({ default: module.BillingPage })))
const SalesSummaryPage = lazy(() => import('./modules/SalesPages').then(module => ({ default: module.SalesSummaryPage })))
const SellerDashboardPage = lazy(() => import('./modules/SellerDashboardPage'))

type Profile = {
  id: string
  full_name: string
  owner:boolean
  job:string
  tabs:string[]
  shortcuts:string[]|null
}

type NavItem = {
  label: string
  icon: LucideIcon
  section: string
}

type DashboardPeriod = {
  period_number: number
  start_time: string
  end_time: string
  duration_minutes: number
  frequency_hz: number
  total_kg: number
}

type DashboardIngredient = {
  name: string
  quantity_kg: number
  unit_cost: number
}

type DashboardRecord = {
  id: string
  product_id: string
  production_date: string
  bags: number
  total_kg: number
  start_time: string | null
  end_time: string | null
  total_minutes: number
  stoppage_minutes: number
  stoppage_notes: string
  notes: string
  estimated_revenue: number
  productName: string
  brand: string
  periods: DashboardPeriod[]
  ingredients: DashboardIngredient[]
}

const navigation: NavItem[] = [
  {label:'Visão geral',icon:LayoutDashboard,section:'GESTÃO'},
  { label: 'Painel da Produção', icon: LayoutDashboard, section: 'GESTÃO' },
  { label: 'Painel Financeiro', icon: CircleDollarSign, section: 'GESTÃO' },
  { label: 'Produção', icon: Factory, section: 'OPERAÇÃO' },
  { label: 'Estoque', icon: Boxes, section: 'OPERAÇÃO' },
  { label: 'Matérias-primas', icon: Wheat, section: 'CADASTROS' },
  { label: 'Produtos e fórmulas', icon: Package, section: 'CADASTROS' },
  { label: 'Pedidos', icon: ShoppingCart, section: 'COMERCIAL' },
  { label: 'Clientes', icon: Building2, section: 'COMERCIAL' },
  { label: 'Vendedores', icon: UserRound, section: 'COMERCIAL' },
  { label: 'Recebimentos', icon: Banknote, section: 'COMERCIAL' },
  { label: 'Resumo vendas', icon: TrendingUp, section: 'COMERCIAL' },
  { label: 'Painel vendedores', icon: UserRound, section: 'COMERCIAL' },
  { label: 'Fornecedores', icon: Building2, section: 'FINANCEIRO' },
  { label: 'Plano de contas', icon: FileText, section: 'FINANCEIRO' },
  { label: 'Contas', icon: Banknote, section: 'FINANCEIRO' },
  { label: 'DRE', icon: CircleDollarSign, section: 'FINANCEIRO' },
  { label: 'DFC', icon: FileText, section: 'FINANCEIRO' },
  { label: 'Criar usuário', icon: Users, section: 'ADMINISTRAÇÃO' },
]

const APP_URL = 'https://dedoniohub.github.io/controle-industrial-mantiqueira/'

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value)
}

function localDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}


function minutesFromClock(value: string | null) {
  if (!value) return null
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
  return hours * 60 + minutes
}

function parseLocalDate(value: string) {
  const parts = value.split('-').map(Number)
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function weekStartFor(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}

function shiftDate(value: string, days: number) {
  const date = parseLocalDate(value)
  date.setDate(date.getDate() + days)
  return localDateString(date)
}

function calculateDayDowntimeHours(rows: DashboardRecord[]) {
  if (!rows.length) return null
  const intervals: Array<[number, number]> = []
  let manualStops = 0
  for (const row of rows) {
    const start = minutesFromClock(row.start_time)
    let end = minutesFromClock(row.end_time)
    if (start !== null && end !== null) {
      if (end < start) end += 1440
      const clippedStart = Math.max(start, 7 * 60)
      const clippedEnd = Math.min(end, 23 * 60)
      if (clippedEnd > clippedStart) intervals.push([clippedStart, clippedEnd])
    }
    manualStops += Math.max(0, Number(row.stoppage_minutes || 0))
  }
  intervals.sort((a, b) => a[0] - b[0])
  let covered = 0
  let currentStart: number | null = null
  let currentEnd = 0
  for (const interval of intervals) {
    const start = interval[0]
    const end = interval[1]
    if (currentStart === null) {
      currentStart = start
      currentEnd = end
    } else if (start <= currentEnd) {
      currentEnd = Math.max(currentEnd, end)
    } else {
      covered += currentEnd - currentStart
      currentStart = start
      currentEnd = end
    }
  }
  if (currentStart !== null) covered += currentEnd - currentStart
  return Math.min(16, Math.max(0, 16 * 60 - covered + manualStops) / 60)
}

function extruderAverage(rows: DashboardRecord[]) {
  let totalTons = 0
  let totalHours = 0
  for (const row of rows) {
    if (row.periods.length) {
      totalTons += row.periods.reduce((sum, period) => sum + Number(period.total_kg || 0), 0) / 1000
      totalHours += row.periods.reduce((sum, period) => sum + Number(period.duration_minutes || 0), 0) / 60
    } else {
      const minutes = Math.max(0, Number(row.total_minutes || 0) - Number(row.stoppage_minutes || 0))
      if (minutes > 0) {
        totalTons += Number(row.total_kg || 0) / 1000
        totalHours += minutes / 60
      }
    }
  }
  return totalHours > 0 ? totalTons / totalHours : null
}

function LoginScreen({ accessMessage }: { accessMessage?: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setBusy(true)
    try {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível concluir a solicitação.')
    } finally {
      setBusy(false)
    }
  }

  async function handleReset() {
    if (!email.trim()) {
      setMessage('Informe seu e-mail para receber a recuperação de senha.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: APP_URL,
      })
      if (error) throw error
      setResetSent(true)
      setMessage('Solicitação enviada. Confira sua caixa de entrada.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível enviar o e-mail.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-shell">
      <section className="login-story">
        <div className="brand-lockup"><BrandLogo /></div>
        <div className="login-message">
          <span className="overline">CONTROLE · EFICIÊNCIA · RESULTADO</span>
          <h1>A indústria em sintonia com a gestão.</h1>
          <p>Produção, estoque e desempenho reunidos em um só lugar.</p>
        </div>
        <div className="login-footer">MANTIQUEIRA PET <span>•</span> SISTEMA INTERNO</div>
      </section>

      <section className="login-form-wrap">
        <div className="login-card">
          <div className="login-icon"><LockKeyhole size={22} /></div>
          <span className="overline">ACESSO RESTRITO</span>
          <h2>Bem-vindo de volta</h2>
          <p className="muted">Entre com seu e-mail e senha.</p>
          <form onSubmit={handleSubmit}>
            <label className="form-label">
              E-mail
              <span className="input-wrap"><Mail size={17} /><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@empresa.com.br" required /></span>
            </label>
            <label className="form-label">
              Senha
              <span className="input-wrap"><LockKeyhole size={17} /><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="No mínimo 8 caracteres" minLength={8} required /></span>
            </label>
            <button className="primary-button login-button" type="submit" disabled={busy}>
              {busy ? <RefreshCw className="spin" size={17} /> : <LockKeyhole size={17} />}
              {busy ? 'Aguarde...' : 'Entrar no sistema'}
            </button>
          </form>
            <button className="text-button" type="button" onClick={handleReset} disabled={busy || resetSent}>
              {resetSent ? 'Solicitação de recuperação enviada' : 'Esqueci minha senha'}
            </button>
          {(message || accessMessage) && <div className="notice" role="status">{message || accessMessage}</div>}
          <div className="login-security"><ShieldCheck size={16} /> Acesso protegido e monitorado</div>
          <p className="login-closed">Solicite seu acesso à administração da Mantiqueira.</p>
        </div>
      </section>
    </main>
  )
}

type AppNotification = {id:string;title:string;detail:string;page:string;kind:'stock'|'order'}
function NotificationsBell({onNavigate}:{onNavigate:(page:string)=>void}) {
  const [items,setItems]=useState<AppNotification[]>([])
  const [open,setOpen]=useState(false)
  const [loading,setLoading]=useState(false)

  const refresh=useCallback(async()=>{
    setLoading(true)
    try {
      const today=localDateString(new Date())
      const [materialResult,orderResult,clientResult]=await Promise.all([
        (supabase as any).from('raw_materials').select('id,name,stock_kg,minimum_stock_kg').eq('active',true),
        (supabase as any).from('commercial_orders').select('id,order_number,client_id,expected_delivery_date,status')
          .not('expected_delivery_date','is',null).lt('expected_delivery_date',today).neq('status','entregue').order('expected_delivery_date'),
        (supabase as any).from('clients').select('id,name,trade_name'),
      ])
      const next:AppNotification[]=[]
      if(!materialResult.error)for(const material of materialResult.data||[]){
        const stock=Number(material.stock_kg),minimum=Number(material.minimum_stock_kg)
        if(minimum>0&&stock<=minimum)next.push({
          id:'stock-'+material.id,kind:'stock',page:'Estoque',
          title:'Reposição necessária: '+material.name,
          detail:'Saldo '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(stock)+' kg · mínimo '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(minimum)+' kg',
        })
      }
      const clientMap=new Map<string,{name:string;trade_name:string}>((clientResult.data||[]).map((item:any)=>[item.id,item]))
      if(!orderResult.error)for(const order of orderResult.data||[]){
        const client=clientMap.get(order.client_id)
        next.push({
          id:'order-'+order.id,kind:'order',page:'Pedidos',
          title:'Pedido atrasado #'+String(order.order_number).padStart(5,'0'),
          detail:(client?.trade_name||client?.name||'Cliente')+' · previsão '+new Date(order.expected_delivery_date+'T12:00:00').toLocaleDateString('pt-BR'),
        })
      }
      next.sort((a,b)=>Number(b.kind==='order')-Number(a.kind==='order')||a.title.localeCompare(b.title))
      setItems(next)
    } finally {setLoading(false)}
  },[])

  useEffect(()=>{
    void refresh()
    const interval=window.setInterval(()=>void refresh(),5*60*1000)
    return ()=>window.clearInterval(interval)
  },[refresh])

  return <div className="notification-wrap">
    <button className="icon-button notification-trigger" type="button" aria-label="Notificações" onClick={()=>{setOpen(value=>!value);if(!open)void refresh()}}>
      <Bell size={18}/>{items.length>0&&<span className="notification-count">{items.length>99?'99+':items.length}</span>}
    </button>
    {open&&<div className="notification-popover">
      <div className="notification-popover-head"><div><strong>Notificações</strong><small>{items.length} alerta(s) ativo(s)</small></div><button type="button" className="small-action" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={13} className={loading?'spin':''}/> Atualizar</button></div>
      {loading&&items.length===0?<div className="notification-empty">Verificando estoque e pedidos...</div>:items.length===0?<div className="notification-empty">Nenhum alerta no momento.</div>:<div className="notification-list">
        {items.map(item=><button type="button" className="notification-item" key={item.id} onClick={()=>{onNavigate(item.page);setOpen(false)}}>
          <span className={'notification-dot '+(item.kind==='order'?'overdue':'low-stock')}/>
          <span><strong>{item.title}</strong><small>{item.detail}</small></span>
        </button>)}
      </div>}
    </div>}
  </div>
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [checking, setChecking] = useState(true)
  const [accessMessage, setAccessMessage] = useState('')
  const [requested, requestPage] = useState('Visão geral')
  const verified=useRef<string|null>(null)
  const [storageWarning,warn]=useState(false)
  useEffect(()=>{
    const notify=()=>warn(true)
    window.addEventListener('mp-draft-unavailable',notify)
    return ()=>window.removeEventListener('mp-draft-unavailable',notify)
  },[])
  function setActivePage(page:string){
    requestPage(page)
    if(verified.current)writeDraftValue('mp-page:'+verified.current,page,true)
  }
  const accessible=navigation.filter(i=>i.label==='Visão geral'||profile?.owner||(i.label!=='Criar usuário'&&profile?.tabs.includes(i.label)))
  const can=(label:string)=>accessible.some(i=>i.label===label)
  const activePage=can(requested)?requested:'Visão geral'
  const generation=useRef(0)
  const [selectedWeekStart, selectWeek] = useState(() => localDateString(weekStartFor(new Date())))
  function setSelectedWeekStart(day:string){
    selectWeek(day)
    if(verified.current)writeDraftValue('mp-week:'+verified.current,day,true)
  }
  const [weeklyRows, setWeeklyRows] = useState<DashboardRecord[]>([])
  const [metricsLoading, setMetricsLoading] = useState(false)
  const [weeklyError, setWeeklyError] = useState('')

  const verifyProfile = useCallback(async (currentSession: Session | null) => {
    const token=++generation.current
    if (!currentSession) {
      if(verified.current)writeDraftValue('mp-page:'+verified.current,undefined,true)
      verified.current=null
      setSession(null)
      requestPage('Visão geral')
      setWeeklyRows([])
      setProfile(null)
      setChecking(false)
      return
    }

    const id=currentSession.user.id
    // Supabase can emit SIGNED_IN again on focus or token refresh.
    // Keep the editor mounted during verification of the same account.
    const sameUser=verified.current===id
    if(!sameUser){
      verified.current=null
      setChecking(true)
      setProfile(null)
      setWeeklyRows([])
    }
    setSession(currentSession)
    const {data,error}=await (supabase as any).rpc('mp_session')
    if(token!==generation.current)return
    if(error&&sameUser){
      setAccessMessage('Não foi possível atualizar a sessão. Confira a conexão antes de salvar.')
      return
    }
    if(error||!data||data.id!==id){
      verified.current=null
      setAccessMessage('Conta não liberada ou sessão inválida. Entre novamente ou fale com a administração.')
      await supabase.auth.signOut()
      setSession(null)
      setProfile(null)
      setChecking(false)
      return
    }

    if(!sameUser){
      verified.current=id
      const currentWeek=localDateString(weekStartFor(new Date()))
      try{selectWeek(JSON.parse(readDraftValue('mp-week:'+id,true)||'null')||currentWeek)}
      catch{selectWeek(currentWeek)}
      try{requestPage(JSON.parse(readDraftValue('mp-page:'+id,true)||'null')||'Visão geral')}
      catch{requestPage('Visão geral')}
    }
    setProfile(previous=>JSON.stringify(previous)===JSON.stringify(data)?previous:data)
    setAccessMessage('')
    setChecking(false)
  }, [])

  useEffect(() => {
    let mounted = true
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      window.setTimeout(()=>{if(mounted)void verifyProfile(nextSession)},0)
    })
    return () => {
      mounted = false
      authListener.subscription.unsubscribe()
    }
  }, [verifyProfile])

  useEffect(()=>{
    if(!profile||profile.owner)return
    const refresh=()=>{if(session&&verified.current===session.user.id)void verifyProfile(session)}
    const timer=setInterval(refresh,60000)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[profile,session,verifyProfile])
  const loadWeeklyData = useCallback(async () => {
    if (!profile||(!profile.owner&&!profile.tabs.includes('Painel da Produção'))) return
    setMetricsLoading(true)
    setWeeklyError('')
    try {
      const weekEnd = shiftDate(selectedWeekStart, 6)
      const [recordsResult, productsResult] = await Promise.all([
        supabase.from('production_records')
          .select('id,product_id,production_date,bags,total_kg,start_time,end_time,total_minutes,stoppage_minutes,stoppage_notes,notes,estimated_revenue')
          .gte('production_date', selectedWeekStart)
          .lte('production_date', weekEnd)
          .order('production_date', { ascending: true }),
        supabase.from('products').select('id,name,brand'),
      ])
      if (recordsResult.error) throw recordsResult.error
      if (productsResult.error) throw productsResult.error

      const rawRows = recordsResult.data || []
      const ids = rawRows.map(row => row.id)
      let periodRows: DashboardPeriod[] = []
      let movementRows: Array<{production_id:string|null;quantity_kg:number;unit_cost:number;raw_materials:{name:string}|null}> = []
      if (ids.length) {
        const [periodResult, movementResult] = await Promise.all([
          supabase.from('production_periods')
            .select('production_id,period_number,start_time,end_time,duration_minutes,frequency_hz,total_kg')
            .in('production_id', ids)
            .order('period_number', { ascending: true }),
          supabase.from('stock_movements')
            .select('production_id,quantity_kg,unit_cost,raw_materials(name)')
            .in('production_id', ids)
            .eq('movement_type', 'exit'),
        ])
        if (periodResult.error) throw periodResult.error
        if (movementResult.error) throw movementResult.error
        periodRows = (periodResult.data || []) as unknown as DashboardPeriod[]
        movementRows = (movementResult.data || []) as typeof movementRows
      }

      const productMap = new Map((productsResult.data || []).map(product => [product.id, product]))
      const periodsByProduction = new Map<string, DashboardPeriod[]>()
      for (const period of periodRows as Array<DashboardPeriod & {production_id:string}>) {
        const list = periodsByProduction.get(period.production_id) || []
        list.push(period)
        periodsByProduction.set(period.production_id, list)
      }
      const ingredientsByProduction = new Map<string, DashboardIngredient[]>()
      for (const movement of movementRows) {
        if (!movement.production_id) continue
        const list = ingredientsByProduction.get(movement.production_id) || []
        list.push({
          name: movement.raw_materials?.name || 'Matéria-prima',
          quantity_kg: Number(movement.quantity_kg),
          unit_cost: Number(movement.unit_cost),
        })
        ingredientsByProduction.set(movement.production_id, list)
      }

      const enriched: DashboardRecord[] = rawRows.map(row => {
        const product = productMap.get(row.product_id)
        return {
          ...row,
          productName: product?.name || 'Produto',
          brand: product?.brand || '',
          periods: periodsByProduction.get(row.id) || [],
          ingredients: ingredientsByProduction.get(row.id) || [],
        }
      })
      setWeeklyRows(enriched)
    } catch (error) {
      setWeeklyError(error instanceof Error ? error.message : 'Não foi possível carregar a semana.')
    } finally {
      setMetricsLoading(false)
    }
  }, [profile, selectedWeekStart])

  useEffect(() => {
    if (profile) void loadWeeklyData()
  }, [profile, loadWeeklyData])

  const weekEnd = shiftDate(selectedWeekStart, 6)
  const weekLabel = parseLocalDate(selectedWeekStart).toLocaleDateString('pt-BR') + ' a ' + parseLocalDate(weekEnd).toLocaleDateString('pt-BR')
  const weeklyDays = Array.from({ length: 7 }, (_, index) => {
    const iso = shiftDate(selectedWeekStart, index)
    const records = weeklyRows.filter(row => row.production_date === iso)
    const bags = records.reduce((sum, row) => sum + Number(row.bags), 0)
    const totalKg = records.reduce((sum, row) => sum + Number(row.total_kg), 0)
    const products = Array.from(new Set(records.map(row => row.productName))).join(', ')
    return {
      iso,
      label: parseLocalDate(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
      records,
      bags,
      totalKg,
      products: products || 'Sem apontamento',
      extruderTph: extruderAverage(records),
      downtimeHours: calculateDayDowntimeHours(records),
    }
  })
  const metrics = {
    productions: weeklyRows.length,
    unitsProduced: weeklyRows.reduce((sum, row) => sum + Number(row.bags), 0),
    tons: weeklyRows.reduce((sum, row) => sum + Number(row.total_kg), 0) / 1000,
    estimatedRevenue: weeklyRows.reduce((sum, row) => sum + Number(row.estimated_revenue || 0), 0),
    downtimeHours: weeklyDays.reduce((sum, day) => sum + (day.downtimeHours || 0), 0),
    extruderTph: extruderAverage(weeklyRows),
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
    setActivePage('Visão geral')
  }

  if (checking) {
    return <div className="loading-screen"><BrandLogo compact /><RefreshCw className="spin" size={20} /><span>Conectando ao Mantiqueira Industrial...</span></div>
  }

  if (!session || !profile) return <LoginScreen accessMessage={accessMessage} />

  const initials = (profile.full_name || session.user.email || 'M').slice(0, 1).toUpperCase()
  const pageDescriptions: Record<string, string> = {
    'Painel da Produção': 'Acompanhe os principais indicadores da fábrica.',
    'Produção': 'Registre turnos, acompanhe apontamentos e controle o consumo de matéria-prima.',
    'Estoque': 'Consulte saldos e registre entradas e saídas de matérias-primas.',
    'Matérias-primas': 'Cadastre ingredientes, custos e níveis mínimos de estoque.',
    'Produtos e fórmulas': 'Cadastre produtos, embalagens, preços e composição das fórmulas.',
    'Painel Financeiro': 'Acompanhe caixa, compromissos, recebimentos e movimentações da semana.',
    'DRE': 'Consulte o resultado mensal por competência e a geração de caixa.',
    'DFC': 'Acompanhe diariamente as entradas, saídas e o saldo final de caixa.',
    'Pedidos': 'Acompanhe propostas e pedidos em um quadro por etapa, vendedor e data.',
    'Clientes': 'Cadastre e consulte os dados completos dos clientes.',
    'Vendedores': 'Gerencie os vendedores e seus dados comerciais.',
    'Recebimentos': 'Acompanhe as parcelas de pedidos entregues e marque os recebimentos.',
    'Resumo vendas': 'Analise vendas entregues, recompras, clientes, comissões liberadas e pendentes por vendedor.',
    'Painel vendedores': 'Acompanhe comissão por recebimento, carteira de clientes, recompra, metas e reclamações de cada vendedor.',
    'Fornecedores': 'Cadastre e consulte fornecedores vinculados às despesas e contas da empresa.',
    'Plano de contas': 'Organize as classificações que alimentam os grupos da DRE.',
    'Contas': 'Cadastre despesas e receitas, acompanhe vencimentos e registre baixas.',
    'Criar usuário':'Gerencie as contas e permissões de cada colaborador.',
    'Visão geral':'Escolha as áreas que deseja acessar rapidamente.',
  }
  const pageDescription = pageDescriptions[activePage] || 'Módulo do sistema.'

  const pageIcon = navigation.find((item) => item.label === activePage)?.icon || LayoutDashboard
  const PageIcon = pageIcon

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand"><BrandLogo compact /></div>
        <div className="workspace-label">PAINEL DA EMPRESA</div>
        <nav className="navigation">
          {Array.from(new Set(accessible.map(i=>i.section))).map((section) => (
            <div className="nav-section" key={section}>
              <span className="nav-heading">{section}</span>
              {accessible.filter((item) => item.section === section).map((item) => {
                const Icon = item.icon
                return (
                  <button key={item.label} type="button" className={`nav-link ${activePage === item.label ? 'active' : ''}`} onClick={() => setActivePage(item.label)}>
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="secure-note"><ShieldCheck size={16} /><span>Ambiente protegido</span></div>
          <div className="sidebar-version">MANTIQUEIRA INDUSTRIAL <span>v0.1</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Início</span><span className="breadcrumb-divider">/</span><strong>{activePage}</strong></div>
          <div className="topbar-actions">
            <div className="connection-state"><span className="status-dot" /> Banco conectado</div>
            {profile.owner&&<NotificationsBell onNavigate={setActivePage} />}
            <div className="user-menu">
              <div className="avatar">{initials}</div>
              <div className="user-details"><strong>{profile.full_name}</strong><span>{profile.job}</span></div>
              <ChevronDown size={15} />
            </div>
            <button className="icon-button logout-button" type="button" onClick={handleLogout} aria-label="Sair"><LogOut size={18} /></button>
          </div>
        </header>

        <div className="page-content">
          <div className="welcome-row">
            <div>
              <span className="overline">MANTIQUEIRA PET · GESTÃO INDUSTRIAL</span>
              <h1>{activePage === 'Painel da Produção' ? 'Painel da Produção' : activePage}</h1>
              <p>{pageDescription}</p>
            </div>
            {activePage === 'Painel da Produção' && (
              <button className="secondary-button" type="button" onClick={() => { void loadWeeklyData() }} disabled={metricsLoading}>
                <RefreshCw className={metricsLoading ? 'spin' : ''} size={16} /> Atualizar dados
              </button>
            )}
          </div>

          {storageWarning&&<div className="notice" role="alert">Armazenamento do navegador indisponível. Salve os dados antes de recarregar ou fechar a página.</div>}
          {accessMessage&&<div className="notice" role="alert">{accessMessage}</div>}
          <Suspense fallback={<div className="module-empty">Carregando módulo...</div>}>
          <DraftScope.Provider value={profile.owner?'':profile.id+':'} key={profile.id}>
          {activePage==='Visão geral'?(
            <Home items={accessible.slice(1)} saved={profile.shortcuts} navigate={setActivePage} onSave={shortcuts=>setProfile({...profile,shortcuts})}/>
          ):activePage==='Criar usuário'&&profile.owner?(
            <Team items={navigation.filter(i=>i.section!=='ADMINISTRAÇÃO'&&i.label!=='Visão geral')}/>
          ):activePage === 'Painel da Produção' ? (
            <>
              <section className="metric-grid dashboard-metrics">
                <article className="metric-card">
                  <div className="metric-heading"><span>Produção no período</span><div className="metric-icon gold"><Factory size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.tons, 2)} <small>ton</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Semana selecionada</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Unidades produzidas</span><div className="metric-icon blue"><ClipboardList size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.unitsProduced)} <small>sacos</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Total na semana selecionada</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Horas paradas</span><div className="metric-icon amber"><Timer size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.downtimeHours, 1)} <small>h</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Expediente considerado: 07:00 às 23:00</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Média da extrusora</span><div className="metric-icon gold"><Gauge size={19} /></div></div>
                  <div className="metric-value">{metrics.extruderTph === null ? '—' : formatNumber(metrics.extruderTph, 2)} <small>ton/h</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Média ponderada dos períodos</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Faturamento potencial</span><div className="metric-icon gold"><CircleDollarSign size={19} /></div></div>
                  <div className="metric-value">{formatCurrency(metrics.estimatedRevenue)}</div>
                  <div className="metric-foot"><span className="foot-neutral">Semana selecionada</span></div>
                </article>

              </section>

              <section className="dashboard-grid">
                <article className="content-card production-card weekly-production-card">
                  <div className="card-heading weekly-card-heading">
                    <div><span className="overline">ACOMPANHAMENTO</span><h2>Resumo diário da produção</h2><p className="week-range-label">Semana de {weekLabel}</p></div>
                    <div className="week-controls">
                      <button type="button" className="week-nav-button" onClick={() => setSelectedWeekStart(shiftDate(selectedWeekStart, -7))} aria-label="Semana anterior"><ChevronLeft size={17}/></button>
                      <input aria-label="Escolher uma data da semana" type="date" value={selectedWeekStart} onChange={event => { if(event.target.value) setSelectedWeekStart(localDateString(weekStartFor(parseLocalDate(event.target.value)))) }} />
                      <button type="button" className="week-nav-button" onClick={() => setSelectedWeekStart(shiftDate(selectedWeekStart, 7))} aria-label="Próxima semana"><ChevronRight size={17}/></button>
                      <button type="button" className="week-current-button" onClick={() => setSelectedWeekStart(localDateString(weekStartFor(new Date())))}>Esta semana</button>
                    </div>
                  </div>
                  {metricsLoading ? <div className="module-empty">Carregando dados da semana...</div> : (
                    <div className="weekly-table-wrap">
                      <table className="weekly-summary-table">
                        <thead><tr><th>Data</th><th>Produto</th><th>Quantidade produzida</th><th>Média extrusora</th><th>Horas paradas</th></tr></thead>
                        <tbody>
                          {weeklyDays.map(day => (
                            <tr className="weekly-day-row" key={day.iso}>
                              <td>
                                <div className="day-hover-target" tabIndex={0}>
                                  <strong>{day.label}</strong>
                                  <small>{parseLocalDate(day.iso).toLocaleDateString('pt-BR')}</small>
                                  <div className="day-popover">
                                    <div className="day-popover-heading"><strong>{parseLocalDate(day.iso).toLocaleDateString('pt-BR', { weekday:'long', day:'2-digit', month:'long' })}</strong><span>{day.records.length} apontamento(s)</span></div>
                                    {day.records.length === 0 ? <p className="popover-empty">Nenhuma produção registrada neste dia.</p> : day.records.map(record => (
                                      <section className="popover-production" key={record.id}>
                                        <div className="popover-product-heading"><strong>{record.brand} · {record.productName}</strong><span>{formatNumber(record.bags)} sacos · {formatNumber(Number(record.total_kg)/1000, 2)} ton</span></div>
                                        <p className="popover-line">Horário: {record.start_time?.slice(0,5) || '—'} às {record.end_time?.slice(0,5) || '—'}</p>
                                        <p className="popover-line">Média da extrusora: {record.periods.length ? formatNumber(extruderAverage([record]) || 0, 2) + ' ton/h' : 'sem períodos detalhados'}</p>
                                        {record.periods.length > 0 && <div className="popover-period-list"><strong>Períodos da extrusora</strong>{record.periods.map((period, index) => <span key={index}>{period.start_time.slice(0,5)}–{period.end_time.slice(0,5)} · {formatNumber(period.frequency_hz,1)} Hz · {formatNumber(period.total_kg/1000,2)} ton</span>)}</div>}
                                        <div className="popover-ingredients"><strong>Consumo por ingrediente</strong>
                                          {record.ingredients.length ? record.ingredients.map((ingredient,index) => <span key={index}>{ingredient.name}: {formatNumber(ingredient.quantity_kg,2)} kg · {formatCurrency(ingredient.quantity_kg * ingredient.unit_cost)}</span>) : <span>Não há movimentações detalhadas vinculadas a este apontamento.</span>}
                                        </div>
                                        <div className="popover-notes"><strong>Observação da produção</strong><p>{record.notes || record.stoppage_notes || 'Nenhuma observação registrada.'}</p></div>
                                      </section>
                                    ))}
                                  </div>
                                </div>
                              </td>
                              <td>{day.products}</td>
                              <td>{day.records.length ? formatNumber(day.bags) + ' sacos · ' + formatNumber(day.totalKg/1000,2) + ' ton' : '—'}</td>
                              <td>{day.extruderTph === null ? '—' : formatNumber(day.extruderTph,2) + ' ton/h'}</td>
                              <td>{day.downtimeHours === null ? '—' : formatNumber(day.downtimeHours,1) + ' h'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {weeklyError && <div className="notice">{weeklyError}</div>}
                  <div className="card-footer"><span>Produção na semana selecionada</span><strong>{formatNumber(metrics.tons, 2)} ton · {formatNumber(metrics.productions)} apontamento(s)</strong></div>
                </article>

                <article className="content-card quick-card">
                  <div className="card-heading"><div><span className="overline">ACESSO RÁPIDO</span><h2>Áreas do sistema</h2></div><ArrowUpRight size={19} /></div>
                  <div className="quick-list">
                    {can('Produção')&&<button type="button" onClick={() => setActivePage('Produção')}><span className="quick-icon green"><Factory size={17} /></span><span><strong>Produção</strong><small>Lançamentos e histórico</small></span><ArrowUpRight size={16} /></button>}
                    {can('Estoque')&&<button type="button" onClick={() => setActivePage('Estoque')}><span className="quick-icon blue"><Boxes size={17} /></span><span><strong>Estoque</strong><small>Saldos e movimentações</small></span><ArrowUpRight size={16} /></button>}
                    {can('Produtos e fórmulas')&&<button type="button" onClick={() => setActivePage('Produtos e fórmulas')}><span className="quick-icon amber"><Package size={17} /></span><span><strong>Produtos e fórmulas</strong><small>Cadastro e composição</small></span><ArrowUpRight size={16} /></button>}
                  </div>
                </article>
              </section>

              {can('Estoque')&&<StockPanel showActions={false} />}

              {metricsLoading && <div className="refresh-note"><RefreshCw className="spin" size={14} /> Atualizando indicadores...</div>}
            </>
          ) : activePage === 'Produção' ? (
            <ProductionPage userId={profile.id} />
          ) : activePage === 'Estoque' ? (
            <StockPanel />
          ) : activePage === 'Matérias-primas' ? (
            <MaterialsPage userId={profile.id} />
          ) : activePage === 'Produtos e fórmulas' ? (
            <ProductsPage userId={profile.id} />
          ) : activePage === 'Painel Financeiro' ? (
            <FinancialDashboardPage />
          ) : activePage === 'DFC' ? (
            <CashFlowPage />
          ) : activePage === 'DRE' ? (
            <FinancePage />
          ) : activePage === 'Pedidos' ? (
            <OrdersPage />
          ) : activePage === 'Clientes' ? (
            <ClientsPage />
          ) : activePage === 'Vendedores' ? (
            <SellersPage />
          ) : activePage === 'Recebimentos' ? (
            <BillingPage />
          ) : activePage === 'Resumo vendas' ? (
            <SalesSummaryPage />
          ) : activePage === 'Painel vendedores' ? (
            <SellerDashboardPage />
          ) : activePage === 'Fornecedores' ? (
            <SuppliersPage />
          ) : activePage === 'Plano de contas' ? (
            <ChartAccountsPage />
          ) : activePage === 'Contas' ? (
            <FinancialEntriesPage />
          ) : (
            <section className="content-card coming-soon">
              <div className="coming-icon"><PageIcon size={27} /></div>
              <span className="overline">PRÓXIMA ETAPA DO PROJETO</span>
              <h2>Módulo em preparação</h2>
              <p>O espaço de <strong>{activePage}</strong> já está reservado. Vamos implementar as funções em etapas e liberar o acesso quando estiverem prontas.</p>
              <button type="button" className="secondary-button" onClick={() => setActivePage('Painel da Produção')}>Voltar ao Painel da Produção</button>
            </section>
          )}
          </DraftScope.Provider>
          </Suspense>

          <footer className="page-footer"><span>© {new Date().getFullYear()} Mantiqueira Pet</span><span>Gestão industrial integrada</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App
