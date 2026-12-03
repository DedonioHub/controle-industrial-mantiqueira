import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, ArrowDownToLine, ArrowUpFromLine, Plus, RefreshCw, Trash2, Wheat } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Material = {
  id: string
  name: string
  cost_per_kg: number
  stock_kg: number
  minimum_stock_kg: number
  active: boolean
}
type Movement = {
  id: string
  movement_date: string
  movement_type: 'entry' | 'exit'
  quantity_kg: number
  unit_cost: number
  description: string
  production_id: string | null
  raw_materials: { name: string } | null
}

function today() {
  const date = new Date()
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
}
const number = (value: number, digits = 2) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

type MaterialsDraft = {
  name:string; cost:string; minimum:string; materialId:string; movementType:'entry'|'exit'
  quantity:string; unitCost:string; movementDate:string; description:string
}
function readMaterialsDraft(key:string):Partial<MaterialsDraft>|null {
  try {
    const raw=localStorage.getItem(key)
    if(!raw)return null
    return JSON.parse(raw) as Partial<MaterialsDraft>
  } catch { return null }
}

export default function MaterialsPage({userId}:{userId:string}) {
  const draftKey='mantiqueira:materials-draft:'+userId
  const [draftSeed]=useState(()=>readMaterialsDraft(draftKey))
  const [items, setItems] = useState<Material[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [name, setName] = useState(draftSeed?.name||'')
  const [cost, setCost] = useState(draftSeed?.cost||'0')
  const [minimum, setMinimum] = useState(draftSeed?.minimum||'0')
  const [materialId, setMaterialId] = useState(draftSeed?.materialId||'')
  const [movementType, setMovementType] = useState<'entry' | 'exit'>(draftSeed?.movementType||'entry')
  const [quantity, setQuantity] = useState(draftSeed?.quantity||'')
  const [unitCost, setUnitCost] = useState(draftSeed?.unitCost||'')
  const [movementDate, setMovementDate] = useState(draftSeed?.movementDate||today())
  const [description, setDescription] = useState(draftSeed?.description||'')
  const [showArchived, setShowArchived] = useState(false)

  async function load() {
    setLoading(true)
    const [materialsResult, movementsResult] = await Promise.all([
      supabase.from('raw_materials').select('id,name,cost_per_kg,stock_kg,minimum_stock_kg,active').order('name'),
      supabase.from('stock_movements')
        .select('id,movement_date,movement_type,quantity_kg,unit_cost,description,production_id,raw_materials(name)')
        .order('movement_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(60),
    ])
    if (materialsResult.error || movementsResult.error) {
      setMessage(materialsResult.error?.message || movementsResult.error?.message || 'Não foi possível carregar o estoque.')
    } else {
      const allMaterials = (materialsResult.data || []) as Material[]
      const visibleMaterials = showArchived ? allMaterials : allMaterials.filter(item => item.active)
      const activeMaterials = allMaterials.filter(item => item.active)
      setItems(visibleMaterials)
      setMovements((movementsResult.data || []) as Movement[])
      if (!activeMaterials.some(item => item.id === materialId)) setMaterialId(activeMaterials[0]?.id || '')
    }
    setLoading(false)
  }
  useEffect(() => { void load() }, [showArchived])

  useEffect(() => {
    const saveDraft=()=>{
      try {
        const draft:MaterialsDraft={name,cost,minimum,materialId,movementType,quantity,unitCost,movementDate,description}
        const hasContent=Boolean(name.trim() || (cost!=='0') || (minimum!=='0') || quantity || unitCost || description.trim() || movementDate!==today())
        if(hasContent) localStorage.setItem(draftKey,JSON.stringify(draft))
        else localStorage.removeItem(draftKey)
      } catch { /* Browser storage may be disabled; the forms remain usable. */ }
    }
    saveDraft()
    window.addEventListener('pagehide',saveDraft)
    document.addEventListener('visibilitychange',saveDraft)
    return ()=>{
      saveDraft()
      window.removeEventListener('pagehide',saveDraft)
      document.removeEventListener('visibilitychange',saveDraft)
    }
  },[draftKey,name,cost,minimum,materialId,movementType,quantity,unitCost,movementDate,description])

  async function createMaterial(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const { error } = await supabase.from('raw_materials').insert({
        name: name.trim(),
        cost_per_kg: Number(cost),
        minimum_stock_kg: Number(minimum),
        stock_kg: 0,
      })
      if (error) throw error
      setName('')
      setCost('0')
      setMinimum('0')
      setMessage('Matéria-prima cadastrada. Informe o estoque físico inicial pela movimentação de entrada.')
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível cadastrar a matéria-prima.')
    } finally {
      setSaving(false)
    }
  }

  async function saveMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!materialId) {
      setMessage('Cadastre ou selecione uma matéria-prima ativa antes de movimentar o estoque.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase.rpc('register_stock_movement', {
        p_raw_material_id: materialId,
        p_movement_type: movementType,
        p_quantity_kg: Number(quantity),
        p_unit_cost: movementType === 'entry' ? Number(unitCost) : 0,
        p_movement_date: movementDate,
        p_description: description.trim(),
      })
      if (error) throw error
      setMessage('Movimentação salva. Novo saldo: ' + number(Number(data)) + ' kg.')
      setQuantity('')
      setUnitCost('')
      setDescription('')
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível registrar a movimentação.')
    } finally {
      setSaving(false)
    }
  }

  async function removeMaterial(item: Material) {
    const action = item.stock_kg > 0
      ? 'O saldo precisa ser zerado primeiro.'
      : 'O item será excluído se não tiver histórico; se tiver movimentações, será arquivado para preservar o histórico.'
    if (!window.confirm('Excluir/arquivar ' + item.name + '?\n\n' + action)) return
    setSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase.rpc('delete_raw_material', { p_raw_material_id: item.id })
      if (error) throw error
      setMessage(data === 'archived'
        ? 'Matéria-prima arquivada. O histórico de movimentações foi preservado.'
        : 'Matéria-prima excluída.')
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível excluir a matéria-prima.')
    } finally {
      setSaving(false)
    }
  }

  async function restoreMaterial(item: Material) {
    setSaving(true)
    setMessage('')
    try {
      const { error } = await supabase.from('raw_materials').update({ active: true }).eq('id', item.id)
      if (error) throw error
      setMessage('Matéria-prima reativada.')
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível reativar a matéria-prima.')
    } finally {
      setSaving(false)
    }
  }

  async function removeMovement(movement: Movement) {
    if (movement.production_id) return
    if (!window.confirm('Excluir esta movimentação manual? O saldo e o custo médio serão revertidos. Só é permitido excluir a movimentação manual mais recente desta matéria-prima.')) return
    setSaving(true)
    setMessage('')
    try {
      const { error } = await supabase.rpc('delete_stock_movement', { p_movement_id: movement.id })
      if (error) throw error
      setMessage('Movimentação excluída e saldo revertido.')
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível excluir a movimentação.')
    } finally {
      setSaving(false)
    }
  }

  const activeItems = items.filter(item => item.active)
  const lowStock = activeItems.filter(item => Number(item.stock_kg) <= Number(item.minimum_stock_kg)).length
  const inventoryValue = activeItems.reduce((sum, item) => sum + Number(item.stock_kg) * Number(item.cost_per_kg), 0)
  const inventoryKg = activeItems.reduce((sum, item) => sum + Number(item.stock_kg), 0)

  return (
    <div className="module-stack">
      <section className="module-stats">
        <div className="module-stat"><span>Matérias-primas ativas</span><strong>{activeItems.length}</strong></div>
        <div className="module-stat"><span>Itens no estoque mínimo</span><strong>{lowStock}</strong></div>
        <div className="module-stat"><span>Quantidade em estoque</span><strong>{number(inventoryKg / 1000)} ton</strong></div>
        <div className="module-stat"><span>Valor total do estoque</span><strong>{money(inventoryValue)}</strong></div>
      </section>

      <div className="module-columns">
        <section className="content-card module-card">
          <div className="module-card-title"><div><span className="overline">CADASTRO</span><h2>Nova matéria-prima</h2></div><div className="module-icon gold"><Plus size={19} /></div></div>
          <form className="module-form" onSubmit={createMaterial}>
            <label>Nome<input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Milho" required /></label>
            <div className="module-form-row">
              <label>Custo por kg (R$)<input type="number" min="0" step="0.0001" value={cost} onChange={e => setCost(e.target.value)} required /></label>
              <label>Estoque mínimo (kg)<input type="number" min="0" step="0.1" value={minimum} onChange={e => setMinimum(e.target.value)} required /></label>
            </div>
            <button className="primary-button" disabled={saving}><Plus size={16} /> Cadastrar matéria-prima</button>
            <p className="form-hint">O cadastro começa com saldo zero. Use uma entrada para informar o estoque físico inicial.</p>
          </form>
        </section>

        <section className="content-card module-card">
          <div className="module-card-title"><div><span className="overline">MOVIMENTAÇÃO</span><h2>Entrada ou saída</h2></div><div className="module-icon blue"><ArrowDownToLine size={19} /></div></div>
          <form className="module-form" onSubmit={saveMovement}>
            <label>Matéria-prima<select value={materialId} onChange={e => setMaterialId(e.target.value)} required><option value="">Selecione</option>{activeItems.map(item => <option key={item.id} value={item.id}>{item.name} · saldo {number(Number(item.stock_kg))} kg</option>)}</select></label>
            <div className="module-form-row">
              <label>Tipo<select value={movementType} onChange={e => setMovementType(e.target.value as 'entry' | 'exit')}><option value="entry">Entrada</option><option value="exit">Saída</option></select></label>
              <label>Quantidade (kg)<input type="number" min="0.001" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} required /></label>
            </div>
            {movementType === 'entry' && <label>Custo de compra por kg (R$)<input type="number" min="0" step="0.0001" value={unitCost} onChange={e => setUnitCost(e.target.value)} required /></label>}
            <div className="module-form-row">
              <label>Data<input type="date" value={movementDate} onChange={e => setMovementDate(e.target.value)} required /></label>
              <label>Descrição<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Nota, fornecedor..." /></label>
            </div>
            <button className="primary-button" disabled={saving || !activeItems.length}><ArrowUpFromLine size={16} /> Registrar movimentação</button>
          </form>
        </section>
      </div>

      <section className="content-card module-card">
        <div className="module-card-title">
          <div><span className="overline">MOVIMENTAÇÕES RECENTES</span><h2>Histórico de entradas e saídas</h2></div>
          <button className="secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} /> Atualizar</button>
        </div>
        {loading ? <div className="module-empty">Carregando movimentações...</div> : movements.length === 0 ? <div className="module-empty"><ArrowDownToLine size={22} /><strong>Nenhuma movimentação registrada.</strong><span>As entradas, saídas e baixas automáticas aparecerão aqui.</span></div> : (
          <div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Matéria-prima</th><th>Tipo</th><th>Quantidade</th><th>Custo/kg</th><th>Descrição</th><th>Ações</th></tr></thead><tbody>
            {movements.map(movement => <tr key={movement.id}>
              <td>{new Date(movement.movement_date + 'T12:00:00').toLocaleDateString('pt-BR')}</td>
              <td><strong>{movement.raw_materials?.name || 'Matéria-prima'}</strong></td>
              <td><span className={movement.movement_type === 'entry' ? 'table-status ok' : 'table-status warning'}>{movement.movement_type === 'entry' ? 'Entrada' : 'Saída'}</span></td>
              <td>{number(Number(movement.quantity_kg))} kg</td>
              <td>{money(Number(movement.unit_cost))}</td>
              <td>{movement.description || '—'}</td>
              <td>{movement.production_id
                ? <span className="cell-subtitle">Da produção</span>
                : <button type="button" className="small-action danger-text" onClick={() => void removeMovement(movement)} disabled={saving} title="Excluir e reverter saldo"><Trash2 size={14} /> Excluir</button>}
              </td>
            </tr>)}
          </tbody></table></div>
        )}
      </section>

      <section className="content-card module-card">
        <div className="module-card-title">
          <div><span className="overline">SALDOS ATUAIS</span><h2>Estoque de matérias-primas</h2></div>
          <div className="form-actions-right">
            <button className="secondary-button" type="button" onClick={() => setShowArchived(value => !value)}>{showArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}{showArchived ? 'Ocultar arquivadas' : 'Mostrar arquivadas'}</button>
            <button className="secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} /> Atualizar</button>
          </div>
        </div>
        {loading ? <div className="module-empty">Carregando estoque...</div> : items.length === 0 ? <div className="module-empty"><Wheat size={23} /><strong>Nenhuma matéria-prima cadastrada.</strong><span>Cadastre o primeiro item para começar.</span></div> : (
          <div className="table-scroll"><table className="module-table"><thead><tr><th>Matéria-prima</th><th>Saldo atual</th><th>Estoque mínimo</th><th>Custo/kg</th><th>Valor em estoque</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
            {items.map(item => <tr key={item.id}>
              <td><strong>{item.name}</strong></td>
              <td>{number(Number(item.stock_kg))} kg</td>
              <td>{number(Number(item.minimum_stock_kg))} kg</td>
              <td>{money(Number(item.cost_per_kg))}</td>
              <td>{money(Number(item.stock_kg) * Number(item.cost_per_kg))}</td>
              <td><span className={item.active ? (Number(item.stock_kg) <= Number(item.minimum_stock_kg) ? 'table-status warning' : 'table-status ok') : 'table-status'}>{item.active ? (Number(item.stock_kg) <= Number(item.minimum_stock_kg) ? 'Repor estoque' : 'Normal') : 'Arquivada'}</span></td>
              <td>{item.active
                ? <button type="button" className="small-action danger-text" onClick={() => void removeMaterial(item)} disabled={saving}><Trash2 size={14} /> Excluir</button>
                : <button type="button" className="small-action" onClick={() => void restoreMaterial(item)} disabled={saving}><ArchiveRestore size={14} /> Reativar</button>}
              </td>
            </tr>)}
          </tbody></table></div>
        )}
      </section>
      {message && <div className="module-message" role="status">{message}</div>}
    </div>
  )
}
