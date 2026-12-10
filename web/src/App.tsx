import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowUpRight,
  BarChart3,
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
const ReportsPage = lazy(() => import('./modules/FinanceReportsPage').then(module => ({ default: module.ReportsPage })))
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
  role: string
  active: boolean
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
  { label: 'Painel da Produção', icon: LayoutDashboard, section: 'GESTÃO' },
  { label: 'Painel Financeiro', icon: CircleDollarSign, section: 'GESTÃO' },
  { label: 'Produção', icon: Factory, section: 'OPERAÇÃO' },
  { label: 'Estoque', icon: Boxes, section: 'OPERAÇÃO' },
  { label: 'Matérias-primas', icon: Wheat, section: 'CADASTROS' },
  { label: 'Produtos e fórmulas', icon: Package, section: 'CADASTROS' },
  { label: 'Relatórios', icon: BarChart3, section: 'GESTÃO' },
  { label: 'Pedidos', icon: ShoppingCart, section: 'COMERCIAL' },
  { label: 'Clientes', icon: Building2, section: 'COMERCIAL' },
  { label: 'Vendedores', icon: UserRound, section: 'COMERCIAL' },
  { label: 'Faturamento', icon: Banknote, section: 'COMERCIAL' },
  { label: 'Resumo vendas', icon: TrendingUp, section: 'COMERCIAL' },
  { label: 'Painel vendedores', icon: UserRound, section: 'COMERCIAL' },
  { label: 'Fornecedores', icon: Building2, section: 'FINANCEIRO' },
  { label: 'Plano de contas', icon: FileText, section: 'FINANCEIRO' },
  { label: 'Contas', icon: Banknote, section: 'FINANCEIRO' },
  { label: 'DRE', icon: CircleDollarSign, section: 'FINANCEIRO' },
  { label: 'DFC', icon: FileText, section: 'FINANCEIRO' },
  { label: 'Equipe', icon: Users, section: 'ADMINISTRAÇÃO' },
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


