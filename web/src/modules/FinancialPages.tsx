import { useEffect, useMemo, useState } from 'react'
import { Archive, ArrowDownCircle, Building2, Check, ChevronDown, CircleDollarSign, Edit3, FileText, Plus, RefreshCw, Save, Search, Trash2, TrendingDown, TrendingUp, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

const db=supabase as any
const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v||0)
const qty=(v:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(v||0)
const isoToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const startMonth=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01'}
const dateLabel=(v:string|null|undefined)=>v?new Date(v.slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—'
const errorText=(e:unknown,fallback:string)=>e instanceof Error?e.message:fallback
const groupNames:Record<number,string>={
  1:'Receitas',2:'Deduções / Impostos sobre receita',3:'Custos (COGS/serviço)',
  4:'Despesas Operacionais',5:'Resultado Financeiro',6:'Não Operacional / Outros',
  7:'Investimentos / Imobilizado',8:'Movimentações',
}
const groupCaptions:Record<number,string>={
  1:'1 — Receitas',2:'2 — Deduções/Impostos sobre receita',3:'3 — Custos (COGS/serviço)',
  4:'4 — Despesas Operacionais',5:'5 — Resultado Financeiro',6:'6 — Não Operacional / Outros',
  7:'7 — Investimentos/Imobilizado',8:'8 — Movimentações',
}

type Supplier={
  id:string;legal_name:string;trade_name:string;document:string;state_registration:string;email:string;phone:string;whatsapp:string
  contact_person:string;postal_code:string;street:string;street_number:string;complement:string;district:string;city:string;state:string
  notes:string;active:boolean;created_at:string;updated_at:string
}
type SupplierForm=Omit<Supplier,'id'|'active'|'created_at'|'updated_at'>
const emptySupplier=():SupplierForm=>({
  legal_name:'',trade_name:'',document:'',state_registration:'',email:'',phone:'',whatsapp:'',contact_person:'',
  postal_code:'',street:'',street_number:'',complement:'',district:'',city:'',state:'',notes:'',
})
type Account={
  id:string;code:string;name:string;dre_group:number;direction:'entrada'|'saida';description:string
  active:boolean;created_at:string;updated_at:string
}
type AccountForm={code:string;name:string;dre_group:number;direction:'entrada'|'saida';description:string}
const emptyAccount=():AccountForm=>({code:'',name:'',dre_group:4,direction:'saida',description:''})
type Entry={
  id:string;supplier_id:string|null;account_id:string;description:string;document_number:string;entry_type:'entrada'|'saida'
  issue_date:string;competence_date:string;due_date:string|null;amount:number;notes:string;active:boolean;created_at:string;updated_at:string
}
type Settlement={id:string;entry_id:string;settlement_date:string;amount:number;description:string;created_at:string}
type EntryForm={
  supplier_id:string;account_id:string;description:string;document_number:string;entry_type:'entrada'|'saida'
  issue_date:string;competence_date:string;due_date:string;amount:string;notes:string
}
const emptyEntry=():EntryForm=>({
  supplier_id:'',account_id:'',description:'',document_number:'',entry_type:'saida',
  issue_date:isoToday(),competence_date:isoToday(),due_date:'',amount:'',notes:'',
})
function DateFilter({from,to,setFrom,setTo}:{from:string;to:string;setFrom:(v:string)=>void;setTo:(v:string)=>void}){
  return <div className="finance-date-filter">
    <label>De <input type="date" value={from} max={to||undefined} onChange={e=>setFrom(e.target.value)}/></label>
    <label>Até <input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)}/></label>
  </div>
}
function FinancePageTitle({overline,title,description,icon}:{overline:string;title:string;description:string;icon:React.ReactNode}){
  return <div className="finance-page-title"><div><span className="overline">{overline}</span><h2>{title}</h2><p>{description}</p></div><div className="finance-page-icon">{icon}</div></div>
}

type DreEntry=Entry & {chart_accounts?:Account|null;financial_suppliers?:Supplier|null}
type DreOrder={id:string;total_amount:number}
type DreData={sales:number;orderCount:number;entries:DreEntry[];accounts:Account[]}

