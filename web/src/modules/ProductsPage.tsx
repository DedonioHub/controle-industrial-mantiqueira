import {PrintReport,Grid,fmt} from './PrintReport'
import {reportDb,records} from './reportData'
import { useEffect, useState } from 'react'
import { Archive, Edit3, Package, Plus, RefreshCw, Save, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Json } from '../types/database'

type MaterialUnit='kg'|'unidade'|'metro'
type Material = { id: string; name: string; unit:MaterialUnit }
function isMaterialUnit(value:string):value is MaterialUnit {
  return value==='kg'||value==='unidade'||value==='metro'
}
type Product = { id: string; name: string; brand: string; bag_weight_kg: number; sale_price: number; commission_rate:number; active: boolean }
type FormulaLine = { raw_material_id: string; quantity_kg: string }
type PackagingLine = { raw_material_id:string; quantity_per_bag:string }

const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const n = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value)

type ProductDraft = {
  editingId:string|null; name:string; brand:string; bagWeight:string; salePrice:string; commissionRate:string; formula:FormulaLine[]; packaging:PackagingLine[]
}
function readProductDraft(key:string):Partial<ProductDraft>|null {
  try {
    const raw=localStorage.getItem(key)
    if(!raw)return null
    return JSON.parse(raw) as Partial<ProductDraft>
  } catch { return null }
}

