import {useTabDraft} from '../lib/usePersistentDraft'
import {RangeReport,Grid,fmt,br,localDay} from './PrintReport'
import {reportDb,records} from './reportData'
import { useEffect, useMemo, useState } from 'react'
import { Archive, ArchiveRestore, RefreshCw, Trash2, Wheat } from 'lucide-react'
import { supabase } from '../lib/supabase'
import FinishedGoodsPanel from './FinishedGoodsPanel'

type Material = {
  id:string
  name:string
  cost_per_kg:number
  stock_kg:number
  minimum_stock_kg:number
  active:boolean
}
type ExitMovement = {
  raw_material_id:string
  movement_date:string
  quantity_kg:number
}
type ProductionDay = { production_date:string }

function localISO(date:Date) {
  return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')
}
function daysAgo(days:number) {
  const date=new Date()
  date.setDate(date.getDate()-days)
  return localISO(date)
}
const number=(value:number,digits=2)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)
const money=(value:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value)

export default function StockPanel({showActions=true}:{showActions?:boolean}) {
  const [items,setItems]=useState<Material[]>([])
  const [exits,setExits]=useState<ExitMovement[]>([])
  const [productionDays,setProductionDays]=useState<ProductionDay[]>([])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [showArchived,setShowArchived]=useTabDraft('StockPanel.showArchived',false)

  async function load() {
    setLoading(true)
    const [materialsResult,movementsResult,productionDaysResult]=await Promise.all([
      supabase.from('raw_materials').select('id,name,cost_per_kg,stock_kg,minimum_stock_kg,active').order('name'),
      supabase.from('stock_movements').select('raw_material_id,movement_date,quantity_kg')
        .eq('movement_type','exit').gte('movement_date',daysAgo(30)).lte('movement_date',localISO(new Date())),
      supabase.from('production_records').select('production_date')
        .gte('production_date',daysAgo(30)).lte('production_date',localISO(new Date())),
    ])
    if(materialsResult.error||movementsResult.error||productionDaysResult.error) {
      setMessage(materialsResult.error?.message||movementsResult.error?.message||productionDaysResult.error?.message||'Não foi possível carregar o estoque.')
    } else {
      setItems((materialsResult.data||[]) as Material[])
      setExits((movementsResult.data||[]) as ExitMovement[])
      setProductionDays((productionDaysResult.data||[]) as ProductionDay[])
      setMessage('')
    }
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const consumption=useMemo(()=>{
    const grouped=new Map<string,{total:number;days:Set<string>}>()
    for(const movement of exits) {
      const value=grouped.get(movement.raw_material_id)||{total:0,days:new Set<string>()}
      value.total+=Number(movement.quantity_kg)
      value.days.add(movement.movement_date)
      grouped.set(movement.raw_material_id,value)
    }
    const result=new Map<string,{average:number|null;days:number;total:number}>()
    const operatingDays=new Set(productionDays.map(item=>item.production_date)).size
    for(const item of items) {
      const value=grouped.get(item.id)
      result.set(item.id,{
        average:value&&value.days.size>0&&operatingDays>0?value.total/operatingDays:null,
        days:operatingDays,
        total:value?.total||0,
      })
    }
    return result
  },[items,exits,productionDays])

  async function removeMaterial(item:Material) {
    const action=item.stock_kg>0
      ? 'O saldo precisa ser zerado primeiro.'
      : 'Se já houver movimentações, será arquivada para preservar o histórico.'
    if(!window.confirm('Excluir/arquivar '+item.name+'?\n\n'+action))return
    setSaving(true);setMessage('')
    try {
      const {data,error}=await supabase.rpc('delete_raw_material',{p_raw_material_id:item.id})
      if(error)throw error
      setMessage(data==='archived'?'Matéria-prima arquivada. Histórico preservado.':'Matéria-prima excluída.')
      await load()
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Não foi possível excluir a matéria-prima.')
    } finally {setSaving(false)}
  }

  async function restoreMaterial(item:Material) {
    setSaving(true);setMessage('')
    try {
      const {error}=await supabase.from('raw_materials').update({active:true}).eq('id',item.id)
      if(error)throw error
      setMessage('Matéria-prima reativada.')
      await load()
    } catch(error) {
      setMessage(error instanceof Error?error.message:'Não foi possível reativar a matéria-prima.')
    } finally {setSaving(false)}
  }

  const activeItems=items.filter(item=>item.active)
  const visibleItems=showActions&&showArchived?items:activeItems
  const inventoryValue=activeItems.reduce((sum,item)=>sum+Number(item.stock_kg)*Number(item.cost_per_kg),0)
  const inventoryKg=activeItems.reduce((sum,item)=>sum+Number(item.stock_kg),0)
  const lowStock=activeItems.filter(item=>Number(item.stock_kg)<=Number(item.minimum_stock_kg)).length

  return <div className="module-stack"><section className="content-card module-card stock-panel">
    <div className="module-card-title">
      <div><span className="overline">SALDOS ATUAIS</span><h2>Estoque de matérias-primas</h2></div>
      <div className="form-actions-right">
        {showActions&&<button className="secondary-button" type="button" onClick={()=>setShowArchived(value=>!value)}>{showArchived?<ArchiveRestore size={15}/>:<Archive size={15}/>} {showArchived?'Ocultar arquivadas':'Mostrar arquivadas'}</button>}
        <button className="secondary-button" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button>
      </div>
    </div>
    {showActions&&<RangeReport title="Posição de estoque" build={async(a,b)=>{
      const [materials,goods,raw,finished]=await Promise.all([
        records(reportDb.from('raw_materials').select('*').order('name')),
        records(reportDb.from('finished_goods_stock').select('product_id,quantity_bags,products(name,bag_weight_kg)'),'product_id'),
        records(reportDb.from('stock_movements').select('movement_date,movement_type,quantity_kg,unit,raw_materials(name)').gte('movement_date',a).lte('movement_date',b).order('movement_date')),
        records(reportDb.from('finished_goods_movements').select('movement_date,movement_type,quantity_bags,description,products(name)').gte('movement_date',a).lte('movement_date',b).order('movement_date'))
      ])
      return <><h3>Saldos atuais em {br(localDay())}</h3>
        <Grid title="Matérias-primas e insumos" columns={['Material','Unidade','Saldo','Mínimo','Valor em estoque']} rows={materials.filter(r=>showArchived||r.active).map(r=>[r.name+(r.active?'':' (arquivado)'),r.unit,fmt(r.stock_kg),fmt(r.minimum_stock_kg),money(r.stock_kg*r.cost_per_kg)])}/>
        <Grid title="Produtos acabados" columns={['Produto','Sacos','Peso total (kg)']} rows={goods.map(r=>[r.products?.name,fmt(r.quantity_bags),fmt(r.quantity_bags*r.products?.bag_weight_kg)])}/>
        <Grid title="Materiais · movimentações do período" columns={['Data','Material','Tipo','Quantidade']} rows={raw.map(r=>[br(r.movement_date),r.raw_materials?.name,r.movement_type==='entry'?'Entrada':'Saída',fmt(r.quantity_kg)+' '+r.unit])}/>
        <Grid title="Produtos acabados · movimentações do período" columns={['Data','Produto','Tipo','Descrição','Sacos']} rows={finished.map(r=>[br(r.movement_date),r.products?.name,r.movement_type==='order_out'?'Saída':r.movement_type==='production_in'?'Entrada':'Ajuste',r.description,fmt(r.quantity_bags)])}/></>
    }}/>}
    <div className="stock-kpi-strip">
      <div><span>Itens ativos</span><strong>{activeItems.length}</strong></div>
      <div><span>Estoque mínimo</span><strong>{lowStock}</strong></div>
      <div><span>Quantidade total</span><strong>{number(inventoryKg/1000)} ton</strong></div>
      <div><span>Valor total em estoque</span><strong>{money(inventoryValue)}</strong></div>
    </div>
    {loading?<div className="module-empty">Carregando estoque...</div>:visibleItems.length===0?<div className="module-empty"><Wheat size={23}/><strong>Nenhuma matéria-prima cadastrada.</strong></div>:(
      <div className="table-scroll">
        <table className="module-table stock-table">
          <thead><tr><th>Matéria-prima</th><th>Saldo atual</th><th>Estoque mínimo</th><th>Custo/kg</th><th>Valor em estoque</th><th>Situação</th><th>Previsão de consumo</th>{showActions&&<th>Ações</th>}</tr></thead>
          <tbody>{visibleItems.map(item=>{
            const usage=consumption.get(item.id)
            const average=usage?.average??null
            const daysLeft=average&&average>0?Number(item.stock_kg)/average:null
            const low=Number(item.stock_kg)<=Number(item.minimum_stock_kg)
            return <tr key={item.id}>
              <td><strong>{item.name}</strong></td>
              <td>{number(Number(item.stock_kg))} kg</td>
              <td>{number(Number(item.minimum_stock_kg))} kg</td>
              <td>{money(Number(item.cost_per_kg))}</td>
              <td>{money(Number(item.stock_kg)*Number(item.cost_per_kg))}</td>
              <td><span className={item.active?(low?'table-status warning':'table-status ok'):'table-status'}>{item.active?(low?'Repor estoque':'Normal'):'Arquivada'}</span></td>
              <td>
                <div className="stock-forecast-trigger" tabIndex={0}>
                  <strong className={daysLeft!==null&&daysLeft<=7?'forecast-warning':''}>{daysLeft===null?'Sem histórico':number(daysLeft,1)+' dias'}</strong>
                  <div className="stock-forecast-popover">
                    <strong>Previsão de reposição · {item.name}</strong>
                    <span>Saldo disponível: {number(Number(item.stock_kg))} kg</span>
                    {average===null
                      ? <p>Não há saídas registradas nos últimos 30 dias. Ainda não existe uma média confiável para prever a duração deste estoque.</p>
                      : <>
                          <span>Média por dia com produção: {number(average)} kg/dia</span>
                          <span>Total consumido no período: {number(usage?.total||0)} kg</span>
                          <span>Dias com produção no período: {usage?.days||0}</span>
                          <p>Com base no ritmo observado nos últimos 30 dias, o saldo atual cobre aproximadamente <b>{number(daysLeft||0,1)} dias de consumo</b>. A estimativa considera dias com produção, não dias corridos.</p>
                        </>}
                  </div>
                </div>
              </td>
              {showActions&&<td>{item.active
                ? <button type="button" className="small-action danger-text" onClick={()=>void removeMaterial(item)} disabled={saving}><Trash2 size={14}/> Excluir</button>
                : <button type="button" className="small-action" onClick={()=>void restoreMaterial(item)} disabled={saving}><ArchiveRestore size={14}/> Reativar</button>}</td>}
            </tr>
          })}</tbody>
        </table>
      </div>
    )}
    <p className="stock-forecast-caption">A previsão usa as saídas registradas nos últimos 30 dias e divide pelos dias com produção registrados nesse período. Passe o cursor sobre a estimativa para ver a memória do cálculo.</p>
    {message&&<div className="module-message">{message}</div>}
  </section><FinishedGoodsPanel /></div>
}