export function FinancePage(){
  const [from,setFrom]=useState(startMonth())
  const [to,setTo]=useState(isoToday())
  const [appliedFrom,setAppliedFrom]=useState(startMonth())
  const [appliedTo,setAppliedTo]=useState(isoToday())
  const [data,setData]=useState<DreData>({sales:0,orderCount:0,entries:[],accounts:[]})
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')
  const [expanded,setExpanded]=useState<Record<number,boolean>>({1:true,2:true,3:true,4:true,5:true,6:true,7:false,8:false})

  async function load(){
    if(!appliedFrom||!appliedTo||appliedFrom>appliedTo){setMessage('Informe um período válido.');return}
    setLoading(true);setMessage('')
    const fromTs=new Date(appliedFrom+'T00:00:00-03:00').toISOString()
    const toTs=new Date(appliedTo+'T23:59:59-03:00').toISOString()
    const [accountResult,entryResult,historyResult]=await Promise.all([
      db.from('chart_accounts').select('*').eq('active',true).order('code'),
      db.from('financial_entries').select('*,chart_accounts(*),financial_suppliers(*)').eq('active',true)
        .gte('competence_date',appliedFrom).lte('competence_date',appliedTo).order('competence_date'),
      db.from('commercial_order_status_history').select('order_id,changed_at')
        .eq('new_status','entregue').gte('changed_at',fromTs).lte('changed_at',toTs).order('changed_at'),
    ])
    const error=accountResult.error||entryResult.error||historyResult.error
    if(error){setMessage(error.message);setLoading(false);return}
    const dates=new Map<string,string>()
    for(const row of historyResult.data||[])dates.set(row.order_id,row.changed_at)
    const ids=[...dates.keys()]
    let orders:DreOrder[]=[]
    if(ids.length){
      const result=await db.from('commercial_orders').select('id,total_amount').in('id',ids).eq('status','entregue')
      if(result.error){setMessage(result.error.message);setLoading(false);return}
      orders=(result.data||[]) as DreOrder[]
    }
    setData({
      sales:orders.reduce((sum,row)=>sum+Number(row.total_amount),0),
      orderCount:orders.length,
      entries:(entryResult.data||[]) as DreEntry[],
      accounts:(accountResult.data||[]) as Account[],
    })
    setLoading(false)
  }
  useEffect(()=>{void load()},[appliedFrom,appliedTo])

  const accountRows=useMemo(()=>{
    const totals=new Map<string,{entrada:number;saida:number}>()
    for(const entry of data.entries){
      const row=totals.get(entry.account_id)||{entrada:0,saida:0}
      row[entry.entry_type]+=Number(entry.amount)
      totals.set(entry.account_id,row)
    }
    return data.accounts.map(account=>{
      const sums=totals.get(account.id)||{entrada:0,saida:0}
      return {...account,entrada:sums.entrada,saida:sums.saida,saldo:sums.entrada-sums.saida}
    }).filter(row=>row.entrada||row.saida)
  },[data])
  const groupSums=useMemo(()=>{
    const sums:Record<number,{entrada:number;saida:number;saldo:number}>={}
    for(let i=1;i<=8;i++)sums[i]={entrada:0,saida:0,saldo:0}
    for(const row of accountRows){
      sums[row.dre_group].entrada+=row.entrada
      sums[row.dre_group].saida+=row.saida
      sums[row.dre_group].saldo+=row.saldo
    }
    sums[1].entrada+=data.sales
    sums[1].saldo+=data.sales
    return sums
  },[accountRows,data])
  const receitaBruta=groupSums[1].saldo
  const deducoes=Math.max(0,groupSums[2].saida-groupSums[2].entrada)
  const receitaLiquida=receitaBruta-deducoes
  const custos=Math.max(0,groupSums[3].saida-groupSums[3].entrada)
  const lucroBruto=receitaLiquida-custos
  const despesasOperacionais=Math.max(0,groupSums[4].saida-groupSums[4].entrada)
  const ebitda=lucroBruto-despesasOperacionais
  const resultadoFinanceiro=groupSums[5].saldo
  const naoOperacional=groupSums[6].saldo
  const resultadoLiquido=ebitda+resultadoFinanceiro+naoOperacional
  const investimentos=Math.max(0,groupSums[7].saida-groupSums[7].entrada)
  const movimentacoes=groupSums[8].saldo
  const finalResult=resultadoLiquido

  const sections=[
    {group:1,total:receitaBruta,kind:'positive'},
    {group:2,total:-deducoes,kind:'negative'},
    {group:3,total:-custos,kind:'negative'},
    {group:4,total:-despesasOperacionais,kind:'negative'},
    {group:5,total:resultadoFinanceiro,kind:resultadoFinanceiro>=0?'positive':'negative'},
    {group:6,total:naoOperacional,kind:naoOperacional>=0?'positive':'negative'},
    {group:7,total:-investimentos,kind:'negative'},
    {group:8,total:movimentacoes,kind:movimentacoes>=0?'positive':'negative'},
  ]
  const subtotalRows=[
    {label:'Receita Líquida (ROL)',value:receitaLiquida,style:'subtotal'},
    {label:'Lucro Bruto / Margem de Contribuição',value:lucroBruto,style:'subtotal'},
    {label:'Resultado Operacional (EBITDA)',value:ebitda,style:'subtotal'},
    {label:'Resultado Líquido',value:resultadoLiquido,style:'net'},
  ]

  function toggle(group:number){setExpanded(current=>({...current,[group]:!current[group]}))}

  return <div className="finance-module-stack">
    <section className="content-card finance-dre-header">
      <FinancePageTitle overline="DEMONSTRAÇÃO DO RESULTADO" title="DRE — Demonstrativo de Resultado" description="Vendas pela data de entrega dos pedidos e despesas pela data de competência." icon={<CircleDollarSign size={22}/>}/>
      <div className="finance-header-controls">
        <DateFilter from={from} to={to} setFrom={setFrom} setTo={setTo}/>
        <button type="button" className="primary-button" disabled={loading||!from||!to||from>to} onClick={()=>{setAppliedFrom(from);setAppliedTo(to)}}>Aplicar período</button>
        <button type="button" className="secondary-button" disabled={loading} onClick={()=>void load()}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button>
      </div>
      <div className="dre-period-caption">Período: {dateLabel(appliedFrom)} a {dateLabel(appliedTo)} · {data.orderCount} pedido(s) entregue(s)</div>
    </section>

    {loading?<div className="module-empty">Calculando DRE...</div>:(
      <section className="content-card dre-statement">
        <div className="dre-statement-title"><div><span className="overline">MANTIQUEIRA PET</span><h3>Demonstrativo do Resultado do Exercício</h3><p>Valores em reais · Regime por competência</p></div><strong>{dateLabel(appliedFrom)} — {dateLabel(appliedTo)}</strong></div>
        <div className="dre-lines">
          {sections.map(section=>{
            const rows=accountRows.filter(row=>row.dre_group===section.group)
            const isOpen=expanded[section.group]
            return <div className={'dre-section dre-section-'+section.group} key={section.group}>
              <button type="button" className="dre-section-heading" onClick={()=>toggle(section.group)}>
                <span><ChevronDown size={15} className={isOpen?'':'collapsed'}/><b>{groupCaptions[section.group]}</b></span>
                <strong className={section.kind}>{section.group===1?money(receitaBruta):money(section.total)}</strong>
              </button>
              {isOpen&&<div className="dre-section-rows">
                {section.group===1&&<div className="dre-line"><span>Vendas de pedidos entregues <small>{data.orderCount} pedido(s)</small></span><strong>{money(data.sales)}</strong></div>}
                {rows.map(row=><div className="dre-line" key={row.id}>
                  <span>{row.code} · {row.name}<small>{row.direction==='entrada'?'Entradas':'Despesas/saídas'} · {row.entrada+row.saida?qty(row.entrada+row.saida)+' em lançamentos':''}</small></span>
                  <strong className={row.saldo>=0?'positive':'negative'}>{money(row.saldo)}</strong>
                </div>)}
                {rows.length===0&&(section.group!==1||data.sales===0)&&<div className="dre-empty-line">Nenhum lançamento nesta classificação no período.</div>}
                {section.group===1&&<div className="dre-subline"><span>Receita bruta total</span><strong>{money(receitaBruta)}</strong></div>}
                {section.group===2&&<div className="dre-subline"><span>Deduções líquidas</span><strong>{money(-deducoes)}</strong></div>}
                {section.group===3&&<div className="dre-subline"><span>Custos líquidos</span><strong>{money(-custos)}</strong></div>}
                {section.group===4&&<div className="dre-subline"><span>Despesas operacionais líquidas</span><strong>{money(-despesasOperacionais)}</strong></div>}
              </div>}
            </div>
          })}
          {subtotalRows.map(row=><div className={'dre-total-row '+row.style} key={row.label}><span>{row.label}</span><strong>{money(row.value)}</strong></div>)}
          <div className="dre-result-final"><span>RESULTADO FINAL</span><strong>{money(finalResult)}</strong></div>
        </div>
        <div className="dre-footnote">Os grupos 7 (investimentos/imobilizado) e 8 (movimentações) são apresentados separadamente e não alteram o Resultado Líquido da DRE. Contas são reconhecidas pela competência, independentemente de já terem sido pagas ou recebidas. As vendas são reconhecidas quando o pedido é marcado como Entregue. Custos de produtos vendidos precisam ser lançados no grupo 3; custos de produção ainda não são convertidos automaticamente em CMV.</div>
        {message&&<div className="notice">{message}</div>}
      </section>
    )}
    <div className="dre-kpi-grid">
      <article className="metric-card"><div className="metric-heading"><span>Receita Bruta</span><TrendingUp size={17}/></div><div className="metric-value">{money(receitaBruta)}</div></article>
      <article className="metric-card"><div className="metric-heading"><span>EBITDA</span><CircleDollarSign size={17}/></div><div className="metric-value">{money(ebitda)}</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Investimentos</span><TrendingDown size={17}/></div><div className="metric-value">{money(investimentos)}</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Movimentações líquidas</span><ArrowDownCircle size={17}/></div><div className="metric-value">{money(movimentacoes)}</div></article>
    </div>
  </div>
}