export default function ProductsPage({userId}:{userId:string}) {
  const draftKey='mantiqueira:products-draft:'+userId
  const [draftSeed]=useState(()=>readProductDraft(draftKey))
  const [products, setProducts] = useState<Product[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [formulas, setFormulas] = useState<Record<string, FormulaLine[]>>({})
  const [packagingByProduct,setPackagingByProduct]=useState<Record<string,PackagingLine[]>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<string | null>(draftSeed?.editingId||null)
  const [name, setName] = useState(draftSeed?.name||'')
  const [brand, setBrand] = useState(draftSeed?.brand||'Mantiqueira Pet')
  const [bagWeight, setBagWeight] = useState(draftSeed?.bagWeight||'15')
  const [salePrice, setSalePrice] = useState(draftSeed?.salePrice||'0')
  const [commissionRate,setCommissionRate]=useState(draftSeed?.commissionRate||'0')
  const [formula, setFormula] = useState<FormulaLine[]>(draftSeed?.formula?.length ? draftSeed.formula : [{ raw_material_id: '', quantity_kg: '' }])
  const [packaging,setPackaging] = useState<PackagingLine[]>(draftSeed?.packaging?.length ? draftSeed.packaging : [])
  const [showArchived, setShowArchived] = useState(false)

  async function load() {
    setLoading(true)
    const [p, m, f, pack] = await Promise.all([
      supabase.from('products').select('id,name,brand,bag_weight_kg,sale_price,commission_rate,active').order('name'),
      supabase.from('raw_materials').select('id,name,unit').eq('active', true).order('name'),
      supabase.from('product_formula_items').select('product_id,raw_material_id,quantity_kg'),
      supabase.from('product_packaging_items').select('product_id,raw_material_id,quantity_per_bag'),
    ])
    if (p.error || m.error || f.error || pack.error) {
      setMessage(p.error?.message || m.error?.message || f.error?.message || pack.error?.message || 'Falha ao carregar cadastros.')
    } else {
      const allProducts = (p.data || []) as Product[]
      setProducts(showArchived ? allProducts : allProducts.filter(product => product.active))
      setMaterials((m.data || []).filter((material):material is Material=>isMaterialUnit(material.unit)))
      const grouped: Record<string, FormulaLine[]> = {}
      for (const row of f.data || []) {
        if (!grouped[row.product_id]) grouped[row.product_id] = []
        grouped[row.product_id].push({ raw_material_id: row.raw_material_id, quantity_kg: String(row.quantity_kg) })
      }
      setFormulas(grouped)
      const packaged:Record<string,PackagingLine[]>={}
      for (const row of pack.data||[]) {
        if(!packaged[row.product_id])packaged[row.product_id]=[]
        packaged[row.product_id].push({raw_material_id:row.raw_material_id,quantity_per_bag:String(row.quantity_per_bag)})
      }
      setPackagingByProduct(packaged)
    }
    setLoading(false)
  }
  useEffect(() => { void load() }, [showArchived])

  useEffect(() => {
    const saveDraft=()=>{
      try {
        const draft:ProductDraft={editingId,name,brand,bagWeight,salePrice,commissionRate,formula,packaging}
        const hasContent=Boolean(name.trim() || editingId || brand!=='Mantiqueira Pet' || bagWeight!=='15' || salePrice!=='0' || commissionRate!=='0' || formula.some(line=>line.raw_material_id || line.quantity_kg) || packaging.some(line=>line.raw_material_id || line.quantity_per_bag))
        if(hasContent) localStorage.setItem(draftKey,JSON.stringify(draft))
        else localStorage.removeItem(draftKey)
      } catch { /* Browser storage may be disabled; the form remains usable. */ }
    }
    saveDraft()
    window.addEventListener('pagehide',saveDraft)
    document.addEventListener('visibilitychange',saveDraft)
    return ()=>{
      saveDraft()
      window.removeEventListener('pagehide',saveDraft)
      document.removeEventListener('visibilitychange',saveDraft)
    }
  },[draftKey,editingId,name,brand,bagWeight,salePrice,commissionRate,formula,packaging])

  function resetForm() {
    setEditingId(null)
    setName('')
    setBrand('Mantiqueira Pet')
    setBagWeight('15')
    setSalePrice('0')
    setCommissionRate('0')
    setFormula([{ raw_material_id: '', quantity_kg: '' }])
    setPackaging([])
  }

  function editProduct(product: Product) {
    setEditingId(product.id)
    setName(product.name)
    setBrand(product.brand)
    setBagWeight(String(product.bag_weight_kg))
    setSalePrice(String(product.sale_price))
    setCommissionRate(String(product.commission_rate||0))
    const savedFormula = formulas[product.id] || []
    setPackaging((packagingByProduct[product.id]||[]).map(line=>({...line})))
    setFormula(savedFormula.length ? savedFormula.map(line => ({ ...line })) : [{ raw_material_id: '', quantity_kg: '' }])
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function updatePackagingLine(index:number,field:keyof PackagingLine,value:string){setPackaging(current=>current.map((line,i)=>i===index?{...line,[field]:value}:line))}

  function updateLine(index: number, field: keyof FormulaLine, value: string) {
    setFormula(current => current.map((line, i) => i === index ? { ...line, [field]: value } : line))
  }

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const prepared = formula.filter(line => line.raw_material_id && Number(line.quantity_kg) > 0)
      if (!prepared.length) throw new Error('Adicione ao menos um ingrediente à fórmula.')
      const preparedPackaging=packaging.filter(line=>line.raw_material_id&&Number(line.quantity_per_bag)>0)
      const formulaMaterialIds=new Set(materials.filter(material=>material.unit==='kg').map(material=>material.id))
      const packagingMaterialIds=new Set(materials.filter(material=>material.unit==='unidade').map(material=>material.id))
      if(prepared.some(line=>!formulaMaterialIds.has(line.raw_material_id)))throw new Error('A fórmula da ração só pode usar matérias-primas cadastradas em kg.')
      if(preparedPackaging.some(line=>!packagingMaterialIds.has(line.raw_material_id)))throw new Error('Os materiais de embalagem precisam estar cadastrados com unidade de controle Unidade.')
      if(new Set(preparedPackaging.map(line=>line.raw_material_id)).size!==preparedPackaging.length)throw new Error('A embalagem não pode repetir o mesmo material.')
      if (new Set(prepared.map(line => line.raw_material_id)).size !== prepared.length) {
        throw new Error('A fórmula não pode repetir a mesma matéria-prima.')
      }
      const { error } = await supabase.rpc('save_product_with_formula_v3', {
        p_name: name.trim(),
        p_brand: brand.trim(),
        p_bag_weight_kg: Number(bagWeight),
        p_sale_price: Number(salePrice),
        p_commission_rate:Number(commissionRate),
        p_product_id: editingId,
        p_formula: prepared.map(line => ({
          raw_material_id: line.raw_material_id,
          quantity_kg: Number(line.quantity_kg),
        })) as unknown as Json,
        p_packaging:preparedPackaging.map(line=>({raw_material_id:line.raw_material_id,quantity_per_bag:Number(line.quantity_per_bag)})) as unknown as Json,
      })
      if (error) throw error
      setMessage(editingId ? 'Produto atualizado e ativado com sucesso.' : 'Produto cadastrado com sucesso.')
      resetForm()
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar o produto.')
    } finally {
      setSaving(false)
    }
  }

  async function removeProduct(product: Product) {
    const action = 'Sem histórico de produção, o produto será excluído. Com histórico, será arquivado e o histórico financeiro e produtivo será preservado.'
    if (!window.confirm('Excluir/arquivar ' + product.name + '?\n\n' + action)) return
    setSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase.rpc('delete_product', { p_product_id: product.id })
      if (error) throw error
      setMessage(data === 'archived'
        ? 'Produto arquivado. O histórico foi preservado; para reativar, edite o produto e salve uma nova fórmula.'
        : 'Produto e fórmula excluídos.')
      if (editingId === product.id) resetForm()
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível excluir o produto.')
    } finally {
      setSaving(false)
    }
  }

  const formulaWeight = formula.reduce((sum, line) => sum + Number(line.quantity_kg || 0), 0)
  const formulaMaterials=materials.filter(material=>material.unit==='kg')
  const packagingMaterials=materials.filter(material=>material.unit==='unidade')

  return (
    <div className="module-stack">
      <section className="content-card module-card">
        <div className="module-card-title"><div><span className="overline">{editingId ? 'EDIÇÃO' : 'CADASTRO'}</span><h2>{editingId ? 'Editar produto e fórmula' : 'Novo produto e fórmula'}</h2></div><div className="module-icon gold"><Package size={19} /></div></div>
        <form className="module-form" onSubmit={saveProduct}>
          <div className="module-form-row">
            <label>Nome do produto<input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Cães Adultos Premium" required /></label>
            <label>Marca<input value={brand} onChange={e => setBrand(e.target.value)} required /></label>
          </div>
          <div className="module-form-row">
            <label>Peso do saco (kg)<input type="number" min="0.001" step="0.001" value={bagWeight} onChange={e => setBagWeight(e.target.value)} required /></label>
            <label>Preço de venda por saco (R$)<input type="number" min="0" step="0.01" value={salePrice} onChange={e => setSalePrice(e.target.value)} required /></label>
            <label>Comissão do produto (%)<input type="number" min="0" max="100" step="0.01" value={commissionRate} onChange={e=>setCommissionRate(e.target.value)} required/><small className="cell-subtitle">Percentual aplicado ao valor vendido deste produto.</small></label>
          </div>
          <div className="formula-editor-heading"><strong>Composição da fórmula</strong><span>Peso total: {n(formulaWeight)} kg</span></div>
          {formula.map((line, index) => <div className="module-form-row formula-line" key={index}>
            <label>Matéria-prima<select value={line.raw_material_id} onChange={e => updateLine(index, 'raw_material_id', e.target.value)} required><option value="">Selecione</option>{formulaMaterials.map(material => <option key={material.id} value={material.id}>{material.name}</option>)}</select></label>
            <label>Quantidade (kg)<input type="number" min="0.0001" step="0.0001" value={line.quantity_kg} onChange={e => updateLine(index, 'quantity_kg', e.target.value)} required /></label>
            <button type="button" className="icon-button danger-button" onClick={() => setFormula(current => current.length > 1 ? current.filter((_, i) => i !== index) : current)} aria-label="Remover ingrediente"><Trash2 size={16} /></button>
          </div>)}
          <div className="formula-editor-heading"><strong>Embalagens por saco produzido</strong><span>Ex.: 1 embalagem para cada saco de {bagWeight||'15'} kg</span></div>
          {packaging.map((line,index)=><div className="module-form-row formula-line" key={'pack-'+index}>
            <label>Embalagem<select value={line.raw_material_id} onChange={e=>updatePackagingLine(index,'raw_material_id',e.target.value)}><option value="">Selecione</option>{packagingMaterials.map(material=><option key={material.id} value={material.id}>{material.name}</option>)}</select></label>
            <label>Quantidade por saco (unidades)<input type="number" min="0.0001" step="0.0001" value={line.quantity_per_bag} onChange={e=>updatePackagingLine(index,'quantity_per_bag',e.target.value)} placeholder="1"/></label>
            <button type="button" className="icon-button danger-button" onClick={()=>setPackaging(current=>current.filter((_,i)=>i!==index))} aria-label="Remover embalagem"><Trash2 size={16}/></button>
          </div>)}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={() => setFormula(current => [...current, { raw_material_id: '', quantity_kg: '' }])}><Plus size={15} /> Adicionar ingrediente</button>
            <button type="button" className="secondary-button" onClick={()=>setPackaging(current=>[...current,{raw_material_id:'',quantity_per_bag:'1'}])}><Plus size={15}/> Adicionar embalagem</button>
            <div className="form-actions-right">
              {editingId && <button type="button" className="secondary-button" onClick={resetForm}>Cancelar edição</button>}
              <button className="primary-button" disabled={saving || !formulaMaterials.length}><Save size={16} /> {saving ? 'Salvando...' : 'Salvar produto'}</button>
            </div>
          </div>
          {!formulaMaterials.length && <p className="form-hint">Cadastre ao menos uma matéria-prima com unidade kg antes de criar fórmulas. Materiais em unidade ou metro não entram na composição da ração.</p>}
          {!packagingMaterials.length && <p className="form-hint">Para controlar sacos e embalagens automaticamente, cadastre o material de embalagem com unidade Unidade na tela de estoque.</p>}
        </form>
      </section>

      <section className="content-card module-card">
        <div className="module-card-title">
          <div><span className="overline">CATÁLOGO</span><h2>Produtos cadastrados</h2></div>
          <div className="form-actions-right">
            <button className="secondary-button" type="button" onClick={() => setShowArchived(value => !value)}>{showArchived ? <Archive size={15} /> : <Archive size={15} />}{showArchived ? 'Ocultar arquivados' : 'Mostrar arquivados'}</button>
            <button className="secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} /> Atualizar</button>
          </div>
        </div>
        {loading ? <div className="module-empty">Carregando produtos...</div> : products.length === 0 ? <div className="module-empty"><Package size={23} /><strong>Nenhum produto cadastrado.</strong><span>Cadastre o primeiro produto e sua fórmula.</span></div> : (
          <div className="table-scroll"><table className="module-table"><thead><tr><th>Produto</th><th>Embalagem</th><th>Preço</th><th>Comissão</th><th>Fórmula</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
            {products.map(product => <tr key={product.id}>
              <td><strong>{product.name}</strong><small className="cell-subtitle">{product.brand}</small></td>
              <td>{n(Number(product.bag_weight_kg))} kg</td>
              <td>{money(Number(product.sale_price))}</td>
              <td>{Number(product.commission_rate||0).toLocaleString('pt-BR',{maximumFractionDigits:2})}%</td>
              <td>{(formulas[product.id] || []).length} ingredientes · {(packagingByProduct[product.id]||[]).length} embalagens</td>
              <td><span className={product.active ? 'table-status ok' : 'table-status'}>{product.active ? 'Ativo' : 'Arquivado'}</span></td>
              <td><div className="table-actions">
                <PrintReport compact title="Ficha de formulação" subtitle={product.brand+' · '+product.name+' · '+fmt(product.bag_weight_kg)+' kg'} build={async()=>{
                  const [lines,packs]=await Promise.all([
                    records(reportDb.from('product_formula_items').select('quantity_kg,raw_materials(name)').eq('product_id',product.id),'raw_material_id'),
                    records(reportDb.from('product_packaging_items').select('quantity_per_bag,raw_materials(name)').eq('product_id',product.id),'raw_material_id')
                  ])
                  const total=lines.reduce((s,r)=>s+Number(r.quantity_kg),0)
                  return <><Grid title={'Composição atual · '+fmt(total)+' kg por lote'} columns={['Ingrediente','Peso (kg)','Participação']} rows={lines.map(r=>[r.raw_materials?.name,fmt(r.quantity_kg),total?fmt(r.quantity_kg*100/total)+'%':'—'])}/>
                    <Grid title="Embalagens" columns={['Material','Unidades por saco']} rows={packs.map(r=>[r.raw_materials?.name,fmt(r.quantity_per_bag)])}/></>
                }}/>
                <button type="button" className="small-action" onClick={() => editProduct(product)}><Edit3 size={14} /> {product.active ? 'Editar' : 'Editar / reativar'}</button>
                {product.active && <button type="button" className="small-action danger-text" onClick={() => void removeProduct(product)} disabled={saving}><Trash2 size={14} /> Excluir</button>}
              </div></td>
            </tr>)}
          </tbody></table></div>
        )}
      </section>
      {message && <div className="module-message" role="status">{message}</div>}
    </div>
  )
}
