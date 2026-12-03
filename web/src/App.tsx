import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  Factory,
  Gauge,
  LayoutDashboard,
  Leaf,
  LockKeyhole,
  LogOut,
  Mail,
  Package,
  PackageOpen,
  RefreshCw,
  ShieldCheck,
  Users,
  Wheat,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import MaterialsPage from './modules/MaterialsPage'
import ProductsPage from './modules/ProductsPage'
import ProductionPage from './modules/ProductionPage'
import { FinancePage, ReportsPage } from './modules/FinanceReportsPage'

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

type Metrics = {
  products: number
  materials: number
  productions: number
  tons: number
  estimatedRevenue: number
}

const navigation: NavItem[] = [
  { label: 'Visão geral', icon: LayoutDashboard, section: 'GESTÃO' },
  { label: 'Produção', icon: Factory, section: 'OPERAÇÃO' },
  { label: 'Estoque', icon: Boxes, section: 'OPERAÇÃO' },
  { label: 'Matérias-primas', icon: Wheat, section: 'CADASTROS' },
  { label: 'Produtos e fórmulas', icon: Package, section: 'CADASTROS' },
  { label: 'Financeiro', icon: CircleDollarSign, section: 'GESTÃO' },
  { label: 'Relatórios', icon: BarChart3, section: 'GESTÃO' },
  { label: 'Equipe', icon: Users, section: 'ADMINISTRAÇÃO' },
]