export function SuppliersPage(){
  const [rows,setRows]=useState<Supplier[]>([])
  const [form,setForm]=useState<SupplierForm>(emptySupplier())
  const [editingId,setEditingId]=useState<string|null>(null)
  const [search,setSearch]=useState('')
  const [from,setFrom]=useState('');const [to,setTo]=useState('')
  const [showArchived,setShowArchived]=useState(false)
  const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [message,setMessage]=useState('')
  async function load(){
    setLoading(true)
    const {data,error}=await db.from('financial_suppliers').select('*').order('created_at',{ascending:false})
    if(error)setMessage(error.message);else setRows((data||[]) as Supplier[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])
  const visible=useMemo(()=>rows.filter(row=>{
    const created=row.created_at.slice(0,10)
    const hay=[row.legal_name,row.trade_name,row.document,row.email,row.phone,row.city].join(' ').toLowerCase()
    return (showArchived||row.active)&&(!search||hay.includes(search.toLowerCase()))&&(!from||created>=from)&&(!to||created<=to)
  }).slice(0,10),[rows,showArchived,search,from,to])
  function reset(){setForm(emptySupplier());setEditingId(null)}
  function edit(row:Supplier){const {id,active,created_at,updated_at,...rest}=row;setForm(rest);setEditingId(id);window.scrollTo({top:0,behavior:'smooth'})}
  function change(key:keyof SupplierForm,value:string){setForm(current=>({...current,[key]:value}))}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setMessage('')
    try{
      const result=editingId?await db.from('financial_suppliers').update(form).eq('id',editingId):await db.from('financial_suppliers').insert(form)
      if(result.error)throw result.error
      setMessage(editingId?'Fornecedor atualizado.':'Fornecedor cadastrado.')
      reset();await load()
    }catch(e){setMessage(errorText(e,'Não foi possível salvar o fornecedor.'))}
    finally{setSaving(false)}
  }
  async function remove(row:Supplier){
    if(!window.confirm('Excluir/arquivar o fornecedor '+row.legal_name+'? Lançamentos existentes serão preservados.'))return
    setSaving(true)
    try{
      const {data,error}=await db.rpc('delete_financial_supplier',{p_supplier_id:row.id})
      if(error)throw error
      setMessage(data==='archived'?'Fornecedor arquivado porque possui lançamentos vinculados.':'Fornecedor excluído.')
      if(editingId===row.id)reset()
      await load()
    }catch(e){setMessage(errorText(e,'Não foi possível excluir o fornecedor.'))}
    finally{setSaving(false)}
  }
  async function restore(row:Supplier){
    const {error}=await db.from('financial_suppliers').update({active:true}).eq('id',row.id)
    if(error)setMessage(error.message);else{setMessage('Fornecedor reativado.');await load()}
  }
  return <div className="finance-module-stack">
    <section className="content-card finance-form-card">
      <FinancePageTitle overline="CADASTRO FINANCEIRO" title={editingId?'Editar fornecedor':'Fornecedores'} description="Cadastre os fornecedores vinculados às despesas e contas da empresa." icon={<Building2 size={21}/>}/>
      <form className="finance-form" onSubmit={save}>
        <div className="finance-form-grid">
          <label className="span-2">Razão social / Nome<input value={form.legal_name} onChange={e=>change('legal_name',e.target.value)} required/></label>
          <label>Nome fantasia<input value={form.trade_name} onChange={e=>change('trade_name',e.target.value)}/></label>
          <label>CPF/CNPJ<input value={form.document} onChange={e=>change('document',e.target.value)}/></label>
          <label>Inscrição estadual<input value={form.state_registration} onChange={e=>change('state_registration',e.target.value)}/></label>
          <label>E-mail<input type="email" value={form.email} onChange={e=>change('email',e.target.value)}/></label>
          <label>Telefone<input value={form.phone} onChange={e=>change('phone',e.target.value)}/></label>
          <label>WhatsApp<input value={form.whatsapp} onChange={e=>change('whatsapp',e.target.value)}/></label>
          <label>Responsável<input value={form.contact_person} onChange={e=>change('contact_person',e.target.value)}/></label>
          <label>CEP<input value={form.postal_code} onChange={e=>change('postal_code',e.target.value)}/></label>
          <label className="span-2">Rua / Avenida<input value={form.street} onChange={e=>change('street',e.target.value)}/></label>
          <label>Número<input value={form.street_number} onChange={e=>change('street_number',e.target.value)}/></label>
          <label>Complemento<input value={form.complement} onChange={e=>change('complement',e.target.value)}/></label>
          <label>Bairro<input value={form.district} onChange={e=>change('district',e.target.value)}/></label>
          <label>Cidade<input value={form.city} onChange={e=>change('city',e.target.value)}/></label>
          <label>UF<input maxLength={2} value={form.state} onChange={e=>change('state',e.target.value.toUpperCase())}/></label>
          <label className="span-3">Observações<textarea rows={2} value={form.notes} onChange={e=>change('notes',e.target.value)}/></label>
        </div>
        <div className="finance-form-actions"><span className="form-hint">O cadastro pode ser editado ou arquivado sem apagar o histórico financeiro.</span><div>{editingId&&<button type="button" className="secondary-button" onClick={reset}><X size={14}/> Cancelar</button>}<button className="primary-button" disabled={saving}><Save size={15}/>{saving?'Salvando...':editingId?'Salvar alterações':'Cadastrar fornecedor'}</button></div></div>
      </form>
    </section>
    <section className="content-card finance-list-card">
      <div className="module-card-title"><div><span className="overline">HISTÓRICO</span><h2>Fornecedores cadastrados</h2><p className="form-hint">Mostrando até 10 registros por vez.</p></div><button className="secondary-button" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button></div>
      <div className="finance-toolbar"><div className="finance-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar fornecedor, documento, contato..."/></div><DateFilter from={from} to={to} setFrom={setFrom} setTo={setTo}/><button type="button" className="secondary-button" onClick={()=>setShowArchived(v=>!v)}><Archive size={14}/>{showArchived?'Ocultar arquivados':'Mostrar arquivados'}</button></div>
      {loading?<div className="module-empty">Carregando fornecedores...</div>:visible.length===0?<div className="module-empty">Nenhum fornecedor encontrado.</div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Cadastro</th><th>Fornecedor</th><th>Documento</th><th>Contato</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td>{dateLabel(row.created_at)}</td><td><strong>{row.legal_name}</strong><small className="cell-subtitle">{row.trade_name}</small></td><td>{row.document||'—'}</td><td>{row.phone||row.whatsapp||'—'}<small className="cell-subtitle">{row.email}</small></td><td><span className={row.active?'table-status ok':'table-status warning'}>{row.active?'Ativo':'Arquivado'}</span></td><td><div className="table-actions"><button type="button" className="small-action" onClick={()=>edit(row)}><Edit3 size={13}/> Editar</button>{row.active?<button type="button" className="small-action danger-text" disabled={saving} onClick={()=>void remove(row)}><Trash2 size={13}/> Excluir</button>:<button type="button" className="small-action" onClick={()=>void restore(row)}><Check size={13}/> Reativar</button>}</div></td></tr>)}</tbody></table></div>}
    </section>
    {message&&<div className="module-message">{message}</div>}
  </div>
}

