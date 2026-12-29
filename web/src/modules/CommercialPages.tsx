import {useTabDraft} from '../lib/usePersistentDraft'
import {pages} from './reportData'
import {Printer} from 'lucide-react'
import {createPortal,flushSync} from 'react-dom'
import BrandLogo from '../BrandLogo'
import './contract.css'
import { useEffect, useMemo, useState } from 'react'
import { Archive, ArrowRight, Building2, Check, ClipboardList, Edit3, Plus, RefreshCw, Save, Search, Trash2, UserRound, Users, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

const db=supabase as any
const money=(value:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value||0)
const number=(value:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(value||0)
const isoToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const dateLabel=(value:string|null|undefined)=>value?new Date(value.slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—'
const dateTimeLabel=(value:string)=>new Date(value).toLocaleString('pt-BR')
const errText=(error:unknown,fallback:string)=>error instanceof Error?error.message:fallback

type Client = {
  id:string;name:string;trade_name:string;document:string;state_registration:string;email:string;phone:string;whatsapp:string
  contact_person:string;postal_code:string;street:string;street_number:string;complement:string;district:string;city:string;state:string
  notes:string;active:boolean;created_at:string;updated_at:string
}
type Seller = {
  id:string;full_name:string;email:string;phone:string;whatsapp:string;document:string
  notes:string;active:boolean;created_at:string;updated_at:string
}
type Product = {id:string;name:string;brand:string;bag_weight_kg:number;sale_price:number;commission_rate:number;active:boolean}
type FinishedStock = {product_id:string;quantity_bags:number}
type OrderItem = {id:string;order_id:string;product_id:string;quantity_bags:number;unit_price:number;line_total?:number;commission_rate:number;products?:Product|null}
type Installment = {id:string;order_id:string;installment_number:number;payment_method:string;due_date:string;amount:number;received_at:string|null;received_by:string|null}
type Order = {
  id:string;contract_code:string;order_number:number;client_id:string;seller_id:string|null;order_date:string;expected_delivery_date:string|null;delivered_at?:string|null
  payment_method:string;payment_installments:number;first_due_date:string|null;payment_details:string;payment_mix:any[]
  status:string;notes:string;total_amount:number;created_at:string;updated_at:string
  items?:OrderItem[]
  installments?:Installment[]
}
type ClientForm=Omit<Client,'id'|'active'|'created_at'|'updated_at'>
type SellerForm=Omit<Seller,'id'|'active'|'created_at'|'updated_at'>
const emptyClient=():ClientForm=>({
  name:'',trade_name:'',document:'',state_registration:'',email:'',phone:'',whatsapp:'',contact_person:'',
  postal_code:'',street:'',street_number:'',complement:'',district:'',city:'',state:'',notes:'',
})
const emptySeller=():SellerForm=>({full_name:'',email:'',phone:'',whatsapp:'',document:'',notes:''})
const statusColumns=[
  {value:'na_fila',label:'Na fila',color:'queue'},
  {value:'producao',label:'Produção',color:'production'},
  {value:'faturado',label:'Faturado',color:'invoiced'},
  {value:'a_caminho',label:'À caminho',color:'shipping'},
]
const paymentLabels:Record<string,string>={boleto:'Boleto',pix:'Pix',dinheiro:'Dinheiro',cartao_debito:'Cartão débito',cartao_credito:'Cartão crédito',misto:'Misto'}
const paymentOptions=[
  {value:'boleto',label:'Boleto'},{value:'pix',label:'Pix'},{value:'dinheiro',label:'Dinheiro'},
  {value:'cartao_debito',label:'Cartão débito'},{value:'cartao_credito',label:'Cartão crédito'},{value:'misto',label:'Misto'},
]

function PageTitle({overline,title,description,icon}:{overline:string;title:string;description:string;icon:React.ReactNode}) {
  return <div className="commercial-page-title"><div><span className="overline">{overline}</span><h2>{title}</h2><p>{description}</p></div><div className="commercial-page-icon">{icon}</div></div>
}
function FilterBar({children}:{children:React.ReactNode}) {return <div className="commercial-filter-bar">{children}</div>}

export function ClientsPage() {
  const [clients,setClients]=useState<Client[]>([])
  const [form,setForm]=useTabDraft<ClientForm>('ClientsPage.form',emptyClient())
  const [editingId,setEditingId]=useTabDraft<string|null>('ClientsPage.editingId',null)
  const [search,setSearch]=useTabDraft('ClientsPage.search','')
  const [showArchived,setShowArchived]=useTabDraft('ClientsPage.showArchived',false)
  const [fromDate,setFromDate]=useTabDraft('ClientsPage.fromDate','')
  const [toDate,setToDate]=useTabDraft('ClientsPage.toDate','')
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')

  async function load() {
    setLoading(true)
    const {data,error}=await db.from('clients').select('*').order('created_at',{ascending:false})
    if(error)setMessage(error.message)
    else setClients((data||[]) as Client[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])
  const visible=useMemo(()=>clients.filter(item=>{
    const hay=[item.name,item.trade_name,item.document,item.phone,item.email,item.city].join(' ').toLowerCase()
    const created=item.created_at.slice(0,10)
    return (showArchived||item.active)&&(!search||hay.includes(search.toLowerCase()))&&(!fromDate||created>=fromDate)&&(!toDate||created<=toDate)
  }),[clients,showArchived,search,fromDate,toDate])

  function edit(item:Client) {
    const {id,active,created_at,updated_at,...values}=item
    setEditingId(id);setForm(values);window.scrollTo({top:0,behavior:'smooth'})
  }
  function reset() {setEditingId(null);setForm(emptyClient())}
  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setSaving(true);setMessage('')
    try {
      const result=editingId
        ? await db.from('clients').update(form).eq('id',editingId)
        : await db.from('clients').insert(form)
      if(result.error)throw result.error
      setMessage(editingId?'Cliente atualizado.':'Cliente cadastrado.')
      reset();await load()
    } catch(error) {setMessage(errText(error,'Não foi possível salvar o cliente.'))}
    finally {setSaving(false)}
  }
  async function remove(item:Client) {
    if(!window.confirm('Excluir/arquivar o cliente '+item.name+'? Pedidos relacionados serão preservados.'))return
    setSaving(true);setMessage('')
    try {
      const {data,error}=await db.rpc('delete_client',{p_client_id:item.id})
      if(error)throw error
      setMessage(data==='archived'?'Cliente arquivado porque possui pedidos vinculados.':'Cliente excluído.')
      if(editingId===item.id)reset()
      await load()
    } catch(error) {setMessage(errText(error,'Não foi possível excluir o cliente.'))}
    finally {setSaving(false)}
  }
  async function restore(item:Client) {
    setSaving(true)
    const {error}=await db.from('clients').update({active:true}).eq('id',item.id)
    if(error)setMessage(error.message);else {setMessage('Cliente reativado.');await load()}
    setSaving(false)
  }
  const change=(key:keyof ClientForm,value:string)=>setForm(current=>({...current,[key]:value}))

  return <div className="commercial-stack">
    <section className="content-card commercial-card">
      <PageTitle overline={editingId?'EDIÇÃO DE CLIENTE':'CADASTRO COMERCIAL'} title={editingId?'Editar cliente':'Cadastro de clientes'} description="Mantenha os dados comerciais e de entrega de cada cliente." icon={<Building2 size={22}/>}/>
      <form className="commercial-form" onSubmit={save}>
        <div className="commercial-form-grid">
          <label className="span-2">Razão social / Nome completo<input value={form.name} onChange={e=>change('name',e.target.value)} required placeholder="Nome do cliente"/></label>
          <label className="span-2">Nome fantasia<input value={form.trade_name} onChange={e=>change('trade_name',e.target.value)} placeholder="Nome comercial"/></label>
          <label>CPF / CNPJ<input value={form.document} onChange={e=>change('document',e.target.value)} placeholder="Documento"/></label>
          <label>Inscrição estadual<input value={form.state_registration} onChange={e=>change('state_registration',e.target.value)} /></label>
          <label>E-mail<input type="email" value={form.email} onChange={e=>change('email',e.target.value)}/></label>
          <label>Telefone<input value={form.phone} onChange={e=>change('phone',e.target.value)} placeholder="(XX) XXXXX-XXXX"/></label>
          <label>WhatsApp<input value={form.whatsapp} onChange={e=>change('whatsapp',e.target.value)}/></label>
          <label>Contato responsável<input value={form.contact_person} onChange={e=>change('contact_person',e.target.value)}/></label>
          <label>CEP<input value={form.postal_code} onChange={e=>change('postal_code',e.target.value)}/></label>
          <label className="span-2">Logradouro<input value={form.street} onChange={e=>change('street',e.target.value)}/></label>
          <label>Número<input value={form.street_number} onChange={e=>change('street_number',e.target.value)}/></label>
          <label>Complemento<input value={form.complement} onChange={e=>change('complement',e.target.value)}/></label>
          <label>Bairro<input value={form.district} onChange={e=>change('district',e.target.value)}/></label>
          <label>Cidade<input value={form.city} onChange={e=>change('city',e.target.value)}/></label>
          <label>UF<input maxLength={2} value={form.state} onChange={e=>change('state',e.target.value.toUpperCase())}/></label>
          <label className="span-3">Observações<textarea rows={2} value={form.notes} onChange={e=>change('notes',e.target.value)}/></label>
        </div>
        <div className="commercial-actions"><span className="form-hint">Os pedidos guardarão o vínculo com o cliente e a data da operação.</span><div>{editingId&&<button type="button" className="secondary-button" onClick={reset}><X size={15}/> Cancelar</button>}<button className="primary-button" disabled={saving}><Save size={16}/>{saving?'Salvando...':editingId?'Salvar alterações':'Cadastrar cliente'}</button></div></div>
      </form>
    </section>

    <section className="content-card commercial-card">
      <div className="module-card-title"><div><span className="overline">CARTEIRA DE CLIENTES</span><h2>Clientes cadastrados</h2></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      <FilterBar>
        <div className="commercial-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar nome, documento, cidade..."/></div>
        <label>Cadastro de <input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label>
        <label>Até <input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label>
        <button type="button" className="secondary-button" onClick={()=>setShowArchived(value=>!value)}><Archive size={14}/>{showArchived?'Ocultar arquivados':'Mostrar arquivados'}</button>
      </FilterBar>
      {loading?<div className="module-empty">Carregando clientes...</div>:visible.length===0?<div className="module-empty"><Users size={22}/><strong>Nenhum cliente encontrado.</strong></div>:<div className="table-scroll"><table className="module-table commercial-table"><thead><tr><th>Cadastro</th><th>Cliente</th><th>Documento</th><th>Contato</th><th>Cidade / UF</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
        {visible.map(item=><tr key={item.id}><td>{dateLabel(item.created_at)}</td><td><strong>{item.name}</strong><small className="cell-subtitle">{item.trade_name}</small></td><td>{item.document||'—'}</td><td>{item.phone||item.whatsapp||'—'}<small className="cell-subtitle">{item.email}</small></td><td>{item.city?item.city+' / '+item.state:'—'}</td><td><span className={item.active?'table-status ok':'table-status warning'}>{item.active?'Ativo':'Arquivado'}</span></td><td><div className="table-actions"><button type="button" className="small-action" onClick={()=>edit(item)}><Edit3 size={14}/> Editar</button>{item.active?<button type="button" className="small-action danger-text" onClick={()=>void remove(item)} disabled={saving}><Trash2 size={14}/> Excluir</button>:<button type="button" className="small-action" onClick={()=>void restore(item)} disabled={saving}><Check size={14}/> Reativar</button>}</div></td></tr>)}
      </tbody></table></div>}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}

export function SellersPage() {
  const [sellers,setSellers]=useState<Seller[]>([])
  const [form,setForm]=useTabDraft<SellerForm>('SellersPage.form',emptySeller())
  const [editingId,setEditingId]=useTabDraft<string|null>('SellersPage.editingId',null)
  const [search,setSearch]=useTabDraft('SellersPage.search','')
  const [showArchived,setShowArchived]=useTabDraft('SellersPage.showArchived',false)
  const [fromDate,setFromDate]=useTabDraft('SellersPage.fromDate','')
  const [toDate,setToDate]=useTabDraft('SellersPage.toDate','')
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')

  async function load() {
    setLoading(true)
    const {data,error}=await db.from('sellers').select('*').order('created_at',{ascending:false})
    if(error)setMessage(error.message);else setSellers((data||[]) as Seller[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])
  const visible=useMemo(()=>sellers.filter(item=>{
    const hay=[item.full_name,item.document,item.phone,item.email].join(' ').toLowerCase()
    const created=item.created_at.slice(0,10)
    return (showArchived||item.active)&&(!search||hay.includes(search.toLowerCase()))&&(!fromDate||created>=fromDate)&&(!toDate||created<=toDate)
  }),[sellers,showArchived,search,fromDate,toDate])

  function reset(){setEditingId(null);setForm(emptySeller())}
  function edit(item:Seller){const {id,active,created_at,updated_at,...values}=item;setEditingId(id);setForm(values);window.scrollTo({top:0,behavior:'smooth'})}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setMessage('')
    try {
      const result=editingId?await db.from('sellers').update(form).eq('id',editingId):await db.from('sellers').insert(form)
      if(result.error)throw result.error
      setMessage(editingId?'Vendedor atualizado.':'Vendedor cadastrado.')
      reset();await load()
    } catch(error){setMessage(errText(error,'Não foi possível salvar o vendedor.'))}
    finally{setSaving(false)}
  }
  async function remove(item:Seller){
    if(!window.confirm('Excluir/arquivar o vendedor '+item.full_name+'? Pedidos relacionados serão preservados.'))return
    setSaving(true)
    try {
      const {data,error}=await db.rpc('delete_seller',{p_seller_id:item.id})
      if(error)throw error
      setMessage(data==='archived'?'Vendedor arquivado porque possui pedidos vinculados.':'Vendedor excluído.')
      if(editingId===item.id)reset()
      await load()
    } catch(error){setMessage(errText(error,'Não foi possível excluir o vendedor.'))}
    finally{setSaving(false)}
  }
  async function restore(item:Seller){
    setSaving(true);const {error}=await db.from('sellers').update({active:true}).eq('id',item.id)
    if(error)setMessage(error.message);else{setMessage('Vendedor reativado.');await load()}
    setSaving(false)
  }
  const change=(key:keyof SellerForm,value:string|number)=>setForm(current=>({...current,[key]:value}))

  return <div className="commercial-stack">
    <section className="content-card commercial-card">
      <PageTitle overline={editingId?'EDIÇÃO DE VENDEDOR':'CADASTRO COMERCIAL'} title={editingId?'Editar vendedor':'Cadastro de vendedores'} description="Cadastre a equipe comercial e vincule cada pedido ao responsável pela venda." icon={<UserRound size={22}/>}/>
      <form className="commercial-form" onSubmit={save}>
        <div className="commercial-form-grid">
          <label className="span-2">Nome completo<input value={form.full_name} onChange={e=>change('full_name',e.target.value)} required/></label>
          <label>CPF<input value={form.document} onChange={e=>change('document',e.target.value)}/></label>
          <label>E-mail<input type="email" value={form.email} onChange={e=>change('email',e.target.value)}/></label>
          <label>Telefone<input value={form.phone} onChange={e=>change('phone',e.target.value)}/></label>
          <label>WhatsApp<input value={form.whatsapp} onChange={e=>change('whatsapp',e.target.value)}/></label>
          
          <label className="span-3">Observações<textarea rows={2} value={form.notes} onChange={e=>change('notes',e.target.value)}/></label>
        </div>
        <div className="commercial-actions"><span className="form-hint">O vendedor ficará disponível para seleção nos novos pedidos.</span><div>{editingId&&<button type="button" className="secondary-button" onClick={reset}><X size={15}/> Cancelar</button>}<button className="primary-button" disabled={saving}><Save size={16}/>{saving?'Salvando...':editingId?'Salvar alterações':'Cadastrar vendedor'}</button></div></div>
      </form>
    </section>
    <section className="content-card commercial-card">
      <div className="module-card-title"><div><span className="overline">EQUIPE DE VENDAS</span><h2>Vendedores cadastrados</h2></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      <FilterBar>
        <div className="commercial-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar vendedor, documento, contato..."/></div>
        <label>Cadastro de <input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label>
        <label>Até <input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label>
        <button type="button" className="secondary-button" onClick={()=>setShowArchived(value=>!value)}><Archive size={14}/>{showArchived?'Ocultar arquivados':'Mostrar arquivados'}</button>
      </FilterBar>
      {loading?<div className="module-empty">Carregando vendedores...</div>:visible.length===0?<div className="module-empty"><Users size={22}/><strong>Nenhum vendedor encontrado.</strong></div>:<div className="table-scroll"><table className="module-table commercial-table"><thead><tr><th>Cadastro</th><th>Vendedor</th><th>Documento</th><th>Contato</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
        {visible.map(item=><tr key={item.id}><td>{dateLabel(item.created_at)}</td><td><strong>{item.full_name}</strong></td><td>{item.document||'—'}</td><td>{item.phone||item.whatsapp||'—'}<small className="cell-subtitle">{item.email}</small></td><td><span className={item.active?'table-status ok':'table-status warning'}>{item.active?'Ativo':'Arquivado'}</span></td><td><div className="table-actions"><button type="button" className="small-action" onClick={()=>edit(item)}><Edit3 size={14}/> Editar</button>{item.active?<button type="button" className="small-action danger-text" onClick={()=>void remove(item)} disabled={saving}><Trash2 size={14}/> Excluir</button>:<button type="button" className="small-action" onClick={()=>void restore(item)} disabled={saving}><Check size={14}/> Reativar</button>}</div></td></tr>)}
      </tbody></table></div>}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}

type ItemDraft={product_id:string;quantity_bags:string;unit_price:string}
type MixDraft={method:string;amount:string;installments:string;due_date:string;interval_days:string;installment_dates:string[]}
const blankItem=():ItemDraft=>({product_id:'',quantity_bags:'',unit_price:''})
const blankMix=():MixDraft=>({method:'pix',amount:'',installments:'1',due_date:isoToday(),interval_days:'30',installment_dates:[isoToday()]})
function addDaysISO(value:string,days:number){const d=new Date(value+'T12:00:00');d.setDate(d.getDate()+days);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function makeDueDates(count:number,first:string,interval:number){return Array.from({length:Math.max(1,Math.min(60,count||1))},(_,index)=>addDaysISO(first||isoToday(),index*Math.max(1,interval||30)))}
function moneyRound(value:number){return Math.round((value+Number.EPSILON)*100)/100}
function splitInstallments(total:number,count:number){const base=moneyRound(total/Math.max(1,count));return Array.from({length:Math.max(1,count)},(_,index)=>index===count-1?moneyRound(total-base*(count-1)):base)}
function OrderPrint({order,clients,sellers,products}:{order:Order;clients:Client[];sellers:Seller[];products:Product[]}){
  const c=clients.find(r=>r.id===order.client_id)
  const seller=sellers.find(r=>r.id===order.seller_id)
  const join=(...fields:(string|undefined)[])=>fields.filter(Boolean).join(' · ')||'—'
  const code=order.contract_code
  const [printing,setPrinting]=useState(false)
  const print=async()=>{
    const previous=document.title
    try{
      flushSync(()=>setPrinting(true))
      const sheet=document.getElementById('mp-contract')!
      await Promise.all(Array.from(sheet.querySelectorAll('img'),img=>img.decode()))
      await document.fonts.ready
      const box=sheet.querySelector<HTMLElement>('.contract-space')!
      const contents=sheet.querySelectorAll<HTMLElement>('.contract-data')
      const factor=Math.min(1,(box.clientHeight-4)/contents[0].scrollHeight)
      if(factor<0.68)throw new Error('Conteúdo extenso demais para duas vias legíveis. Revise as observações ou divida os itens antes de imprimir.')
      contents.forEach(el=>{el.style.transform='scaleY('+factor+')'})
      document.title='Contrato de venda - '+code
      window.print()
    }catch(e){alert(e instanceof Error?e.message:'Falha ao imprimir contrato.')}
    finally{setPrinting(false);document.title=previous}
  }
  const copy=<article className="contract-copy">
    <header><BrandLogo/><div><strong>INDÚSTRIA NUTRIÇÃO ANIMAL MOREIRA LTDA</strong><br/>
      CNPJ 57.650.209/0001-18 · IE 005014939.00-84<br/>
      José Olímpio Pereira, 56 · Malvinas · Maria da Fé/MG · CEP 37517-000<br/>
      (35) 99198-9915 · (35) 99969-3518 · mantiqueirapetfood@gmail.com</div>
    </header>
    <div className="contract-title"><strong>CONTRATO DE VENDA</strong><span>{dateLabel(order.order_date)}</span><b>{code}</b></div>
    <div className="contract-space"><div className="contract-data">
      <div><b>Comprador</b> {join(c?.name,c?.trade_name)} · CPF/CNPJ {c?.document||'—'} · IE {c?.state_registration||'—'}</div>
      <div><b>Endereço</b> {join(c?.street,c?.street_number,c?.complement,c?.district,c?.city,c?.state,c?.postal_code)}</div>
      <div><b>Contato</b> {join(c?.contact_person,c?.phone,c?.whatsapp,c?.email)}</div>
      <div><b>Vendedor</b> {seller?.full_name||'—'} · Entrega prevista {dateLabel(order.expected_delivery_date)}</div>
      <table><thead><tr><th>Produto</th><th>Kg/saco</th><th>Sacos</th><th>Unitário</th><th>Subtotal</th></tr></thead>
      <tbody>{order.items?.map(r=>{
        const p=products.find(item=>item.id===r.product_id)
        return <tr key={r.id}><td>{join(p?.brand,p?.name)}</td><td>{p?Number(p.bag_weight_kg).toLocaleString('pt-BR'):'—'}</td><td>{r.quantity_bags}</td><td>{money(r.unit_price)}</td><td>{money(r.line_total??r.quantity_bags*r.unit_price)}</td></tr>
      })}</tbody></table>
      <div className="contract-total"><b>Pagamento · {paymentLabels[order.payment_method]||order.payment_method}</b><strong>Total {money(order.total_amount)}</strong></div>
      {order.installments?.length?<div className="contract-pay">{order.installments.map(r=><span key={r.id}>{r.installment_number} · {order.payment_method==='misto'&&(paymentLabels[r.payment_method]||r.payment_method)+' '}{dateLabel(r.due_date)} · {money(r.amount)}</span>)}</div>:
        <div>{order.payment_installments||1} parcela(s) · Primeiro vencimento {dateLabel(order.first_due_date)} {order.payment_mix?.map(r=>(paymentLabels[r.method]||r.method)+' '+money(r.amount)).join(' · ')}</div>}
      {order.payment_details&&<div>{order.payment_details}</div>}
      {order.notes&&<div>Observações · {order.notes}</div>}
    </div></div>
    <footer><div>Recebi os produtos discriminados acima em ____/____/________.</div>
      <section><span>Nome e documento do recebedor</span><span>Assinatura do recebedor</span></section></footer>
  </article>
  return <><button type="button" disabled={!code||printing} className="small-action" aria-label={'Imprimir ou salvar contrato '+code} onClick={print}><Printer size={14}/> PDF</button>
    {printing&&createPortal(<div id="mp-contract">{copy}{copy}</div>,document.body)}</>
}

function OrderCard({order,clients,sellers,products,onStatus,onEdit,onDelete,busy,draggable=true,onDragStart}:{order:Order;clients:Client[];sellers:Seller[];products:Product[];onStatus:(order:Order,status:string)=>void;onEdit:(order:Order)=>void;onDelete:(order:Order)=>void;busy:boolean;draggable?:boolean;onDragStart?:(id:string)=>void}) {
  const client=clients.find(item=>item.id===order.client_id)
  const seller=sellers.find(item=>item.id===order.seller_id)
  const [nextStatus,setNextStatus]=useState(order.status)
  useEffect(()=>setNextStatus(order.status),[order.status])
  return <article className="order-card" draggable={draggable} onDragStart={()=>onDragStart?.(order.id)}>
    <div className="order-card-top"><strong>{order.contract_code} · #{String(order.order_number).padStart(5,'0')}</strong><span>{dateLabel(order.order_date)}</span></div>
    <div className="order-card-customer"><strong>{client?.trade_name||client?.name||'Cliente'}</strong><small>{client?.city?client.city+' / '+client.state:client?.phone||''}</small></div>
    <div className="order-card-lines">{(order.items||[]).map(item=>{
      const product=products.find(row=>row.id===item.product_id)
      return <div key={item.id}><span>{number(item.quantity_bags)} × {product?.name||'Produto'}</span><b>{money(Number(item.line_total??item.quantity_bags*item.unit_price))}</b></div>
    })}</div>
    <div className="order-card-meta"><span><UserRound size={12}/> {seller?.full_name||'Sem vendedor'}</span><span>{paymentLabels[order.payment_method]||order.payment_method}</span></div>
    <div className="order-card-bottom"><strong>{money(Number(order.total_amount))}</strong><div className="table-actions"><OrderPrint order={order} clients={clients} sellers={sellers} products={products}/><button type="button" className="small-action" onClick={()=>onEdit(order)}><Edit3 size={13}/> Editar</button><button type="button" className="icon-button danger-button" onClick={()=>onDelete(order)} disabled={busy} title="Excluir pedido"><Trash2 size={14}/></button></div></div>
    <div className="order-card-advance">
      <select value={nextStatus} onChange={e=>setNextStatus(e.target.value)} aria-label="Etapa do pedido">
        {statusColumns.map(status=><option key={status.value} value={status.value}>{status.label}</option>)}
        <option value="entregue">Entregue</option>
      </select>
      <button type="button" title="Atualizar etapa" onClick={()=>onStatus(order,nextStatus)} disabled={busy||nextStatus===order.status}><ArrowRight size={14}/></button>
    </div>
    {order.expected_delivery_date&&<small className="order-due-date">Previsão de entrega: {dateLabel(order.expected_delivery_date)}</small>}
  </article>
}

export function OrdersPage() {
  const [orders,setOrders]=useState<Order[]>([])
  const [clients,setClients]=useState<Client[]>([])
  const [sellers,setSellers]=useState<Seller[]>([])
  const [products,setProducts]=useState<Product[]>([])
  const [finishedStock,setFinishedStock]=useState<FinishedStock[]>([])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [view,setView]=useTabDraft<'board'|'history'>('OrdersPage.view','board')
  const [showForm,setShowForm]=useTabDraft('OrdersPage.showForm',false)
  const [editingId,setEditingId]=useTabDraft<string|null>('OrdersPage.editingId',null)
  const [search,setSearch]=useTabDraft('OrdersPage.search','')
  const [sellerFilter,setSellerFilter]=useTabDraft('OrdersPage.sellerFilter','')
  const [fromDate,setFromDate]=useTabDraft('OrdersPage.fromDate','')
  const [toDate,setToDate]=useTabDraft('OrdersPage.toDate','')
  const [historyFrom,setHistoryFrom]=useTabDraft('OrdersPage.historyFrom','')
  const [historyTo,setHistoryTo]=useTabDraft('OrdersPage.historyTo',isoToday())
  const [draggedId,setDraggedId]=useState<string|null>(null)

  const [clientId,setClientId]=useTabDraft('OrdersPage.clientId','')
  const [sellerId,setSellerId]=useTabDraft('OrdersPage.sellerId','')
  const [orderDate,setOrderDate]=useTabDraft('OrdersPage.orderDate',isoToday())
  const [expectedDate,setExpectedDate]=useTabDraft('OrdersPage.expectedDate','')
  const [paymentMethod,setPaymentMethod]=useTabDraft('OrdersPage.paymentMethod','boleto')
  const [installments,setInstallments]=useTabDraft('OrdersPage.installments','1')
  const [firstDueDate,setFirstDueDate]=useTabDraft('OrdersPage.firstDueDate',isoToday())
  const [intervalDays,setIntervalDays]=useTabDraft('OrdersPage.intervalDays','30')
  const [dueDates,setDueDates]=useTabDraft<string[]>('OrdersPage.dueDates',[isoToday()])
  const [paymentDetails,setPaymentDetails]=useTabDraft('OrdersPage.paymentDetails','')
  const [mix,setMix]=useTabDraft<MixDraft[]>('OrdersPage.mix',[blankMix()])
  const [notes,setNotes]=useTabDraft('OrdersPage.notes','')
  const [items,setItems]=useTabDraft<ItemDraft[]>('OrdersPage.items',[blankItem()])

  async function load() {
    setLoading(true)
    const [orderResult,clientResult,sellerResult,productResult,stockResult,itemResult,statusHistoryResult,installmentResult]=await Promise.all([
      pages(db.from('commercial_orders').select('*').order('order_date',{ascending:false}).order('created_at',{ascending:false})),
      pages(db.from('clients').select('*').order('name')),
      pages(db.from('sellers').select('*').order('full_name')),
      pages(db.from('products').select('*').order('name')),
      pages(db.from('finished_goods_stock').select('product_id,quantity_bags'),'product_id'),
      pages(db.from('commercial_order_items').select('*')),
      pages(db.from('commercial_order_status_history').select('order_id,new_status,changed_at').eq('new_status','entregue')),
      pages(db.from('commercial_order_installments').select('*').order('installment_number')),
    ])
    const error=orderResult.error||clientResult.error||sellerResult.error||productResult.error||stockResult.error||itemResult.error||statusHistoryResult.error||installmentResult.error
    if(error)setMessage(error.message)
    else {
      const itemsByOrder=new Map<string,OrderItem[]>()
      for(const item of itemResult.data||[]) {
        const list=itemsByOrder.get(item.order_id)||[]
        list.push(item as OrderItem);itemsByOrder.set(item.order_id,list)
      }
      const installmentsByOrder=new Map<string,Installment[]>()
      for(const installment of installmentResult.data||[]){const list=installmentsByOrder.get(installment.order_id)||[];list.push(installment as Installment);installmentsByOrder.set(installment.order_id,list)}
      const deliveredAtByOrder=new Map<string,string>()
      for(const history of statusHistoryResult.data||[])deliveredAtByOrder.set(history.order_id,history.changed_at)
      setOrders((orderResult.data||[]).map((row:Order)=>({...row,delivered_at:deliveredAtByOrder.get(row.id)||null,items:itemsByOrder.get(row.id)||[],installments:installmentsByOrder.get(row.id)||[]})))
      setClients(clientResult.data||[]);setSellers(sellerResult.data||[]);setProducts(productResult.data||[]);setFinishedStock(stockResult.data||[])
      setMessage('')
    }
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  function resetForm() {
    setEditingId(null);setClientId('');setSellerId('');setOrderDate(isoToday());setExpectedDate('')
    setPaymentMethod('boleto');setInstallments('1');setFirstDueDate(isoToday());setIntervalDays('30');setDueDates([isoToday()]);setPaymentDetails('')
    setMix([blankMix()]);setNotes('');setItems([blankItem()]);setShowForm(false)
  }
  function startNew() {if(showForm&&!window.confirm('Descartar o rascunho atual e iniciar outro pedido?'))return;resetForm();setShowForm(true);window.scrollTo({top:0,behavior:'smooth'})}
  function editOrder(order:Order) {
    if(showForm&&!window.confirm('Descartar o rascunho atual para editar este pedido?'))return
    setEditingId(order.id);setClientId(order.client_id);setSellerId(order.seller_id||'')
    setOrderDate(order.order_date);setExpectedDate(order.expected_delivery_date||'')
    setPaymentMethod(order.payment_method);setInstallments(String(order.payment_installments||1))
    const orderedInstallments=[...(order.installments||[])].sort((a,b)=>a.installment_number-b.installment_number)
    const due=orderedInstallments.map(item=>item.due_date)
    setFirstDueDate(order.first_due_date||due[0]||isoToday());setDueDates(due.length?due:makeDueDates(order.payment_installments||1,order.first_due_date||isoToday(),30));setIntervalDays('30');setPaymentDetails(order.payment_details||'')
    setMix(Array.isArray(order.payment_mix)&&order.payment_mix.length?order.payment_mix.map((item:any)=>({method:item.method||'pix',amount:String(item.amount??''),installments:String(item.installments||1),due_date:item.due_date||isoToday(),interval_days:String(item.interval_days||30),installment_dates:Array.isArray(item.installment_dates)&&item.installment_dates.length?item.installment_dates:makeDueDates(Number(item.installments)||1,item.due_date||isoToday(),Number(item.interval_days)||30)})):[blankMix()])
    setNotes(order.notes||'')
    setItems((order.items||[]).map(item=>({product_id:item.product_id,quantity_bags:String(item.quantity_bags),unit_price:String(item.unit_price)})))
    setShowForm(true);setView('board');window.scrollTo({top:0,behavior:'smooth'})
  }
  function setItem(index:number,key:keyof ItemDraft,value:string) {
    setItems(current=>current.map((item,i)=>i===index?{...item,[key]:value}:item))
  }
  function updateMix(index:number,key:keyof MixDraft,value:string){
    setMix(current=>current.map((item,i)=>{
      if(i!==index)return item
      const next={...item,[key]:value}
      if(key==='installments')next.installment_dates=makeDueDates(Number(value)||1,item.due_date,Number(item.interval_days)||30)
      if(key==='due_date')next.installment_dates=makeDueDates(Number(item.installments)||1,value,Number(item.interval_days)||30)
      if(key==='interval_days')next.installment_dates=makeDueDates(Number(item.installments)||1,item.due_date,Number(value)||30)
      return next
    }))
  }
  function changeDirectSchedule(key:'count'|'first'|'interval',value:string){
    if(key==='count')setInstallments(value)
    if(key==='first')setFirstDueDate(value)
    if(key==='interval')setIntervalDays(value)
    const count=key==='count'?Number(value):Number(installments)
    const first=key==='first'?value:firstDueDate
    const interval=key==='interval'?Number(value):Number(intervalDays)
    setDueDates(makeDueDates(count,first,interval))
  }
  function changeProduct(index:number,value:string) {
    const product=products.find(item=>item.id===value)
    setItems(current=>current.map((item,i)=>i===index?{...item,product_id:value,unit_price:product?String(product.sale_price):item.unit_price}:item))
  }
  const stockFor=(id:string)=>Number(finishedStock.find(item=>item.product_id===id)?.quantity_bags||0)
  const orderTotal=items.reduce((sum,item)=>sum+(Number(item.quantity_bags)||0)*(Number(item.unit_price)||0),0)
  const filteredOrders=orders.filter(order=>{
    if(order.status==='entregue')return false
    const client=clients.find(item=>item.id===order.client_id)
    const itemNames=(order.items||[]).map(row=>products.find(p=>p.id===row.product_id)?.name||'').join(' ')
    const hay=[order.contract_code,String(order.order_number),client?.name||'',client?.trade_name||'',itemNames].join(' ').toLowerCase()
    return (!search||hay.includes(search.toLowerCase()))&&(!sellerFilter||order.seller_id===sellerFilter)&&(!fromDate||order.order_date>=fromDate)&&(!toDate||order.order_date<=toDate)
  })
  const deliveredOrders=orders.filter(order=>order.status==='entregue'&&(!search||(
    [order.contract_code,String(order.order_number),clients.find(item=>item.id===order.client_id)?.name||'',(order.items||[]).map(row=>products.find(p=>p.id===row.product_id)?.name||'').join(' ')].join(' ').toLowerCase().includes(search.toLowerCase())
  ))&&(!sellerFilter||order.seller_id===sellerFilter)&&(!historyFrom||order.order_date>=historyFrom)&&(!historyTo||order.order_date<=historyTo))
  const totalActive=filteredOrders.reduce((sum,order)=>sum+Number(order.total_amount),0)

  function validatePayment() {
    if(paymentMethod==='boleto'||paymentMethod==='cartao_debito'||paymentMethod==='cartao_credito') {
      if(!firstDueDate)return 'Informe a data de vencimento da primeira parcela.'
      if(Number(installments)<1)return 'Informe o número de parcelas.'
    }
    if(paymentMethod==='misto') {
      if(!mix.length||mix.some(item=>!item.method||Number(item.amount)<=0))return 'Preencha as formas e valores do pagamento misto.'
      const needsDate=mix.some(item=>['boleto','cartao_debito','cartao_credito'].includes(item.method))
      if(needsDate&&mix.some(item=>['boleto','cartao_debito','cartao_credito'].includes(item.method)&&(!item.due_date||Number(item.installments)<1)))return 'Informe parcelas e vencimento para cada parte em boleto/cartão.'
      const paid=mix.reduce((sum,item)=>sum+Number(item.amount||0),0)
      if(Math.abs(paid-orderTotal)>0.01)return 'A soma do pagamento misto deve ser igual ao total do pedido ('+money(orderTotal)+').'
    }
    return ''
  }
  async function saveOrder(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!clientId){setMessage('Selecione um cliente.');return}
    const validItems=items.filter(item=>item.product_id&&Number(item.quantity_bags)>0&&Number(item.unit_price)>=0)
    if(!validItems.length){setMessage('Inclua ao menos um produto e uma quantidade válida.');return}
    if(validItems.length!==items.length){setMessage('Complete ou remova as linhas de produto vazias.');return}
    const validation=validatePayment()
    if(validation){setMessage(validation);return}
    setSaving(true);setMessage('')
    try {
      const {error}=await db.rpc('save_commercial_order_v2',{
        p_order_id:editingId,
        p_client_id:clientId,
        p_seller_id:sellerId||null,
        p_order_date:orderDate,
        p_expected_delivery_date:expectedDate||null,
        p_payment_method:paymentMethod,
        p_payment_installments:['boleto','cartao_debito','cartao_credito'].includes(paymentMethod)?Number(installments):1,
        p_first_due_date:['boleto','cartao_debito','cartao_credito'].includes(paymentMethod)?firstDueDate||null:null,
        p_payment_details:paymentDetails,
        p_payment_mix:paymentMethod==='misto'?mix.map(item=>({...item,amount:Number(item.amount),installments:Number(item.installments)})):[],
        p_notes:notes,
        p_items:validItems.map(item=>({product_id:item.product_id,quantity_bags:Number(item.quantity_bags),unit_price:Number(item.unit_price)})),
        p_installments:(()=>{
          const schedule:Array<{installment_number:number;payment_method:string;due_date:string;amount:number}>=[]
          let sequence=1
          const pushSchedule=(method:string,amount:number,dates:string[])=>{
            const parts=splitInstallments(amount,dates.length)
            dates.forEach((date,index)=>schedule.push({installment_number:sequence++,payment_method:method,due_date:date,amount:parts[index]}))
          }
          if(['boleto','cartao_debito','cartao_credito'].includes(paymentMethod)){
            pushSchedule(paymentMethod,orderTotal,dueDates.slice(0,Math.max(1,Math.min(60,Number(installments)||1))))
          }else if(paymentMethod==='misto'){
            mix.forEach(entry=>{
              const count=['boleto','cartao_debito','cartao_credito'].includes(entry.method)?Math.max(1,Math.min(60,Number(entry.installments)||1)):1
              const dates=count===1&& !['boleto','cartao_debito','cartao_credito'].includes(entry.method)
                ? [orderDate]
                : entry.installment_dates.slice(0,count)
              pushSchedule(entry.method,Number(entry.amount),dates)
            })
          }else{
            pushSchedule(paymentMethod,orderTotal,[orderDate])
          }
          return schedule
        })(),
      })
      if(error)throw error
      setMessage(editingId?'Pedido atualizado.':'Pedido criado e adicionado à fila.')
      resetForm();await load()
    } catch(error) {setMessage(errText(error,'Não foi possível salvar o pedido.'))}
    finally {setSaving(false)}
  }
  async function changeStatus(order:Order,status:string) {
    setSaving(true);setMessage('')
    try {
      const {error}=await db.rpc('set_commercial_order_status',{p_order_id:order.id,p_status:status,p_notes:''})
      if(error)throw error
      setMessage(status==='faturado'?'Pedido faturado e estoque acabado baixado.':status==='entregue'?'Pedido entregue e movido para o histórico.':'Etapa do pedido atualizada.')
      await load()
    } catch(error) {setMessage(errText(error,'Não foi possível atualizar a etapa.'))}
    finally {setSaving(false);setDraggedId(null)}
  }
  async function deleteOrder(order:Order) {
    if(!window.confirm('Excluir o pedido #'+String(order.order_number).padStart(5,'0')+'? Se estiver faturado, o estoque acabado será devolvido.'))return
    setSaving(true)
    try {
      const {error}=await db.rpc('delete_commercial_order',{p_order_id:order.id})
      if(error)throw error
      setMessage('Pedido excluído. O estoque foi restaurado quando havia baixa por faturamento.')
      await load()
    } catch(error) {setMessage(errText(error,'Não foi possível excluir o pedido.'))}
    finally {setSaving(false)}
  }
  const moveStage=(id:string,status:string)=>{
    const order=orders.find(item=>item.id===id)
    if(order)void changeStatus(order,status)
  }

  return <div className="commercial-stack orders-page">
    <section className="content-card commercial-card orders-header">
      <div><span className="overline">GESTÃO COMERCIAL</span><h2>Quadro de pedidos</h2><p>Arraste os cartões entre as colunas ou escolha a próxima etapa do pedido.</p></div>
      <div className="orders-header-right"><div><strong>{filteredOrders.length}</strong><span>em andamento</span></div><div><strong>{money(totalActive)}</strong><span>valor em aberto no quadro</span></div><button className="primary-button" type="button" onClick={startNew}><Plus size={16}/> Novo pedido</button></div>
    </section>

    {showForm&&<section className="content-card commercial-card order-form-card">
      <div className="module-card-title"><div><span className="overline">{editingId?'EDIÇÃO':'NOVO LANÇAMENTO'}</span><h2>{editingId?'Editar pedido':'Cadastrar pedido'}</h2></div><button className="icon-button" type="button" onClick={()=>{if(window.confirm('Descartar o rascunho deste pedido?'))resetForm()}} aria-label="Fechar formulário" ><X size={17}/></button></div>
      <form className="commercial-form" onSubmit={saveOrder}>
        <div className="commercial-form-grid">
          <label className="span-2">Cliente<select value={clientId} onChange={e=>setClientId(e.target.value)} required><option value="">Selecione o cliente</option>{clients.filter(item=>item.active).map(item=><option key={item.id} value={item.id}>{item.trade_name||item.name}</option>)}</select></label>
          <label>Vendedor<select value={sellerId} onChange={e=>setSellerId(e.target.value)}><option value="">Sem vendedor vinculado</option>{sellers.filter(item=>item.active).map(item=><option key={item.id} value={item.id}>{item.full_name}</option>)}</select></label>
          <label>Data do pedido<input type="date" value={orderDate} onChange={e=>setOrderDate(e.target.value)} required/></label>
          <label>Previsão de entrega<input type="date" value={expectedDate} onChange={e=>setExpectedDate(e.target.value)}/></label>
        </div>

        <div className="order-items-editor">
          <div className="formula-editor-heading"><strong>Produtos do pedido</strong><button type="button" className="small-action" onClick={()=>setItems(current=>[...current,blankItem()])}><Plus size={14}/> Adicionar produto</button></div>
          {items.map((item,index)=>{
            const stock=stockFor(item.product_id)
            return <div className="order-item-edit-row" key={index}>
              <label>Produto<select value={item.product_id} onChange={e=>changeProduct(index,e.target.value)} required><option value="">Selecione o produto</option>{products.filter(product=>product.active||product.id===item.product_id).map(product=><option key={product.id} value={product.id}>{product.brand} · {product.name}{product.active?'':' · Arquivado'}</option>)}</select></label>
              <label>Quantidade (sacos)<input type="number" min="1" step="1" value={item.quantity_bags} onChange={e=>setItem(index,'quantity_bags',e.target.value)} required/></label>
              <label>Preço por saco<input type="number" min="0" step="0.01" value={item.unit_price} onChange={e=>setItem(index,'unit_price',e.target.value)} required/></label>
              <div className="order-item-stock"><small>Disponível</small><strong>{item.product_id?number(stock)+' sacos':'—'}</strong></div>
              <button type="button" className="icon-button danger-button" disabled={items.length===1} onClick={()=>setItems(current=>current.filter((_,i)=>i!==index))} title="Remover produto"><Trash2 size={14}/></button>
            </div>
          })}
          <div className="order-total-line"><span>Total do pedido</span><strong>{money(orderTotal)}</strong></div>
        </div>

        <div className="commercial-form-grid">
          <label>Forma de pagamento<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}>{paymentOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          {['boleto','cartao_debito','cartao_credito'].includes(paymentMethod)&&<>
            <label>Quantidade de parcelas<input type="number" min="1" max="60" step="1" value={installments} onChange={e=>changeDirectSchedule('count',e.target.value)} required/></label>
            <label>Intervalo entre parcelas (dias)<input type="number" min="1" max="365" step="1" value={intervalDays} onChange={e=>changeDirectSchedule('interval',e.target.value)} required/></label>
            <label>Primeiro vencimento<input type="date" value={firstDueDate} onChange={e=>changeDirectSchedule('first',e.target.value)} required/></label>
            <div className="span-3 installment-date-editor">
              <strong>Vencimentos das parcelas</strong>
              <span className="form-hint">As datas são calculadas pelo intervalo acima. Você pode ajustar cada parcela individualmente.</span>
              <div className="installment-date-grid">{dueDates.slice(0,Math.max(1,Math.min(60,Number(installments)||1))).map((date,index)=><label key={index}>Parcela {index+1}<input type="date" value={date} onChange={e=>setDueDates(current=>current.map((value,i)=>i===index?e.target.value:value))}/></label>)}</div>
              <p className="form-hint">Valor por parcela: {money(orderTotal/Math.max(1,Number(installments)||1))} · Total: {money(orderTotal)}</p>
            </div>
          </>}
          <label className="span-3">Informações do pagamento<input value={paymentDetails} onChange={e=>setPaymentDetails(e.target.value)} placeholder="Ex.: dados do boleto, comprovante, observações..."/></label>
          {paymentMethod==='misto'&&<div className="span-3 mixed-payment-box">
            <div className="formula-editor-heading"><strong>Composição do pagamento misto</strong><button type="button" className="small-action" onClick={()=>setMix(current=>[...current,blankMix()])}><Plus size={14}/> Adicionar forma</button></div>
            {mix.map((entry,index)=><div className="mixed-payment-row" key={index}>
              <label>Forma<select value={entry.method} onChange={e=>updateMix(index,'method',e.target.value)}>{paymentOptions.filter(option=>option.value!=='misto').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label>Valor (R$)<input type="number" min="0.01" step="0.01" value={entry.amount} onChange={e=>updateMix(index,'amount',e.target.value)}/></label>
              {['boleto','cartao_debito','cartao_credito'].includes(entry.method)&&<>
                <label>Parcelas<input type="number" min="1" max="60" value={entry.installments} onChange={e=>updateMix(index,'installments',e.target.value)}/></label>
                <label>Intervalo (dias)<input type="number" min="1" max="365" value={entry.interval_days} onChange={e=>updateMix(index,'interval_days',e.target.value)}/></label>
                <label>Primeiro vencimento<input type="date" value={entry.due_date} onChange={e=>updateMix(index,'due_date',e.target.value)}/></label>
              </>}
              <button type="button" className="icon-button danger-button" disabled={mix.length===1} onClick={()=>setMix(current=>current.filter((_,i)=>i!==index))}><Trash2 size={14}/></button>
              {['boleto','cartao_debito','cartao_credito'].includes(entry.method)&&<div className="mixed-installment-dates">{entry.installment_dates.slice(0,Math.max(1,Math.min(60,Number(entry.installments)||1))).map((date,dateIndex)=><label key={dateIndex}>Parcela {dateIndex+1}<input type="date" value={date} onChange={e=>setMix(current=>current.map((item,i)=>i===index?{...item,installment_dates:item.installment_dates.map((value,j)=>j===dateIndex?e.target.value:value)}:item))}/></label>)}</div>}
            </div>)}
            <p className="form-hint">A soma das formas deve fechar o total do pedido: {money(orderTotal)}. Parcelas e vencimentos são controlados individualmente.</p>
          </div>}
          <label className="span-3">Observações do pedido<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Condições, instruções de entrega..."/></label>
        </div>
        <div className="commercial-actions"><span className="form-hint">O pedido começa em “Na fila”. O estoque de produtos acabados é baixado ao marcar “Faturado”.</span><div><button type="button" className="secondary-button" onClick={resetForm}>Cancelar</button><button className="primary-button" disabled={saving||!clients.length||!products.length}><Save size={16}/>{saving?'Salvando...':editingId?'Salvar pedido':'Criar pedido'}</button></div></div>
      </form>
    </section>}

    <section className="content-card commercial-card">
      <div className="orders-toolbar">
        <div className="orders-view-tabs"><button type="button" className={view==='board'?'selected':''} onClick={()=>setView('board')}><ClipboardList size={14}/> Em andamento</button><button type="button" className={view==='history'?'selected':''} onClick={()=>setView('history')}><Archive size={14}/> Entregues / histórico</button></div>
        <FilterBar>
          <div className="commercial-search"><Search size={15}/><input value={search} onChange={e=>{
            const value=e.target.value
            const hit=orders.find(o=>o.contract_code===value.trim().toUpperCase())
            setSearch(hit?hit.contract_code:value)
            if(hit){
              setView(hit.status==='entregue'?'history':'board')
              setSellerFilter('');setFromDate('');setToDate('');setHistoryFrom('');setHistoryTo('')
            }
          }} placeholder="Código, nº, cliente ou produto..."/></div>
          <label>Vendedor<select value={sellerFilter} onChange={e=>setSellerFilter(e.target.value)}><option value="">Todos</option>{sellers.map(item=><option key={item.id} value={item.id}>{item.full_name}</option>)}</select></label>
          {view==='board'?<>
            <label>Pedidos de <input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label><label>Até <input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label>
          </>:<>
            <label>Entregues de <input type="date" value={historyFrom} onChange={e=>setHistoryFrom(e.target.value)}/></label><label>Até <input type="date" value={historyTo} onChange={e=>setHistoryTo(e.target.value)}/></label>
          </>}
          <button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} className={loading?'spin':''}/></button>
        </FilterBar>
      </div>

      {loading?<div className="module-empty">Carregando pedidos...</div>:view==='board'?(
        <div className="orders-kanban">
          {statusColumns.map(column=>{
            const columnOrders=filteredOrders.filter(order=>order.status===column.value)
            const columnTotal=columnOrders.reduce((sum,order)=>sum+Number(order.total_amount),0)
            return <section className={'orders-column '+column.color} key={column.value} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(draggedId)moveStage(draggedId,column.value)}}>
              <div className="orders-column-heading"><div><span className="orders-column-dot"/><strong>{column.label}</strong><small>{columnOrders.length} pedido(s)</small></div><b>{money(columnTotal)}</b></div>
              <div className="orders-column-cards">
                {columnOrders.map(order=><OrderCard key={order.id} order={order} clients={clients} sellers={sellers} products={products} onStatus={changeStatus} onEdit={editOrder} onDelete={deleteOrder} busy={saving} onDragStart={setDraggedId}/>)}
                {columnOrders.length===0&&<div className="orders-column-empty">Nenhum pedido nesta etapa.</div>}
              </div>
            </section>
          })}
        </div>
      ):(
        <div className="table-scroll"><table className="module-table commercial-table"><thead><tr><th>Pedido</th><th>Data</th><th>Cliente</th><th>Vendedor</th><th>Produtos / unidades</th><th>Pagamento</th><th>Valor</th><th>Etapa</th><th>Data de entrega</th><th>Ações</th></tr></thead><tbody>
          {deliveredOrders.map(order=><tr key={order.id}><td><strong>{order.contract_code} · #{String(order.order_number).padStart(5,'0')}</strong></td><td>{dateLabel(order.order_date)}</td><td>{clients.find(item=>item.id===order.client_id)?.trade_name||clients.find(item=>item.id===order.client_id)?.name||'Cliente'}</td><td>{sellers.find(item=>item.id===order.seller_id)?.full_name||'—'}</td><td>{(order.items||[]).map(item=><div key={item.id}>{number(item.quantity_bags)} × {products.find(p=>p.id===item.product_id)?.name||'Produto'}</div>)}</td><td>{paymentLabels[order.payment_method]}</td><td>{money(order.total_amount)}</td><td><span className="table-status ok">Entregue</span></td><td>{order.delivered_at?dateTimeLabel(order.delivered_at):dateLabel(order.updated_at)}</td><td><div className="table-actions"><OrderPrint order={order} clients={clients} sellers={sellers} products={products}/><button className="small-action" type="button" onClick={()=>editOrder(order)}><Edit3 size={14}/> Editar</button><button className="icon-button danger-button" type="button" onClick={()=>void deleteOrder(order)} disabled={saving}><Trash2 size={14}/></button></div></td></tr>)}
          {deliveredOrders.length===0&&<tr><td colSpan={10}>Nenhum pedido entregue neste intervalo.</td></tr>}
        </tbody></table></div>
      )}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}
