import {PrintReport,Grid,fmt,br} from './PrintReport'
import {records,reportDb} from './reportData'
import { useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Edit3, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

type MaterialUnit='kg'|'unidade'|'metro'
type Material = { id:string; name:string; unit:MaterialUnit; cost_per_kg:number; stock_kg:number; minimum_stock_kg:number; active:boolean; cpv_account_code:string }
type Movement = {
  id:string; movement_date:string; movement_type:'entry'|'exit'; quantity_kg:number; unit:MaterialUnit
  unit_cost:number; description:string; production_id:string|null; raw_materials:{name:string;unit:MaterialUnit;cpv_account_code:string}|null
}
type Draft = {
  editMaterialId:string; openingStock:string; name:string; unit:MaterialUnit; cost:string; minimum:string; materialId:string; movementType:'entry'|'exit'
  quantity:string; unitCost:string; movementDate:string; description:string; cpvAccountCode:string
}
function today() {
  const date=new Date()
  return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')
}
const number=(value:number,digits=2)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)
const money=(value:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value)
function readDraft(key:string):Partial<Draft>|null {
  try { const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as Partial<Draft>:null } catch { return null }
}

export default function MaterialsPage({userId}:{userId:string}) {
  const draftKey='mantiqueira:materials-draft:'+userId
  const [draftSeed]=useState(()=>readDraft(draftKey))
  const [items,setItems]=useState<Material[]>([])
  const [movements,setMovements]=useState<Movement[]>([])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [editingMaterialId,setEditingMaterialId]=useState<string|null>(draftSeed?.editMaterialId||null)
  const [openingStock,setOpeningStock]=useState(draftSeed?.openingStock||'')
  const [name,setName]=useState(draftSeed?.name||'')
  const [unit,setUnit]=useState<MaterialUnit>(draftSeed?.unit||'kg')
  const [cost,setCost]=useState(draftSeed?.cost||'0')
  const [minimum,setMinimum]=useState(draftSeed?.minimum||'0')
  const [materialId,setMaterialId]=useState(draftSeed?.materialId||'')
  const [movementType,setMovementType]=useState<'entry'|'exit'>(draftSeed?.movementType||'entry')
  const [quantity,setQuantity]=useState(draftSeed?.quantity||'')
  const [unitCost,setUnitCost]=useState(draftSeed?.unitCost||'')
  const [movementDate,setMovementDate]=useState(draftSeed?.movementDate||today())
  const [description,setDescription]=useState(draftSeed?.description||'')
  const [cpvAccountCode,setCpvAccountCode]=useState(draftSeed?.cpvAccountCode||'3.01')
  const [dateFrom,setDateFrom]=useState('')
  const [dateTo,setDateTo]=useState('')
  const [appliedFrom,setAppliedFrom]=useState('')
  const [appliedTo,setAppliedTo]=useState('')

  async function load(from=appliedFrom,to=appliedTo) {
    setLoading(true)
    let movementQuery=supabase.from('stock_movements')
      .select('id,movement_date,movement_type,quantity_kg,unit,unit_cost,description,production_id,raw_materials(name,unit,cpv_account_code)')
      .order('movement_date',{ascending:false}).order('created_at',{ascending:false})
    if(from) movementQuery=movementQuery.gte('movement_date',from)
    if(to) movementQuery=movementQuery.lte('movement_date',to)
    movementQuery=movementQuery.limit(from||to?200:10)
    const [materialsResult,movementsResult]=await Promise.all([
      supabase.from('raw_materials').select('id,name,unit,cost_per_kg,stock_kg,minimum_stock_kg,active,cpv_account_code').eq('active',true).order('name'),
      movementQuery,
    ])
    if(materialsResult.error||movementsResult.error) {
      setMessage(materialsResult.error?.message||movementsResult.error?.message||'Não foi possível carregar as matérias-primas.')
    } else {
      const activeMaterials=(materialsResult.data||[]) as Material[]
      setItems(activeMaterials)
      setMovements((movementsResult.data||[]) as Movement[])
      if(!activeMaterials.some(item=>item.id===materialId))setMaterialId(activeMaterials[0]?.id||'')
      const selectedMaterial=activeMaterials.find(item=>item.id===materialId)||activeMaterials[0]
      if(selectedMaterial)setCpvAccountCode(selectedMaterial.cpv_account_code||'3.01')
    }
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  useEffect(()=>{
    const persist=()=>{
      try {
        const draft:Draft={editMaterialId:editingMaterialId||'',openingStock,name,unit,cost,minimum,materialId,movementType,quantity,unitCost,movementDate,description,cpvAccountCode}
        const hasContent=Boolean(editingMaterialId||openingStock||name.trim()||unit!=='kg'||cost!=='0'||minimum!=='0'||quantity||unitCost||description.trim()||movementDate!==today())
        if(hasContent)localStorage.setItem(draftKey,JSON.stringify(draft))
        else localStorage.removeItem(draftKey)
      } catch { /* Browser storage may be disabled. */ }
    }
    persist()
    window.addEventListener('pagehide',persist)
    document.addEventListener('visibilitychange',persist)
    return ()=>{
      persist()
      window.removeEventListener('pagehide',persist)
      document.removeEventListener('visibilitychange',persist)
    }
  },[draftKey,editingMaterialId,openingStock,name,unit,cost,minimum,materialId,movementType,quantity,unitCost,movementDate,description,cpvAccountCode])

  function clearMaterialForm(){
    setEditingMaterialId(null);setOpeningStock('')
    setName('');setUnit('kg');setCost('0');setMinimum('0');setCpvAccountCode('3.01')
  }

  function editMaterial(item:Material){
    setEditingMaterialId(item.id);setName(item.name);setUnit(item.unit||'kg')
    setCost(String(item.cost_per_kg));setMinimum(String(item.minimum_stock_kg||0))
    setOpeningStock(String(item.stock_kg));setCpvAccountCode(item.cpv_account_code||'3.01')
    window.scrollTo({top:0,behavior:'smooth'})
  }

  async function createMaterial(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setSaving(true);setMessage('')
    try {
      if(editingMaterialId){
        if(openingStock==='')throw new Error('Informe o saldo físico na unidade selecionada.')
        const existing=items.find(item=>item.id===editingMaterialId)
        if(existing&&existing.unit!==unit&&!window.confirm('Você está alterando a unidade de '+existing.name+' de '+existing.unit+' para '+unit+'. O saldo antigo não será convertido. Confirme o saldo físico na nova unidade antes de salvar.'))return
        const {data,error}=await supabase.rpc('update_raw_material_unit',{
          p_raw_material_id:editingMaterialId,p_name:name.trim(),p_unit:unit,
          p_cost_per_unit:Number(cost),p_minimum_stock:Number(minimum),
          p_opening_stock:Number(openingStock),p_cpv_account_code:cpvAccountCode,
        })
        if(error)throw error
        setMessage('Cadastro atualizado. Estoque físico registrado: '+number(Number(data))+' '+(unit==='unidade'?'unidades':unit==='metro'?'metros':'kg')+'.')
      }else{
        const {error}=await supabase.from('raw_materials').insert({
          name:name.trim(),unit,cost_per_kg:Number(cost),minimum_stock_kg:Number(minimum),stock_kg:0,cpv_account_code:cpvAccountCode,
        })
        if(error)throw error
        setMessage('Matéria-prima cadastrada. Informe o estoque físico inicial pela movimentação de entrada.')
      }
      clearMaterialForm()
      await load()
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Não foi possível salvar a matéria-prima.')
    } finally {setSaving(false)}
  }

  async function saveMovement(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!materialId){setMessage('Cadastre ou selecione uma matéria-prima antes de movimentar o estoque.');return}
    setSaving(true);setMessage('')
    try {
      const {error:classificationError}=await supabase.from('raw_materials')
        .update({cpv_account_code:cpvAccountCode}).eq('id',materialId)
      if(classificationError)throw classificationError
      const {data,error}=await supabase.rpc('register_stock_movement',{
        p_raw_material_id:materialId,p_movement_type:movementType,p_quantity_kg:Number(quantity),
        p_unit_cost:movementType==='entry'?Number(unitCost):0,p_movement_date:movementDate,p_description:description.trim(),
      })
      if(error)throw error
      setMessage('Movimentação salva. Novo saldo: '+number(Number(data))+' '+(items.find(item=>item.id===materialId)?.unit||'kg')+'.')
      setQuantity('');setUnitCost('');setDescription('')
      await load()
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Não foi possível registrar a movimentação.')
    } finally {setSaving(false)}
  }

  async function removeMovement(movement:Movement) {
    if(movement.production_id)return
    if(!window.confirm('Excluir esta movimentação manual? O saldo e o custo médio serão revertidos.'))return
    setSaving(true);setMessage('')
    try {
      const {error}=await supabase.rpc('delete_stock_movement',{p_movement_id:movement.id})
      if(error)throw error
      setMessage('Movimentação excluída e saldo revertido.')
      await load()
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Não foi possível excluir a movimentação.')
    } finally {setSaving(false)}
  }

  return <div className="module-stack">
    <div className="module-columns">
      <section className="content-card module-card">
        <div className="module-card-title"><div><span className="overline">{editingMaterialId?'EDIÇÃO':'CADASTRO'}</span><h2>{editingMaterialId?'Editar matéria-prima':'Nova matéria-prima'}</h2></div><div className="module-icon gold"><Plus size={19}/></div></div>
        <form className="module-form" onSubmit={createMaterial}>
          <label>Nome<input value={name} onChange={event=>setName(event.target.value)} placeholder="Ex.: Milho, Saco de ração, Lenha" required/></label>
          <label>Unidade de controle<select value={unit} onChange={event=>{const next=event.target.value as MaterialUnit;if(editingMaterialId&&next!==items.find(item=>item.id===editingMaterialId)?.unit)setOpeningStock('');setUnit(next);if(next==='unidade')setCpvAccountCode('3.03')}}><option value="kg">Quilograma (kg)</option><option value="unidade">Unidade (embalagens)</option><option value="metro">Metro (lenha)</option></select></label>
          <div className="module-form-row">
            <label>Custo por {unit==='kg'?'kg':unit==='unidade'?'unidade':'metro'} (R$)<input type="number" min="0" step="0.0001" value={cost} onChange={event=>setCost(event.target.value)} required/></label>
            <label>Estoque mínimo ({unit==='kg'?'kg':unit==='unidade'?'unidades':'metros'})<input type="number" min="0" step="0.1" value={minimum} onChange={event=>setMinimum(event.target.value)} required/></label>
            <label>Classificação do custo na DRE<select value={cpvAccountCode} onChange={event=>setCpvAccountCode(event.target.value)}><option value="3.01">3.01 · Matéria-prima (grãos, farinhas e proteínas)</option><option value="3.02">3.02 · Núcleos, vitaminas e aditivos</option><option value="3.03">3.03 · Embalagens e rótulos</option><option value="3.04">3.04 · Frete capitalizado no estoque</option><option value="3.05">3.05 · Quebras e perdas de produção</option></select></label>
          </div>
          {editingMaterialId&&<label>Saldo físico atual ({unit==='kg'?'kg':unit==='unidade'?'unidades':'metros'})<input type="number" min="0" step="0.001" value={openingStock} onChange={event=>setOpeningStock(event.target.value)} required/><small className="cell-subtitle">Informe a quantidade realmente disponível na unidade selecionada. Ao trocar a unidade, este campo é zerado para evitar conversão indevida do saldo antigo.</small></label>}
          <div className="form-actions"><button className="primary-button" disabled={saving}><Plus size={16}/>{saving?'Salvando...':editingMaterialId?'Salvar alterações':'Cadastrar matéria-prima'}</button>{editingMaterialId&&<button type="button" className="secondary-button" onClick={clearMaterialForm}>Cancelar edição</button>}</div>
          <p className="form-hint">{editingMaterialId?'O saldo informado será o novo estoque físico. As movimentações históricas manterão a unidade original.':'O cadastro começa com saldo zero. Use uma entrada para informar o estoque físico inicial na unidade escolhida.'}</p>
        </form>
      </section>

      <section className="content-card module-card">
        <div className="module-card-title"><div><span className="overline">MOVIMENTAÇÃO</span><h2>Entrada ou saída</h2></div><div className="module-icon blue"><ArrowDownToLine size={19}/></div></div>
        <form className="module-form" onSubmit={saveMovement}>
          <label>Matéria-prima<select value={materialId} onChange={event=>{setMaterialId(event.target.value);setCpvAccountCode(items.find(item=>item.id===event.target.value)?.cpv_account_code||'3.01')}} required><option value="">Selecione</option>{items.map(item=><option key={item.id} value={item.id}>{item.name} · saldo {number(Number(item.stock_kg))} {item.unit}</option>)}</select></label>
          <label>Classificação do custo na DRE<select value={cpvAccountCode} onChange={event=>setCpvAccountCode(event.target.value)}><option value="3.01">3.01 · Matéria-prima (grãos, farinhas e proteínas)</option><option value="3.02">3.02 · Núcleos, vitaminas e aditivos</option><option value="3.03">3.03 · Embalagens e rótulos</option><option value="3.04">3.04 · Frete capitalizado no estoque</option><option value="3.05">3.05 · Quebras e perdas de produção</option></select></label>
          <div className="module-form-row">
            <label>Tipo<select value={movementType} onChange={event=>setMovementType(event.target.value as 'entry'|'exit')}><option value="entry">Entrada</option><option value="exit">Saída</option></select></label>
            <label>Quantidade ({items.find(item=>item.id===materialId)?.unit||'unidade'})<input type="number" min="0.001" step="0.001" value={quantity} onChange={event=>setQuantity(event.target.value)} required/></label>
          </div>
          {movementType==='entry'&&<label>Custo de compra por {items.find(item=>item.id===materialId)?.unit||'unidade'} (R$)<input type="number" min="0" step="0.0001" value={unitCost} onChange={event=>setUnitCost(event.target.value)} required/></label>}
          <div className="module-form-row">
            <label>Data<input type="date" value={movementDate} onChange={event=>setMovementDate(event.target.value)} required/></label>
            <label>Descrição<input value={description} onChange={event=>setDescription(event.target.value)} placeholder="Nota, fornecedor..."/></label>
          </div>
          <button className="primary-button" disabled={saving||!items.length}><ArrowUpFromLine size={16}/> Registrar movimentação</button>
        </form>
      </section>
    </div>

    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">CADASTRO DE ESTOQUE</span><h2>Matérias-primas cadastradas</h2><p className="form-hint">Edite o nome, a unidade de controle, o custo e o saldo físico dos materiais.</p></div><button className="secondary-button" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      {loading?<div className="module-empty">Carregando matérias-primas...</div>:items.length===0?<div className="module-empty">Nenhuma matéria-prima cadastrada.</div>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Material</th><th>Unidade</th><th>Saldo atual</th><th>Custo por unidade</th><th>Classificação</th><th>Ação</th></tr></thead><tbody>
        {items.map(item=><tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.unit}</td><td>{number(Number(item.stock_kg))} {item.unit==='unidade'?'unidades':item.unit==='metro'?'metros':'kg'}</td><td>{money(Number(item.cost_per_kg))}</td><td>{item.cpv_account_code}</td><td><button type="button" className="small-action" onClick={()=>editMaterial(item)} disabled={saving}><Edit3 size={14}/> Editar</button></td></tr>)}
      </tbody></table></div>}
    </section>

    <section className="content-card module-card">
      <div className="module-card-title"><div><span className="overline">MOVIMENTAÇÕES RECENTES</span><h2>Histórico de entradas e saídas</h2></div><button className="secondary-button" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
      <div className="movement-filter-controls">
        <label>De <input type="date" value={dateFrom} max={dateTo||undefined} onChange={event=>setDateFrom(event.target.value)}/></label>
        <label>Até <input type="date" value={dateTo} min={dateFrom||undefined} onChange={event=>setDateTo(event.target.value)}/></label>
        <button type="button" className="secondary-button" onClick={()=>{setAppliedFrom(dateFrom);setAppliedTo(dateTo);void load(dateFrom,dateTo)}} disabled={loading||Boolean(dateFrom&&dateTo&&dateFrom>dateTo)}>Filtrar período</button>
        <PrintReport title="Entradas e saídas de materiais" subtitle={(dateFrom?br(dateFrom):'Início')+' a '+(dateTo?br(dateTo):'último registro')} disabled={!!(dateFrom&&dateTo&&dateFrom>dateTo)} build={async()=>{
          let q=reportDb.from('stock_movements').select('*,raw_materials(name,unit,cpv_account_code)').order('movement_date')
          if(dateFrom)q=q.gte('movement_date',dateFrom)
          if(dateTo)q=q.lte('movement_date',dateTo)
          const list=await records(q)
          return <Grid title={list.length+' movimentações'} columns={['Data','Material','Tipo','Quantidade','Custo unit.','DRE','Descrição']} rows={list.map(r=>[br(r.movement_date),r.raw_materials?.name,r.movement_type==='entry'?'Entrada':'Saída',fmt(r.quantity_kg)+' '+(r.unit||r.raw_materials?.unit||'kg'),money(r.unit_cost),r.raw_materials?.cpv_account_code||'3.01',r.description])}/>
        }}/>
        {(appliedFrom||appliedTo)&&<button type="button" className="small-action" onClick={()=>{setDateFrom('');setDateTo('');setAppliedFrom('');setAppliedTo('');void load('','')}}>Limpar filtro</button>}
        <span>{(appliedFrom||appliedTo)?'Movimentações no intervalo selecionado':'Exibindo as 10 operações mais recentes'}</span>
      </div>
      {loading?<div className="module-empty">Carregando movimentações...</div>:movements.length===0?<div className="module-empty"><ArrowDownToLine size={22}/><strong>Nenhuma movimentação registrada.</strong><span>As entradas, saídas e baixas automáticas aparecerão aqui.</span></div>:(
        <div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Matéria-prima</th><th>Tipo</th><th>Quantidade</th><th>Custo/unidade</th><th>Classificação DRE</th><th>Descrição</th><th>Ações</th></tr></thead><tbody>
          {movements.map(movement=><tr key={movement.id}>
            <td>{new Date(movement.movement_date+'T12:00:00').toLocaleDateString('pt-BR')}</td>
            <td><strong>{movement.raw_materials?.name||'Matéria-prima'}</strong></td>
            <td><span className={movement.movement_type==='entry'?'table-status ok':'table-status warning'}>{movement.movement_type==='entry'?'Entrada':'Saída'}</span></td>
            <td>{number(Number(movement.quantity_kg))} {movement.unit||movement.raw_materials?.unit||'kg'}</td>
            <td>{money(Number(movement.unit_cost))}</td>
            <td>{movement.raw_materials?.cpv_account_code||'3.01'}</td>
            <td>{movement.description||'—'}</td>
            <td>{movement.production_id?<span className="cell-subtitle">Da produção</span>:<button type="button" className="small-action danger-text" onClick={()=>void removeMovement(movement)} disabled={saving} title="Excluir e reverter saldo"><Trash2 size={14}/> Excluir</button>}</td>
          </tr>)}
        </tbody></table></div>
      )}
    </section>
    {message&&<div className="module-message" role="status">{message}</div>}
  </div>
}