export function ChartAccountsPage(){
  const [rows,setRows]=useState<Account[]>([])
  const [form,setForm]=useState<AccountForm>(emptyAccount())
  const [editingId,setEditingId]=useState<string|null>(null)
  const [search,setSearch]=useState('')
  const [from,setFrom]=useState('');const [to,setTo]=useState('')
  const [showArchived,setShowArchived]=useState(false)
  const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [message,setMessage]=useState('')
  async function load(){
    setLoading(true);const {data,error}=await db.from('chart_accounts').select('*').order('created_at',{ascending:false})
    if(error)setMessage(error.message);else setRows((data||[]) as Account[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])
  const visible=useMemo(()=>rows.filter(row=>{
    const created=row.created_at.slice(0,10),hay=[row.code,row.name,row.description,groupNames[row.dre_group]].join(' ').toLowerCase()
    return (showArchived||row.active)&&(!search||hay.includes(search.toLowerCase()))&&(!from||created>=from)&&(!to||created<=to)
  }).slice(0,10),[rows,showArchived,search,from,to])
  function reset(){setForm(emptyAccount());setEditingId(null)}
  function edit(row:Account){setEditingId(row.id);setForm({code:row.code,name:row.name,dre_group:row.dre_group,direction:row.direction,description:row.description});window.scrollTo({top:0,behavior:'smooth'})}
  function change<K extends keyof AccountForm>(key:K,value:AccountForm[K]){setForm(current=>({...current,[key]:value}))}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setMessage('')
    try{
      const result=editingId?await db.from('chart_accounts').update(form).eq('id',editingId):await db.from('chart_accounts').insert(form)
      if(result.error)throw result.error
      setMessage(editingId?'Conta do plano atualizada.':'Conta adicionada ao plano.')
      reset();await load()
    }catch(e){setMessage(errorText(e,'Não foi possível salvar a conta.'))}
    finally{setSaving(false)}
  }
  async function remove(row:Account){
    if(!window.confirm('Excluir/arquivar '+row.code+' · '+row.name+'? Lançamentos vinculados serão preservados.'))return
    setSaving(true)
    try{
      const {data,error}=await db.rpc('delete_chart_account',{p_account_id:row.id})
      if(error)throw error
      setMessage(data==='archived'?'Conta arquivada porque possui lançamentos.':'Conta excluída.')
      if(editingId===row.id)reset()
      await load()
    }catch(e){setMessage(errorText(e,'Não foi possível excluir a conta.'))}
    finally{setSaving(false)}
  }
  async function restore(row:Account){
    const {error}=await db.from('chart_accounts').update({active:true}).eq('id',row.id)
    if(error)setMessage(error.message);else{setMessage('Conta reativada.');await load()}
  }
  return <div className="finance-module-stack">
    <section className="content-card finance-form-card">
      <FinancePageTitle overline="ESTRUTURA DA DRE" title={editingId?'Editar conta contábil':'Plano de contas'} description="Organize as receitas, custos, despesas, investimentos e movimentações que alimentam a DRE." icon={<FileText size={21}/>}/>
      <form className="finance-form" onSubmit={save}>
        <div className="finance-form-grid">
          <label>Código<input value={form.code} onChange={e=>change('code',e.target.value)} placeholder="Ex.: 4.05" required/></label>
          <label className="span-2">Nome da conta<input value={form.name} onChange={e=>change('name',e.target.value)} placeholder="Ex.: Manutenção de máquinas" required/></label>
          <label>Grupo da DRE<select value={form.dre_group} onChange={e=>change('dre_group',Number(e.target.value))}>{Object.entries(groupNames).map(([key,name])=><option key={key} value={key}>{key} — {name}</option>)}</select></label>
          <label>Natureza padrão<select value={form.direction} onChange={e=>change('direction',e.target.value as 'entrada'|'saida')}><option value="entrada">Entrada / Receita</option><option value="saida">Saída / Despesa</option></select></label>
          <label className="span-3">Descrição<textarea rows={2} value={form.description} onChange={e=>change('description',e.target.value)}/></label>
        </div>
        <div className="finance-form-actions"><span className="form-hint">Use códigos para manter o plano organizado. A natureza pode ser alterada em cada lançamento.</span><div>{editingId&&<button type="button" className="secondary-button" onClick={reset}><X size={14}/> Cancelar</button>}<button className="primary-button" disabled={saving}><Save size={15}/>{saving?'Salvando...':editingId?'Salvar alterações':'Adicionar conta'}</button></div></div>
      </form>
    </section>
    <section className="content-card finance-list-card">
      <div className="module-card-title"><div><span className="overline">HISTÓRICO</span><h2>Contas do plano</h2><p className="form-hint">Até 10 registros exibidos. Use a pesquisa e o período para localizar outras contas.</p></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button></div>
      <div className="finance-toolbar"><div className="finance-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar código, nome ou grupo..."/></div><DateFilter from={from} to={to} setFrom={setFrom} setTo={setTo}/><button type="button" className="secondary-button" onClick={()=>setShowArchived(v=>!v)}><Archive size={14}/>{showArchived?'Ocultar arquivadas':'Mostrar arquivadas'}</button></div>
      {loading?<div className="module-empty">Carregando plano de contas...</div>:visible.length===0?<div className="module-empty">Nenhuma conta encontrada.</div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Cadastro</th><th>Código</th><th>Conta</th><th>Grupo DRE</th><th>Natureza</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td>{dateLabel(row.created_at)}</td><td>{row.code}</td><td><strong>{row.name}</strong><small className="cell-subtitle">{row.description}</small></td><td>{row.dre_group} — {groupNames[row.dre_group]}</td><td>{row.direction==='entrada'?'Entrada':'Saída'}</td><td><span className={row.active?'table-status ok':'table-status warning'}>{row.active?'Ativa':'Arquivada'}</span></td><td><div className="table-actions"><button type="button" className="small-action" onClick={()=>edit(row)}><Edit3 size={13}/> Editar</button>{row.active?<button type="button" className="small-action danger-text" onClick={()=>void remove(row)} disabled={saving}><Trash2 size={13}/> Excluir</button>:<button type="button" className="small-action" onClick={()=>void restore(row)}><Check size={13}/> Reativar</button>}</div></td></tr>)}</tbody></table></div>}
    </section>
    {message&&<div className="module-message">{message}</div>}
  </div>
}

