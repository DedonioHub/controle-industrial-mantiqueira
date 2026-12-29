import {useTabDraft} from '../lib/usePersistentDraft'
import {PrintReport,period} from './PrintReport'
import {pages,related} from './reportData'
import { useEffect, useMemo, useState } from 'react'
import { Archive, ArrowDownCircle, Building2, Check, CircleDollarSign, Edit3, FileText, Plus, RefreshCw, Save, Search, Trash2, TrendingDown, TrendingUp, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { usePersistentDraft } from '../lib/usePersistentDraft'

const db=supabase as any
const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v||0)
const isoToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const startMonth=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01'}
const dateLabel=(v:string|null|undefined)=>v?new Date(v.slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—'
const errorText=(e:unknown,fallback:string)=>e instanceof Error?e.message:fallback
const groupNames:Record<number,string>={
  1:'Receita Bruta de Vendas',
  2:'Deduções e Impostos sobre Vendas',
  3:'Custo dos Produtos Vendidos (CPV)',
  4:'Despesas Operacionais',
  5:'Resultado Financeiro',
  6:'Investimentos / Não Operacionais',
  7:'Movimentações / Caixa',
  8:'Classificações antigas',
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
type DreOrder={id:string;total_amount:number;payment_method:string;payment_mix:any[]}
type DreData={salesCash:number;salesCredit:number;orderCount:number;entries:DreEntry[];accounts:Account[];cpv:Record<string,number>}

export function FinancePage(){
  const [from,setFrom]=usePersistentDraft('dre-period-from',startMonth())
  const [to,setTo]=usePersistentDraft('dre-period-to',isoToday())
  const [appliedFrom,setAppliedFrom]=usePersistentDraft('dre-period-applied-from',startMonth())
  const [appliedTo,setAppliedTo]=usePersistentDraft('dre-period-applied-to',isoToday())
  const [data,setData]=useState<DreData>({salesCash:0,salesCredit:0,orderCount:0,entries:[],accounts:[],cpv:{'3.01':0,'3.02':0,'3.03':0,'3.04':0,'3.05':0}})
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')

  async function load(){
    if(!appliedFrom||!appliedTo||appliedFrom>appliedTo){setMessage('Informe um período válido.');return}
    setLoading(true);setMessage('')
    const fromTs=new Date(appliedFrom+'T00:00:00-03:00').toISOString()
    const toTs=new Date(appliedTo+'T23:59:59.999-03:00').toISOString()
    const [accountResult,entryResult,invoiceHistoryResult,deliveredHistoryResult,costResult,lossResult]=await Promise.all([
      pages(db.from('chart_accounts').select('*').eq('active',true).order('code')),
      pages(db.from('financial_entries').select('*,chart_accounts(*),financial_suppliers(*)').eq('active',true)
        .gte('competence_date',appliedFrom).lte('competence_date',appliedTo).order('competence_date')),
      pages(db.from('commercial_order_status_history').select('order_id,changed_at')
        .eq('new_status','faturado').order('changed_at')),
      pages(db.from('commercial_order_status_history').select('order_id,changed_at')
        .eq('new_status','entregue').gte('changed_at',fromTs).lte('changed_at',toTs).order('changed_at')),
      pages(db.from('finished_goods_movements')
        .select('movement_date,cpv_301,cpv_302,cpv_303,cpv_304,cpv_305')
        .eq('movement_type','order_out').gte('movement_date',appliedFrom).lte('movement_date',appliedTo)),
      pages(db.from('stock_movements')
        .select('quantity_kg,unit_cost,raw_materials(cpv_account_code)')
        .eq('movement_type','exit').is('production_id',null)
        .gte('movement_date',appliedFrom).lte('movement_date',appliedTo)),
    ])
    const error=accountResult.error||entryResult.error||invoiceHistoryResult.error||deliveredHistoryResult.error||costResult.error||lossResult.error
    if(error){setMessage(error.message);setLoading(false);return}

    // Reconhece a receita no faturamento; pedidos antigos sem histórico de faturamento
    // usam a data de entrega como contingência histórica.
    const invoiceDates=new Map<string,string>()
    const allInvoicedOrderIds=new Set<string>()
    for(const row of invoiceHistoryResult.data||[]){
      allInvoicedOrderIds.add(row.order_id)
      if(Date.parse(row.changed_at)>=Date.parse(fromTs)&&Date.parse(row.changed_at)<=Date.parse(toTs)){
        invoiceDates.set(row.order_id,row.changed_at)
      }
    }
    // Só usa a entrega como fallback quando o pedido legado nunca teve evento faturado.
    for(const row of deliveredHistoryResult.data||[]){
      if(!allInvoicedOrderIds.has(row.order_id)&&!invoiceDates.has(row.order_id)){
        invoiceDates.set(row.order_id,row.changed_at)
      }
    }
    const ids=[...invoiceDates.keys()]
    let orders:DreOrder[]=[]
    if(ids.length){
      const result=await related(ids,batch=>db.from('commercial_orders')
        .select('id,total_amount,payment_method,payment_mix')
        .in('id',batch).in('status',['faturado','a_caminho','entregue']))
      if(result.error){setMessage(result.error.message);setLoading(false);return}
      orders=(result.data||[]) as DreOrder[]
    }

    let salesCash=0
    let salesCredit=0
    const cashMethods=new Set(['pix','dinheiro','cartao_debito'])
    for(const order of orders){
      const total=Number(order.total_amount||0)
      if(order.payment_method==='misto'&&Array.isArray(order.payment_mix)&&order.payment_mix.length){
        let allocated=0
        for(const part of order.payment_mix){
          const amount=Math.max(0,Number(part.amount||0))
          allocated+=amount
          if(cashMethods.has(String(part.method||'')))salesCash+=amount
          else salesCredit+=amount
        }
        if(allocated<total)salesCredit+=total-allocated
      }else if(cashMethods.has(order.payment_method))salesCash+=total
      else salesCredit+=total
    }

    const cpv:Record<string,number>={'3.01':0,'3.02':0,'3.03':0,'3.04':0,'3.05':0}
    for(const movement of costResult.data||[]){
      for(const code of Object.keys(cpv))cpv[code]+=Number((movement as any)['cpv_'+code.replace('.','')]||0)
    }
    // Saídas manuais da matéria-prima classificadas como 3.05 são perdas de produção.
    for(const movement of lossResult.data||[]){
      const material=Array.isArray((movement as any).raw_materials)?(movement as any).raw_materials[0]:(movement as any).raw_materials
      if(material?.cpv_account_code==='3.05'){
        cpv['3.05']+=Number((movement as any).quantity_kg||0)*Number((movement as any).unit_cost||0)
      }
    }
    setData({
      salesCash,salesCredit,orderCount:orders.length,
      entries:(entryResult.data||[]) as DreEntry[],
      accounts:(accountResult.data||[]) as Account[],
      cpv,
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
    })
  },[data])

  const codeAmounts=useMemo(()=>{
    const values=new Map<string,{entrada:number;saida:number}>()
    for(const account of accountRows){
      values.set(account.code,{entrada:account.entrada,saida:account.saida})
    }
    return values
  },[accountRows])
  const netForCode=(code:string)=>{
    const value=codeAmounts.get(code)
    return value?value.entrada-value.saida:0
  }
  const expenseForCode=(code:string)=>-netForCode(code)
  const incomeForCode=(code:string)=>netForCode(code)
  const sumCodes=(codes:string[],read:(code:string)=>number)=>codes.reduce((sum,code)=>sum+read(code),0)

  // 1.01 and 1.02 are derived from orders at invoicing. Do not add sales manually.
  const receita101=data.salesCash
  const receita102=data.salesCredit
  const receita103=incomeForCode('1.03')
  const receitaBruta=receita101+receita102+receita103
  const deducoes=sumCodes(['2.01','2.02','2.03'],expenseForCode)
  const receitaLiquida=receitaBruta-deducoes
  const cpv301=data.cpv['3.01']||0
  const cpv302=data.cpv['3.02']||0
  const cpv303=data.cpv['3.03']||0
  const cpv304=data.cpv['3.04']||0
  const cpv305=data.cpv['3.05']||0
  const cpv=cpv301+cpv302+cpv303+cpv304+cpv305
  const lucroBruto=receitaLiquida-cpv
  const despesasOperacionais=sumCodes(['4.01','4.02','4.03','4.04'],expenseForCode)
  const ebitda=lucroBruto-despesasOperacionais
  const resultadoNaoOperacional=netForCode('6.02')
  const receitasFinanceiras=incomeForCode('5.01')
  const juros=expenseForCode('5.02')
  const desagioBoletos=expenseForCode('5.03')
  const outrasDespesasFinanceiras=expenseForCode('5.04')
  const lucroLiquido=ebitda+resultadoNaoOperacional+receitasFinanceiras-juros-desagioBoletos-outrasDespesasFinanceiras

  const entradaEmprestimos=incomeForCode('7.03')
  const entradaAntecipacaoBoletos=incomeForCode('7.05')
  const amortizacaoEmprestimos=expenseForCode('7.04')
  const investimentosCapex=expenseForCode('6.01')
  const retiradaSocios=expenseForCode('7.02')
  const geracaoCaixa=lucroLiquido+entradaEmprestimos+entradaAntecipacaoBoletos-amortizacaoEmprestimos-investimentosCapex-retiradaSocios

  const accountDescription=(code:string,fallback:string)=>{
    const account=data.accounts.find(item=>item.code===code)
    return account?.description||fallback
  }
  function detailLine(code:string,label:string,value:number,note?:string){
    return <div className="dre-line dre-custom-line" key={code}>
      <span><strong>{code} · {label}</strong><small>{note||accountDescription(code,'Classificação pelo Plano de Contas')}</small></span>
      <strong className={value>=0?'positive':'negative'}>{money(value)}</strong>
    </div>
  }
  function subtotal(label:string,value:number,extra=''){
    return <div className="dre-total-row subtotal" key={label}><span>{label}{extra&&<small>{extra}</small>}</span><strong>{money(value)}</strong></div>
  }

  const statement=<>
        <div className="dre-lines">
          <section className="dre-custom-section">
            <div className="dre-custom-heading"><span>(+) RECEITA BRUTA DE VENDAS</span><small>1.01 + 1.02 + 1.03</small><strong>{money(receitaBruta)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("1.01","Venda de ração à vista",receita101,"Pix, dinheiro e débito — pedidos faturados automaticamente")}
              {detailLine("1.02","Venda de ração a prazo",receita102,"Boleto, crédito e parcelas — valor total reconhecido no faturamento")}
              {detailLine("1.03","Outras receitas operacionais",receita103)}
            </div>
          </section>

          <section className="dre-custom-section">
            <div className="dre-custom-heading"><span>(−) Deduções e Impostos sobre Vendas</span><small>2.01 + 2.02 + 2.03</small><strong className="negative">{money(-deducoes)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("2.01","Impostos sobre vendas",-expenseForCode("2.01"))}
              {detailLine("2.02","Devoluções e descontos concedidos",-expenseForCode("2.02"))}
              {detailLine("2.03","Tarifas de boletos e meios de pagamento",-expenseForCode("2.03"))}
            </div>
          </section>
          {subtotal("(=) RECEITA LÍQUIDA",receitaLiquida)}

          <section className="dre-custom-section">
            <div className="dre-custom-heading"><span>(−) Custo dos Produtos Vendidos — CPV</span><small>3.01 a 3.05</small><strong className="negative">{money(-cpv)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("3.01","Matéria-prima — grãos, farinhas e proteínas",-cpv301,"Custo médio reconhecido quando o produto acabado sai na venda")}
              {detailLine("3.02","Núcleos, vitaminas e aditivos",-cpv302,"Consumo vinculado à produção e reconhecido na saída do produto acabado")}
              {detailLine("3.03","Embalagens e rótulos",-cpv303,"Consumo vinculado à produção e reconhecido na saída do produto acabado")}
              {detailLine("3.04","Frete de compra de insumos (FOB)",-cpv304,"Somente quando incorporado ao custo médio do estoque")}
              {detailLine("3.05","Quebras e perdas de produção",-cpv305,"Perdas vinculadas ao custo dos produtos faturados")}
            </div>
          </section>
          {subtotal("(=) LUCRO BRUTO",lucroBruto,"Margem da ração")}

          <section className="dre-custom-section">
            <div className="dre-custom-heading"><span>(−) Despesas Operacionais</span><small>4.01 + 4.02 + 4.03 + 4.04</small><strong className="negative">{money(-despesasOperacionais)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("4.01","Despesas de produção (indiretas)",-expenseForCode("4.01"))}
              {detailLine("4.02","Despesas comerciais e logística",-expenseForCode("4.02"))}
              {detailLine("4.03","Despesas com pessoal",-expenseForCode("4.03"))}
              {detailLine("4.04","Despesas administrativas",-expenseForCode("4.04"))}
            </div>
          </section>
          {subtotal("(=) LUCRO OPERACIONAL (EBITDA)",ebitda,"Lucro da operação da fábrica")}

          <section className="dre-custom-section">
            <div className="dre-custom-heading"><span>(+) / (−) Receitas e Despesas Não Operacionais</span><small>6.02</small><strong className={resultadoNaoOperacional>=0?'positive':'negative'}>{money(resultadoNaoOperacional)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("6.02","Receitas / despesas não operacionais",resultadoNaoOperacional)}
            </div>
          </section>

          <section className="dre-custom-section">
            <div className="dre-custom-heading"><span>Resultado Financeiro</span><small>5.01 a 5.04</small><strong className={receitasFinanceiras-juros-desagioBoletos-outrasDespesasFinanceiras>=0?'positive':'negative'}>{money(receitasFinanceiras-juros-desagioBoletos-outrasDespesasFinanceiras)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("5.01","Receitas financeiras",receitasFinanceiras)}
              {detailLine("5.02","Juros de empréstimos",-juros)}
              {detailLine("5.03","Taxas / deságio de desconto de boletos",-desagioBoletos,"Custo de antecipar parcelas de 7 dias")}
              {detailLine("5.04","Outras despesas financeiras",-outrasDespesasFinanceiras)}
            </div>
          </section>
          <div className="dre-total-row net"><span>(=) LUCRO LÍQUIDO DO EXERCÍCIO</span><strong>{money(lucroLiquido)}</strong></div>

          <section className="dre-custom-section cash-generation-section">
            <div className="dre-custom-heading"><span>Movimentações de financiamento e investimento</span><small>Não alteram o lucro líquido</small><strong>{money(entradaEmprestimos+entradaAntecipacaoBoletos-amortizacaoEmprestimos-investimentosCapex-retiradaSocios)}</strong></div>
            <div className="dre-section-rows">
              {detailLine("7.03","Entrada de empréstimos",entradaEmprestimos)}
              {detailLine("7.05","Antecipação de boletos — principal",entradaAntecipacaoBoletos)}
              {detailLine("7.04","Amortização de empréstimos — principal",-amortizacaoEmprestimos)}
              {detailLine("6.01","Investimentos / CAPEX",-investimentosCapex)}
              {detailLine("7.02","Aporte / retirada de sócios",-retiradaSocios)}
            </div>
          </section>
          <div className="dre-result-final cash-generation-final"><span>(=) GERAÇÃO DE CAIXA FINAL DO MÊS</span><strong>{money(geracaoCaixa)}</strong></div>
        </div>
        <div className="dre-footnote">As vendas 1.01 (à vista) e 1.02 (a prazo) são apuradas automaticamente na data do faturamento do pedido; não lance essas vendas novamente em Contas. A compra de matéria-prima, aditivos e embalagens permanece no estoque e não vira despesa imediata. O CPV é reconhecido na DRE quando o produto acabado sai do estoque por faturamento, usando o custo médio dos consumos registrados na produção. Fretes de compra devem ser incorporados ao custo médio do estoque. Impostos, devoluções, despesas operacionais, resultado financeiro, receitas/despesas não operacionais, financiamentos e investimentos continuam sendo lançados pelo Plano de Contas.</div>
  </>
  return <div className="finance-module-stack">
    <section className="content-card finance-dre-header">
      <FinancePageTitle overline="DEMONSTRAÇÃO DO RESULTADO" title="DRE — Demonstrativo de Resultado" description="Resultado mensal por competência, com geração de caixa apresentada separadamente." icon={<CircleDollarSign size={22}/>}/>
      <div className="finance-header-controls">
        <PrintReport title="DRE · Resultado do exercício" subtitle={period(appliedFrom,appliedTo)} disabled={loading||!!message||from!==appliedFrom||to!==appliedTo} build={()=><><p>Regime de competência · {data.orderCount} pedido(s) faturado(s)</p>{statement}</>}/>
        <DateFilter from={from} to={to} setFrom={setFrom} setTo={setTo}/>
        <button type="button" className="primary-button" disabled={loading||!from||!to||from>to} onClick={()=>{setAppliedFrom(from);setAppliedTo(to)}}>Aplicar período</button>
        <button type="button" className="secondary-button" disabled={loading} onClick={()=>void load()}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button>
      </div>
      <div className="dre-period-caption">Período: {dateLabel(appliedFrom)} a {dateLabel(appliedTo)} · {data.orderCount} pedido(s) faturado(s)</div>
      <p className="finance-draft-note">O período e os rascunhos desta tela são mantidos automaticamente ao trocar de aba.</p>
    </section>

    {loading?<div className="module-empty">Calculando DRE...</div>:(
      <section className="content-card dre-statement">
        <div className="dre-statement-title"><div><span className="overline">MANTIQUEIRA PET</span><h3>Demonstrativo do Resultado do Exercício</h3><p>Valores em reais · Regime por competência</p></div><strong>{dateLabel(appliedFrom)} — {dateLabel(appliedTo)}</strong></div>
        {statement}
        {message&&<div className="notice">{message}</div>}
      </section>
    )}
    <div className="dre-kpi-grid">
      <article className="metric-card"><div className="metric-heading"><span>Receita Bruta</span><TrendingUp size={17}/></div><div className="metric-value">{money(receitaBruta)}</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Lucro Bruto</span><TrendingDown size={17}/></div><div className="metric-value">{money(lucroBruto)}</div></article>
      <article className="metric-card"><div className="metric-heading"><span>EBITDA</span><CircleDollarSign size={17}/></div><div className="metric-value">{money(ebitda)}</div></article>
      <article className="metric-card"><div className="metric-heading"><span>Geração de Caixa</span><ArrowDownCircle size={17}/></div><div className="metric-value">{money(geracaoCaixa)}</div></article>
    </div>
  </div>
}

export function SuppliersPage(){
  const [rows,setRows]=useState<Supplier[]>([])
  const [form,setForm]=usePersistentDraft<SupplierForm>('supplier-form',emptySupplier())
  const [editingId,setEditingId]=usePersistentDraft<string|null>('supplier-editing-id',null)
  const [search,setSearch]=useTabDraft('SuppliersPage.search','')
  const [from,setFrom]=useTabDraft('SuppliersPage.from','');const [to,setTo]=useTabDraft('SuppliersPage.to','')
  const [showArchived,setShowArchived]=useTabDraft('SuppliersPage.showArchived',false)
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
        <div className="finance-form-actions"><span className="form-hint">Rascunho salvo automaticamente neste navegador. O cadastro pode ser editado ou arquivado sem apagar o histórico financeiro.</span><div>{editingId&&<button type="button" className="secondary-button" onClick={reset}><X size={14}/> Cancelar</button>}<button className="primary-button" disabled={saving}><Save size={15}/>{saving?'Salvando...':editingId?'Salvar alterações':'Cadastrar fornecedor'}</button></div></div>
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
  const [form,setForm]=usePersistentDraft<AccountForm>('chart-account-form',emptyAccount())
  const [editingId,setEditingId]=usePersistentDraft<string|null>('chart-account-editing-id',null)
  const [search,setSearch]=useTabDraft('ChartAccountsPage.search','')
  const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [message,setMessage]=useState('')
  async function load(){
    setLoading(true);const {data,error}=await db.from('chart_accounts').select('*').order('code',{ascending:true})
    if(error)setMessage(error.message);else setRows((data||[]) as Account[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])
  const visible=useMemo(()=>rows.filter(row=>{
    const hay=[row.code,row.name,row.description,groupNames[row.dre_group]].join(' ').toLowerCase()
    return !search||hay.includes(search.toLowerCase())
  }),[rows,search])
  function reset(){setForm(emptyAccount());setEditingId(null)}
  function edit(row:Account){setEditingId(row.id);setForm({code:row.code,name:row.name,dre_group:row.dre_group,direction:row.direction,description:row.description});window.scrollTo({top:0,behavior:'smooth'})}
  function change<K extends keyof AccountForm>(key:K,value:AccountForm[K]){
    setForm(current=>{
      const next={...current,[key]:value}
      if(key==='code'&&typeof value==='string'){
        const code=value.trim()
        const prefix=Number(code.match(/^([1-8])\./)?.[1]||0)
        if(prefix)next.dre_group=prefix
        if(/^([1-8])\.\d{2}$/.test(code)){
          next.direction=['1.01','1.02','1.03','5.01','6.02','7.03','7.05'].includes(code)?'entrada':'saida'
        }
      }
      return next
    })
  }
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault()
    const codeMatch=form.code.trim().match(/^([1-8])\.\d{2}$/)
    if(!codeMatch){setMessage('Use um código no formato 1.01, 3.05 ou 7.04.');return}
    if(Number(codeMatch[1])!==Number(form.dre_group)){setMessage('O primeiro número do código precisa corresponder ao grupo da DRE.');return}
    setSaving(true);setMessage('')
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
        <div className="finance-form-actions"><span className="form-hint">Rascunho salvo automaticamente. Use códigos no padrão 1.01 a 8.99; o grupo é preenchido pelo primeiro número do código.</span><div>{editingId&&<button type="button" className="secondary-button" onClick={reset}><X size={14}/> Cancelar</button>}<button className="primary-button" disabled={saving}><Save size={15}/>{saving?'Salvando...':editingId?'Salvar alterações':'Adicionar conta'}</button></div></div>
      </form>
    </section>
    <section className="content-card finance-list-card">
      <div className="module-card-title"><div><span className="overline">HISTÓRICO</span><h2>Contas do plano</h2><p className="form-hint">Todas as contas, inclusive arquivadas, são exibidas. Use a pesquisa para localizar rapidamente.</p></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/> Atualizar</button></div>
      <div className="finance-toolbar chart-account-toolbar"><div className="finance-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar código, nome ou grupo..."/></div></div>
      {loading?<div className="module-empty">Carregando plano de contas...</div>:visible.length===0?<div className="module-empty">Nenhuma conta encontrada.</div>:<div className="table-scroll chart-account-table-wrap"><table className="module-table chart-account-table"><thead><tr><th>Código</th><th>Conta</th><th>Grupo</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><strong>{row.code}</strong></td><td><strong>{row.name}</strong><small className="cell-subtitle">{row.description}</small></td><td>{row.dre_group} — {groupNames[row.dre_group]}</td><td><span className={row.active?'table-status ok':'table-status warning'}>{row.active?'Ativa':'Arquivada'}</span></td><td><div className="table-actions"><button type="button" className="small-action" onClick={()=>edit(row)}><Edit3 size={13}/> Editar</button>{row.active?<button type="button" className="small-action danger-text" onClick={()=>void remove(row)} disabled={saving}><Trash2 size={13}/> Excluir</button>:<button type="button" className="small-action" onClick={()=>void restore(row)}><Check size={13}/> Reativar</button>}</div></td></tr>)}</tbody></table></div>}
    </section>
    {message&&<div className="module-message">{message}</div>}
  </div>
}

