import { useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Plus, RefreshCw, Trash2 } from 'lucide-react'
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
      const visibleMaterials = allMaterials.filter(item => item.active)
      const activeMaterials = allMaterials.filter(item => item.active)
      setItems(visibleMaterials)
      setMovements((movementsResult.data || []) as Movement[])
      if (!activeMaterials.some(item => item.id === materialId)) setMaterialId(activeMaterials[0]?.id || '')
    }
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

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

  return (
    <div className="module-stack">
      <section className="module-stats">
        <div className="module-stat"><span>Matérias-primas ativas</span><strong>{activeItems.length}</strong></div>
        <div className="module-stat"><span>Itens no estoque mínimo</span><strong>{lowStock}</strong></div>
        <div className="module-stat"><span>Quantidade em estoque</span><strong>{number(inventoryKg / 1000)} ton</strong></div>
        <div className="module-stat"><span>Valor total do estoque</span><strong>{money(inventoryValue)}</strong></div>
      </section>

      <div className="module-columns">
        {message && <div className="module-message" role="status">{message}</div>}
    </div>
  )
}