export function FinancialEntriesPage(){
  const [entries,setEntries]=useState<Entry[]>([])
  const [suppliers,setSuppliers]=useState<Supplier[]>([])
  const [accounts,setAccounts]=useState<Account[]>([])
  const [settlements,setSettlements]=useState<Settlement[]>([])
  const [form,setForm]=useState<EntryForm>(emptyEntry())
  const [editingId,setEditingId]=useState<string|null>(null)
  const [search,setSearch]=useState('')
  const [from,setFrom]=useState('');const [to,setTo]=useState('')
  const [typeFilter,setTypeFilter]=useState('');const [statusFilter,setStatusFilter]=useState('')
  const [showForm,setShowForm]=useState(false)
  const [settlingId,setSettlingId]=useState<string|null>(null)
  const [settlementDate,setSettlementDate]=useState(isoToday())
  const [settlementAmount,setSettlementAmount]=useState('')
  const [settlementDescription,setSettlementDescription]=useState('')
  const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [message,setMessage]=useState('')
  async function load(){
    setLoading(true);setMessage('')
    const [entryResult,supplierResult,accountResult,settlementResult]=await Promise.all([
      db.from('financial_entries').select('*').eq('active',true).order('competence_date',{ascending:false}).order('created_at',{ascending:false}).limit(2000),
      db.from('financial_suppliers').select('*').eq('active',true).order('legal_name'),
      db.from('chart_accounts').select('*').eq('active',true).order('code'),
      db.from('financial_settlements').select('*').order('settlement_date',{ascending:false}).limit(5000),
    ])
    const error=entryResult.error||supplierResult.error||accountResult.error||settlementResult.error
    if(error){setMessage(error.message);setLoading(false);return}
    setEntries((entryResult.data||[]) as Entry[]);setSuppliers((supplierResult.data||[]) as Supplier[])
    setAccounts((accountResult.data||[]) as Account[]);setSettlements((settlementResult.data||[]) as Settlement[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])
  const paidByEntry=useMemo(()=>{
    const map=new Map<string,number>()
    for(const row of settlements)map.set(row.entry_id,(map.get(row.entry_id)||0)+Number(row.amount))
    return map
  },[settlements])
  const visible=useMemo(()=>entries.filter(row=>{
    const supplier=suppliers.find(s=>s.id===row.supplier_id)
    const account=accounts.find(a=>a.id===row.account_id)
    const paid=paidByEntry.get(row.id)||0,remaining=Math.max(0,Number(row.amount)-paid)
    const today=isoToday()
    const status=remaining<=0.01?'baixada':paid>0?'parcial':row.due_date&&row.due_date<today?'vencida':'aberta'
    const hay=[row.description,row.document_number,supplier?.legal_name||'',supplier?.trade_name||'',account?.code||'',account?.name||''].join(' ').toLowerCase()
    return (!search||hay.includes(search.toLowerCase()))&&(!from||row.competence_date>=from)&&(!to||row.competence_date<=to)
      &&(!typeFilter||row.entry_type===typeFilter)&&(!statusFilter||status===statusFilter)
  }).slice(0,10),[entries,suppliers,accounts,paidByEntry,search,from,to,typeFilter,statusFilter])
  const totals=useMemo(()=>entries.reduce((sum,row)=>{
    const paid=paidByEntry.get(row.id)||0
    const left=Math.max(0,Number(row.amount)-paid)
    return {...sum,total:sum.total+Number(row.amount),open:sum.open+left}
  },{total:0,open:0}),[entries,paidByEntry])

  function reset(){setForm(emptyEntry());setEditingId(null);setShowForm(false)}
  function edit(row:Entry){
    const paid=paidByEntry.get(row.id)||0
    if(paid>0&&!window.confirm('Este lançamento já possui baixas. As baixas serão preservadas; confirme apenas se o novo valor continuar maior ou igual ao total já baixado.'))return
    setForm({supplier_id:row.supplier_id||'',account_id:row.account_id,description:row.description,document_number:row.document_number,
      entry_type:row.entry_type,issue_date:row.issue_date,competence_date:row.competence_date,due_date:row.due_date||'',
      amount:String(row.amount),notes:row.notes})
    setEditingId(row.id);setShowForm(true);window.scrollTo({top:0,behavior:'smooth'})
  }
  function change<K extends keyof EntryForm>(key:K,value:EntryForm[K]){
    setForm(current=>({...current,[key]:value}))
    if(key==='account_id'){
      const account=accounts.find(item=>item.id===value)
      if(account)setForm(current=>({...current,account_id:value as string,entry_type:account.direction}))
    }
  }
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault()
    const amount=Number(form.amount)
    if(!form.account_id||!form.description.trim()||amount<=0){setMessage('Informe conta contábil, descrição e valor válido.');return}
    if(form.entry_type==='saida'&&!form.supplier_id&&!window.confirm('Nenhum fornecedor foi selecionado. Deseja salvar mesmo assim?'))return
    const alreadyPaid=editingId?paidByEntry.get(editingId)||0:0
    if(amount+0.01<alreadyPaid){setMessage('O valor da conta não pode ser menor que o total já baixado ('+money(alreadyPaid)+').');return}
    setSaving(true);setMessage('')
    try{
      const payload={supplier_id:form.supplier_id||null,account_id:form.account_id,description:form.description.trim(),document_number:form.document_number,
        entry_type:form.entry_type,issue_date:form.issue_date,competence_date:form.competence_date,due_date:form.due_date||null,
        amount,notes:form.notes,updated_at:new Date().toISOString()}
      const result=editingId?await db.from('financial_entries').update(payload).eq('id',editingId):await db.from('financial_entries').insert({...payload,created_by:(await db.auth.getUser()).data.user?.id})
      if(result.error)throw result.error
      setMessage(editingId?'Lançamento atualizado.':'Conta cadastrada.')
      reset();await load()
    }catch(e){setMessage(errorText(e,'Não foi possível salvar a conta.'))}
    finally{setSaving(false)}
  }
  async function settle(row:Entry){
    const amount=Number(settlementAmount)
    if(!Number.isFinite(amount)||amount<=0){setMessage('Informe um valor válido para a baixa.');return}
    setSaving(true);setMessage('')
    try{
      const {error}=await db.rpc('settle_financial_entry',{p_entry_id:row.id,p_settlement_date:settlementDate,p_amount:amount,p_description:settlementDescription})
      if(error)throw error
      setMessage('Baixa registrada.')
      setSettlingId(null);setSettlementAmount('');setSettlementDescription('');await load()
    }catch(e){setMessage(errorText(e,'Não foi possível registrar a baixa.'))}
    finally{setSaving(false)}
  }
  async function removeSettlement(row:Settlement){
    if(!window.confirm('Desfazer a baixa de '+money(Number(row.amount))+' registrada em '+dateLabel(row.settlement_date)+'?'))return
    setSaving(true)
    const {error}=await db.rpc('delete_financial_settlement',{p_settlement_id:row.id})
    if(error)setMessage(error.message);else{setMessage('Baixa desfeita.');await load()}
    setSaving(false)
  }
  async function remove(row:Entry){
    if(!window.confirm('Excluir a conta "'+row.description+'"? Baixas existentes precisam ser desfeitas primeiro.'))return
    setSaving(true)
    const {error}=await db.rpc('delete_financial_entry',{p_entry_id:row.id})
    if(error)setMessage(error.message);else{setMessage('Conta excluída.');await load()}
    setSaving(false)
  }
  const supplierName=(id:string|null)=>suppliers.find(item=>item.id===id)?.trade_name||suppliers.find(item=>item.id===id)?.legal_name||'—'
  const accountName=(id:string)=>{const a=accounts.find(item=>item.id===id);return a?a.code+' · '+a.name:'—'}
  return <div className="finance-module-stack">
    <section className="content-card finance-form-card">
      <FinancePageTitle overline="CONTROLE DE CONTAS" title="Cadastro de contas" description="Registre despesas e entradas, acompanhe vencimentos e faça baixas totais ou parciais." icon={<FileText size={21}/>}/>
      {!showForm?<button className="primary-button" type="button" onClick={()=>{setForm(emptyEntry());setEditingId(null);setShowForm(true)}}><Plus size={15}/> Nova conta</button>:<form className="finance-form" onSubmit={save}>
        <div className="finance-form-grid">
          <label>Tipo<select value={form.entry_type} onChange={e=>change('entry_type',e.target.value as 'entrada'|'saida')}><option value="saida">Despesa / Conta a pagar</option><option value="entrada">Receita / Conta a receber</option></select></label>
          <label className="span-2">Plano de contas<select value={form.account_id} onChange={e=>change('account_id',e.target.value)} required><option value="">Selecione a classificação</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.code} · {a.name} — {a.dre_group}. {groupNames[a.dre_group]}</option>)}</select></label>
          <label>Fornecedor<select value={form.supplier_id} onChange={e=>change('supplier_id',e.target.value)}><option value="">Sem fornecedor</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.trade_name||s.legal_name}</option>)}</select></label>
          <label className="span-2">Descrição<input value={form.description} onChange={e=>change('description',e.target.value)} placeholder="Ex.: Energia elétrica, aluguel..." required/></label>
          <label>Documento / NF<input value={form.document_number} onChange={e=>change('document_number',e.target.value)}/></label>
          <label>Data de emissão<input type="date" value={form.issue_date} onChange={e=>change('issue_date',e.target.value)} required/></label>
          <label>Competência<input type="date" value={form.competence_date} onChange={e=>change('competence_date',e.target.value)} required/></label>
          <label>Vencimento<input type="date" value={form.due_date} onChange={e=>change('due_date',e.target.value)}/></label>
          <label>Valor (R$)<input type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>change('amount',e.target.value)} required/></label>
          <label className="span-3">Observações<textarea rows={2} value={form.notes} onChange={e=>change('notes',e.target.value)}/></label>
        </div>
        <div className="finance-form-actions"><span className="form-hint">A DRE usa a data de competência. A baixa registra a data em que o dinheiro entrou ou saiu.</span><div><button type="button" className="secondary-button" onClick={reset}>Cancelar</button><button className="primary-button" disabled={saving}><Save size={15}/>{saving?'Salvando...':editingId?'Salvar alterações':'Cadastrar conta'}</button></div></div>
      </form>}
    </section>

    <section className="content-card finance-list-card">
      <div className="module-card-title"><div><span className="overline">MOVIMENTAÇÕES FINANCEIRAS</span><h2>Contas cadastradas</h2><p className="form-hint">Histórico compacto: até 10 contas por vez. Use pesquisa e filtros para localizar outras.</p></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button></div>
      <div className="finance-toolbar">
        <div className="finance-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar descrição, fornecedor, documento..."/></div>
        <DateFilter from={from} to={to} setFrom={setFrom} setTo={setTo}/>
        <select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="">Entradas e saídas</option><option value="saida">Despesas</option><option value="entrada">Receitas</option></select>
        <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">Todas as situações</option><option value="aberta">Em aberto</option><option value="parcial">Parcial</option><option value="baixada">Baixadas</option><option value="vencida">Vencidas</option></select>
      </div>
      <div className="finance-account-kpis"><div><span>Total lançado</span><strong>{money(totals.total)}</strong></div><div><span>Saldo em aberto</span><strong>{money(totals.open)}</strong></div><div><span>Registros carregados</span><strong>{entries.length}</strong></div></div>
      {loading?<div className="module-empty">Carregando contas...</div>:visible.length===0?<div className="module-empty">Nenhuma conta encontrada.</div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Competência / Vencimento</th><th>Conta / Descrição</th><th>Fornecedor</th><th>Valor</th><th>Saldo</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{visible.map(row=>{
        const paid=paidByEntry.get(row.id)||0,remaining=Math.max(0,Number(row.amount)-paid)
        const status=remaining<=0.01?'Baixada':paid>0?'Parcial':row.due_date&&row.due_date<isoToday()?'Vencida':'Em aberto'
        const statusClass=status==='Baixada'?'ok':status==='Vencida'?'warning':''
        const rowSettlements=settlements.filter(item=>item.entry_id===row.id)
        return <tr key={row.id}>
          <td>{dateLabel(row.competence_date)}<small className="cell-subtitle">Venc. {dateLabel(row.due_date)}</small></td>
          <td><strong>{accountName(row.account_id)}</strong><small className="cell-subtitle">{row.description}</small></td>
          <td>{supplierName(row.supplier_id)}</td><td>{money(Number(row.amount))}</td><td>{money(remaining)}</td>
          <td><span className={'table-status '+statusClass}>{status}</span>{paid>0&&<small className="cell-subtitle">Baixado: {money(paid)}</small>}</td>
          <td><div className="table-actions"><button type="button" className="small-action" onClick={()=>{setSettlingId(settlingId===row.id?null:row.id);setSettlementAmount(String(remaining.toFixed(2)));setSettlementDate(isoToday())}} disabled={remaining<=0.01}><Check size={13}/> Baixar</button><button type="button" className="small-action" onClick={()=>edit(row)}><Edit3 size={13}/> Editar</button><button type="button" className="icon-button danger-button" onClick={()=>void remove(row)} title="Excluir"><Trash2 size={13}/></button></div>
            {settlingId===row.id&&<div className="finance-settlement-box">
              <strong>Registrar baixa · Saldo {money(remaining)}</strong>
              <div className="finance-settlement-fields"><label>Data<input type="date" value={settlementDate} onChange={e=>setSettlementDate(e.target.value)}/></label><label>Valor<input type="number" min="0.01" max={remaining} step="0.01" value={settlementAmount||String(remaining.toFixed(2))} onChange={e=>setSettlementAmount(e.target.value)}/></label></div>
              <label>Descrição / comprovante<input value={settlementDescription} onChange={e=>setSettlementDescription(e.target.value)} placeholder="Ex.: PIX, banco, comprovante..."/></label>
              <div className="finance-settlement-actions"><button type="button" className="secondary-button" onClick={()=>{setSettlingId(null);setSettlementAmount('')}}>Cancelar</button><button type="button" className="primary-button" disabled={saving} onClick={()=>void settle(row)}><Check size={14}/> Confirmar baixa</button></div>
              {rowSettlements.length>0&&<div className="finance-settlement-history"><b>Baixas anteriores</b>{rowSettlements.map(item=><div key={item.id}><span>{dateLabel(item.settlement_date)} · {money(Number(item.amount))}</span><button type="button" className="small-action danger-text" onClick={()=>void removeSettlement(item)} disabled={saving}>Desfazer</button></div>)}</div>}
            </div>}
          </td>
        </tr>
      })}</tbody></table></div>}
    </section>
    {message&&<div className="module-message">{message}</div>}
  </div>
}