export function FinancialEntriesPage(){
  const [entries,setEntries]=useState<Entry[]>([])
  const [suppliers,setSuppliers]=useState<Supplier[]>([])
  const [accounts,setAccounts]=useState<Account[]>([])
  const [settlements,setSettlements]=useState<Settlement[]>([])
  const [form,setForm]=usePersistentDraft<EntryForm>('financial-entry-form',emptyEntry())
  const [editingId,setEditingId]=usePersistentDraft<string|null>('financial-entry-editing-id',null)
  const [search,setSearch]=useTabDraft('FinancialEntriesPage.search','')
  const [from,setFrom]=useTabDraft('FinancialEntriesPage.from','');const [to,setTo]=useTabDraft('FinancialEntriesPage.to','')
  const [typeFilter,setTypeFilter]=useTabDraft('FinancialEntriesPage.typeFilter','');const [statusFilter,setStatusFilter]=useTabDraft('FinancialEntriesPage.statusFilter','')
  const [showForm,setShowForm]=usePersistentDraft<boolean>('financial-entry-form-open',false)
  const [settlingId,setSettlingId]=usePersistentDraft<string|null>('financial-settlement-entry-id',null)
  const [settlementDate,setSettlementDate]=usePersistentDraft<string>('financial-settlement-date',isoToday())
  const [settlementAmount,setSettlementAmount]=usePersistentDraft<string>('financial-settlement-amount','')
  const [settlementDescription,setSettlementDescription]=usePersistentDraft<string>('financial-settlement-description','')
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
          <label className="span-2">Plano de contas<select value={form.account_id} onChange={e=>change('account_id',e.target.value)} required><option value="">Selecione a classificação</option>{accounts.filter(a=>!['1.01','1.02'].includes(a.code)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name} — {a.dre_group}. {groupNames[a.dre_group]}</option>)}</select></label>
          <label>Fornecedor<select value={form.supplier_id} onChange={e=>change('supplier_id',e.target.value)}><option value="">Sem fornecedor</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.trade_name||s.legal_name}</option>)}</select></label>
          <label className="span-2">Descrição<input value={form.description} onChange={e=>change('description',e.target.value)} placeholder="Ex.: Energia elétrica, aluguel..." required/></label>
          <label>Documento / NF<input value={form.document_number} onChange={e=>change('document_number',e.target.value)}/></label>
          <label>Data de emissão<input type="date" value={form.issue_date} onChange={e=>change('issue_date',e.target.value)} required/></label>
          <label>Competência<input type="date" value={form.competence_date} onChange={e=>change('competence_date',e.target.value)} required/></label>
          <label>Vencimento<input type="date" value={form.due_date} onChange={e=>change('due_date',e.target.value)}/></label>
          <label>Valor (R$)<input type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>change('amount',e.target.value)} required/></label>
          <label className="span-3">Observações<textarea rows={2} value={form.notes} onChange={e=>change('notes',e.target.value)}/></label>
        </div>
        <div className="finance-form-actions"><span className="form-hint">Rascunho salvo automaticamente. Vendas 1.01/1.02 são preenchidas pelos pedidos faturados. Compras de estoque são reconhecidas na DRE somente quando o produto acabado sai na venda.</span><div><button type="button" className="secondary-button" onClick={reset}>Cancelar</button><button className="primary-button" disabled={saving}><Save size={15}/>{saving?'Salvando...':editingId?'Salvar alterações':'Cadastrar conta'}</button></div></div>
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