function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <svg className={compact ? 'brand-logo compact' : 'brand-logo'} viewBox="0 0 520 270" role="img" aria-label="Mantiqueira Pet">
      <defs>
        <linearGradient id="mantiqueira-gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#f6d36c" />
          <stop offset="52%" stopColor="#d7aa37" />
          <stop offset="100%" stopColor="#a8791b" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#mantiqueira-gold)" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="4.5" d="M18 142 L58 118 L84 119 L114 94 L142 100 L170 75 L194 82 L222 44 L245 38 L270 4 L291 23 L311 21 L337 49 L357 47 L382 72 L407 76 L438 105 L494 143" />
        <path strokeWidth="3.5" d="M52 140 L132 112 L184 86 L222 67 L270 4 L289 61 L316 80 L349 91 L390 119 L462 145" />
        <path strokeWidth="3" d="M96 141 L169 116 L213 91 L260 51 L284 79 L306 105 L350 124 L386 144" />
        <path strokeWidth="2.3" d="M145 144 L210 119 L250 89 L271 60 L287 102 L326 141" />
        <path strokeWidth="2" d="M190 140 L236 117 L269 91 L287 124 L311 147" />
        <path strokeWidth="1.8" d="M285 27 L307 54 L323 68 L341 80 L361 91 L383 104 L407 114" />
        <path strokeWidth="1.6" d="M272 28 L250 60 L228 83 L205 99 L184 112" />
      </g>
      <text x="260" y="210" textAnchor="middle" textLength="475" lengthAdjust="spacingAndGlyphs" fill="url(#mantiqueira-gold)" fontFamily="Georgia, 'Times New Roman', serif" fontSize="67" letterSpacing="1">MANTIQUEIRA</text>
      <path d="M24 231 H356 M426 231 H500" fill="none" stroke="url(#mantiqueira-gold)" strokeWidth="1.7" />
      <text x="396" y="262" textAnchor="middle" fill="url(#mantiqueira-gold)" fontFamily="'Brush Script MT', 'Segoe Script', cursive" fontStyle="italic" fontSize="53">Pet</text>
    </svg>
  )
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
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [mode, setMode] = useState<'login' | 'signup'>('login')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setBusy(true)
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: APP_URL,
          },
        })
        if (error) throw error
        setMessage('Cadastro criado. Confirme o e-mail enviado. Depois informe aqui o endereço usado para que eu libere seu acesso de administrador.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
      }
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
          <span className="overline">{mode === 'login' ? 'ACESSO RESTRITO' : 'PRIMEIRO ACESSO'}</span>
          <h2>{mode === 'login' ? 'Bem-vindo de volta' : 'Criar acesso da gestão'}</h2>
          <p className="muted">{mode === 'login' ? 'Entre com sua conta de administrador.' : 'Cadastre seu e-mail e crie sua senha. A conta será liberada como administradora após a confirmação.'}</p>
          <form onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <label className="form-label">
                Nome completo
                <span className="input-wrap"><Users size={17} /><input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Seu nome" autoComplete="name" required /></span>
              </label>
            )}
            <label className="form-label">
              E-mail
              <span className="input-wrap"><Mail size={17} /><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@empresa.com.br" required /></span>
            </label>
            <label className="form-label">
              Senha
              <span className="input-wrap"><LockKeyhole size={17} /><input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="No mínimo 8 caracteres" minLength={8} required /></span>
            </label>
            <button className="primary-button login-button" type="submit" disabled={busy}>
              {busy ? <RefreshCw className="spin" size={17} /> : <LockKeyhole size={17} />}
              {busy ? 'Aguarde...' : mode === 'login' ? 'Entrar no sistema' : 'Criar minha conta'}
            </button>
          </form>
          {mode === 'login' && (
            <button className="text-button" type="button" onClick={handleReset} disabled={busy || resetSent}>
              {resetSent ? 'Solicitação de recuperação enviada' : 'Esqueci minha senha'}
            </button>
          )}
          <button className="text-button mode-toggle" type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); setResetSent(false) }} disabled={busy}>
            {mode === 'login' ? 'Primeiro acesso? Criar conta da gestão' : 'Já tenho conta. Voltar para entrar'}
          </button>
          {(message || accessMessage) && <div className="notice" role="status">{message || accessMessage}</div>}
          <div className="login-security"><ShieldCheck size={16} /> Acesso protegido e monitorado</div>
          <p className="login-closed">Novas contas começam sem permissões administrativas. A liberação é feita pela gestão.</p>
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
  const [activePage, setActivePage] = useState('Painel da Produção')
  const [selectedWeekStart, setSelectedWeekStart] = useState(() => localDateString(weekStartFor(new Date())))
  const [weeklyRows, setWeeklyRows] = useState<DashboardRecord[]>([])
  const [metricsLoading, setMetricsLoading] = useState(false)
  const [weeklyError, setWeeklyError] = useState('')

  const verifyProfile = useCallback(async (currentSession: Session | null) => {
    if (!currentSession) {
      setSession(null)
      setProfile(null)
      setChecking(false)
      return
    }

    setSession(currentSession)
    setChecking(true)
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, active')
      .eq('id', currentSession.user.id)
      .single()

    if (error || !data || !data.active || data.role !== 'admin') {
      setAccessMessage(
        'Esta conta ainda não foi liberada como administradora. Solicite a habilitação à administração da Mantiqueira.',
      )
      await supabase.auth.signOut()
      setSession(null)
      setProfile(null)
      setChecking(false)
      return
    }

    setProfile(data)
    setAccessMessage('')
    setChecking(false)
  }, [])

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) void verifyProfile(data.session)
    })
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) void verifyProfile(nextSession)
    })
    return () => {
      mounted = false
      authListener.subscription.unsubscribe()
    }
  }, [verifyProfile])

  const loadWeeklyData = useCallback(async () => {
    if (!profile) return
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
    setActivePage('Painel da Produção')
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
    'Relatórios': 'Consulte os indicadores e a evolução da fábrica.',
    'Pedidos': 'Acompanhe propostas e pedidos em um quadro por etapa, vendedor e data.',
    'Clientes': 'Cadastre e consulte os dados completos dos clientes.',
    'Vendedores': 'Gerencie os vendedores e seus dados comerciais.',
    'Faturamento': 'Acompanhe as parcelas de pedidos entregues e marque os recebimentos.',
    'Resumo vendas': 'Analise vendas entregues, recompras, clientes, comissões liberadas e pendentes por vendedor.',
    'Painel vendedores': 'Acompanhe comissão por recebimento, carteira de clientes, recompra, metas e reclamações de cada vendedor.',
    'Fornecedores': 'Cadastre e consulte fornecedores vinculados às despesas e contas da empresa.',
    'Plano de contas': 'Organize as classificações que alimentam os grupos da DRE.',
    'Contas': 'Cadastre despesas e receitas, acompanhe vencimentos e registre baixas.',
    'Equipe': 'A administração e as permissões dos funcionários serão configuradas aqui.',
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
          {['GESTÃO', 'OPERAÇÃO', 'CADASTROS', 'COMERCIAL', 'FINANCEIRO', 'ADMINISTRAÇÃO'].map((section) => (
            <div className="nav-section" key={section}>
              <span className="nav-heading">{section}</span>
              {navigation.filter((item) => item.section === section).map((item) => {
                const Icon = item.icon
                return (
                  <button key={item.label} type="button" className={`nav-link ${activePage === item.label ? 'active' : ''}`} onClick={() => setActivePage(item.label)}>
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{item.label}</span>
                    {['Relatórios','Equipe'].includes(item.label) && <span className="nav-soon">EM BREVE</span>}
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
            <NotificationsBell onNavigate={setActivePage} />
            <div className="user-menu">
              <div className="avatar">{initials}</div>
              <div className="user-details"><strong>{profile.full_name || 'Administrador'}</strong><span>Administrador</span></div>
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

          <Suspense fallback={<div className="module-empty">Carregando módulo...</div>}>
          {activePage === 'Painel da Produção' ? (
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
                    <button type="button" onClick={() => setActivePage('Produção')}><span className="quick-icon green"><Factory size={17} /></span><span><strong>Produção</strong><small>Lançamentos e histórico</small></span><ArrowUpRight size={16} /></button>
                    <button type="button" onClick={() => setActivePage('Estoque')}><span className="quick-icon blue"><Boxes size={17} /></span><span><strong>Estoque</strong><small>Saldos e movimentações</small></span><ArrowUpRight size={16} /></button>
                    <button type="button" onClick={() => setActivePage('Produtos e fórmulas')}><span className="quick-icon amber"><Package size={17} /></span><span><strong>Produtos e fórmulas</strong><small>Cadastro e composição</small></span><ArrowUpRight size={16} /></button>
                  </div>
                </article>
              </section>

              <StockPanel showActions={false} />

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
          ) : activePage === 'Relatórios' ? (
            <ReportsPage />
          ) : activePage === 'Pedidos' ? (
            <OrdersPage />
          ) : activePage === 'Clientes' ? (
            <ClientsPage />
          ) : activePage === 'Vendedores' ? (
            <SellersPage />
          ) : activePage === 'Faturamento' ? (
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
          </Suspense>

          <footer className="page-footer"><span>© {new Date().getFullYear()} Mantiqueira Pet</span><span>Gestão industrial integrada</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App