const emptyMetrics: Metrics = {
  products: 0,
  materials: 0,
  productions: 0,
  tons: 0,
  estimatedRevenue: 0,
}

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
            emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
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
        redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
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
        <div className="brand-lockup">
          <div className="brand-symbol"><Leaf size={27} strokeWidth={2.2} /></div>
          <div>
            <strong>MANTIQUEIRA</strong>
            <span>PET · GESTÃO INDUSTRIAL</span>
          </div>
        </div>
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

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [checking, setChecking] = useState(true)
  const [accessMessage, setAccessMessage] = useState('')
  const [activePage, setActivePage] = useState('Visão geral')
  const [metrics, setMetrics] = useState<Metrics>(emptyMetrics)
  const [metricsLoading, setMetricsLoading] = useState(false)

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

  const loadMetrics = useCallback(async () => {
    if (!profile) return
    setMetricsLoading(true)
    try {
      const monday = new Date()
      monday.setHours(0, 0, 0, 0)
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
      const weekStart = localDateString(monday)

      const [productsResult, materialsResult, productionResult] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }).eq('active', true),
        supabase.from('raw_materials').select('id', { count: 'exact', head: true }).eq('active', true),
        supabase.from('production_records')
          .select('total_kg, estimated_revenue')
          .gte('production_date', weekStart),
      ])

      if (productsResult.error) throw productsResult.error
      if (materialsResult.error) throw materialsResult.error
      if (productionResult.error) throw productionResult.error

      const rows = productionResult.data || []
      setMetrics({
        products: productsResult.count || 0,
        materials: materialsResult.count || 0,
        productions: rows.length,
        tons: rows.reduce((sum, item) => sum + Number(item.total_kg || 0), 0) / 1000,
        estimatedRevenue: rows.reduce((sum, item) => sum + Number(item.estimated_revenue || 0), 0),
      })
    } catch (error) {
      console.error('Erro ao carregar indicadores:', error)
    } finally {
      setMetricsLoading(false)
    }
  }, [profile])

  useEffect(() => {
    if (profile) void loadMetrics()
  }, [profile, loadMetrics])

  async function handleLogout() {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
    setActivePage('Visão geral')
  }

  if (checking) {
    return <div className="loading-screen"><div className="brand-symbol"><Leaf size={25} /></div><RefreshCw className="spin" size={20} /><span>Conectando ao Mantiqueira Industrial...</span></div>
  }

  if (!session || !profile) return <LoginScreen accessMessage={accessMessage} />

  const initials = (profile.full_name || session.user.email || 'M').slice(0, 1).toUpperCase()
  const pageDescriptions: Record<string, string> = {
    'Visão geral': 'Acompanhe os principais indicadores da fábrica.',
    'Produção': 'Registre turnos, acompanhe apontamentos e controle o consumo de matéria-prima.',
    'Estoque': 'Consulte saldos e registre entradas e saídas de matérias-primas.',
    'Matérias-primas': 'Cadastre ingredientes, custos e níveis mínimos de estoque.',
    'Produtos e fórmulas': 'Cadastre produtos, embalagens, preços e composição das fórmulas.',
    'Financeiro': 'Acompanhe custos, receitas e resultados da operação.',
    'Relatórios': 'Consulte os indicadores e a evolução da fábrica.',
    'Equipe': 'A administração e as permissões dos funcionários serão configuradas aqui.',
  }
  const pageDescription = pageDescriptions[activePage] || 'Módulo do sistema.'

  const pageIcon = navigation.find((item) => item.label === activePage)?.icon || LayoutDashboard
  const PageIcon = pageIcon

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-symbol small"><Leaf size={21} /></div>
          <div className="brand-name"><strong>MANTIQUEIRA</strong><span>INDUSTRIAL</span></div>
        </div>
        <div className="workspace-label">PAINEL DA EMPRESA</div>
        <nav className="navigation">
          {['GESTÃO', 'OPERAÇÃO', 'CADASTROS', 'ADMINISTRAÇÃO'].map((section) => (
            <div className="nav-section" key={section}>
              <span className="nav-heading">{section}</span>
              {navigation.filter((item) => item.section === section).map((item) => {
                const Icon = item.icon
                return (
                  <button key={item.label} type="button" className={`nav-link ${activePage === item.label ? 'active' : ''}`} onClick={() => setActivePage(item.label)}>
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{item.label}</span>
                    {['Financeiro','Relatórios','Equipe'].includes(item.label) && <span className="nav-soon">EM BREVE</span>}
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
            <button className="icon-button" type="button" aria-label="Notificações"><Bell size={18} /></button>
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
              <h1>{activePage === 'Visão geral' ? 'Visão geral' : activePage}</h1>
              <p>{pageDescription}</p>
            </div>
            {activePage === 'Visão geral' && (
              <button className="secondary-button" type="button" onClick={() => { void loadMetrics() }} disabled={metricsLoading}>
                <RefreshCw className={metricsLoading ? 'spin' : ''} size={16} /> Atualizar dados
              </button>
            )}
          </div>

          {activePage === 'Visão geral' ? (
            <>
              <section className="metric-grid">
                <article className="metric-card">
                  <div className="metric-heading"><span>Produção na semana</span><div className="metric-icon green"><Gauge size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.tons, 2)} <small>ton</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Desde segunda-feira</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Apontamentos</span><div className="metric-icon blue"><ClipboardList size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.productions)} <small>registros</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Produções nesta semana</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Produtos ativos</span><div className="metric-icon amber"><PackageOpen size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.products)} <small>itens</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Cadastrados no sistema</span></div>
                </article>
                <article className="metric-card">
                  <div className="metric-heading"><span>Matérias-primas</span><div className="metric-icon violet"><Wheat size={19} /></div></div>
                  <div className="metric-value">{formatNumber(metrics.materials)} <small>itens</small></div>
                  <div className="metric-foot"><span className="foot-neutral">Cadastradas no estoque</span></div>
                </article>
              </section>

              <section className="dashboard-grid">
                <article className="content-card production-card">
                  <div className="card-heading">
                    <div><span className="overline">ACOMPANHAMENTO</span><h2>Resumo de produção</h2></div>
                    <span className="period-tag">ESTA SEMANA</span>
                  </div>
                  <div className="empty-dashboard">
                    <div className="empty-icon"><Factory size={24} /></div>
                    <strong>{metrics.productions ? 'Indicadores atualizados' : 'Ainda não há produções registradas'}</strong>
                    <p>{metrics.productions ? 'Os dados serão exibidos aqui conforme os lançamentos forem feitos.' : 'Quando os primeiros apontamentos forem cadastrados, o acompanhamento aparecerá neste painel.'}</p>
                  </div>
                  <div className="card-footer"><span>Produção semanal</span><strong>{formatNumber(metrics.tons, 2)} ton</strong></div>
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

              <section className="bottom-grid">
                <article className="content-card info-card">
                  <div className="info-mark"><CheckCircle2 size={19} /></div>
                  <div><strong>Ambiente configurado</strong><p>O banco de dados está conectado na região de São Paulo. Os próximos módulos serão liberados gradualmente.</p></div>
                </article>
                <article className="content-card revenue-card">
                  <div className="revenue-top"><span>Faturamento potencial registrado na semana</span><CircleDollarSign size={19} /></div>
                  <strong>{formatCurrency(metrics.estimatedRevenue)}</strong>
                  <small>Baseado nos apontamentos cadastrados</small>
                </article>
              </section>
              {metricsLoading && <div className="refresh-note"><RefreshCw className="spin" size={14} /> Atualizando indicadores...</div>}
            </>
          ) : activePage === 'Produção' ? (
            <ProductionPage />
          ) : activePage === 'Estoque' || activePage === 'Matérias-primas' ? (
            <MaterialsPage />
          ) : activePage === 'Produtos e fórmulas' ? (
            <ProductsPage />
          ) : activePage === 'Financeiro' ? (
            <FinancePage />
          ) : activePage === 'Relatórios' ? (
            <ReportsPage />
          ) : (
            <section className="content-card coming-soon">
              <div className="coming-icon"><PageIcon size={27} /></div>
              <span className="overline">PRÓXIMA ETAPA DO PROJETO</span>
              <h2>Módulo em preparação</h2>
              <p>O espaço de <strong>{activePage}</strong> já está reservado. Vamos implementar as funções em etapas e liberar o acesso quando estiverem prontas.</p>
              <button type="button" className="secondary-button" onClick={() => setActivePage('Visão geral')}>Voltar à visão geral</button>
            </section>
          )}

          <footer className="page-footer"><span>© {new Date().getFullYear()} Mantiqueira Pet</span><span>Gestão industrial integrada</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App
