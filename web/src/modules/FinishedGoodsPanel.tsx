import { useEffect, useState } from 'react'
import { Boxes, RefreshCw, Truck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type FinishedRow = {
  product_id:string
  quantity_bags:number
  products:{name:string;brand:string;bag_weight_kg:number}|null
}
type FinishedMovement = {
  id:string
  movement_date:string
  movement_type:string
  quantity_bags:number
  description:string
  products:{name:string}|null
}
const number=(value:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(value)
const dateLabel=(value:string)=>new Date(value+'T12:00:00').toLocaleDateString('pt-BR')

export default function FinishedGoodsPanel({compact=false}:{compact?:boolean}) {
  const [rows,setRows]=useState<FinishedRow[]>([])
  const [movements,setMovements]=useState<FinishedMovement[]>([])
  const [loading,setLoading]=useState(true)
  const [message,setMessage]=useState('')
  async function load() {
    setLoading(true)
    const db=supabase as any
    const [stockResult,movementResult]=await Promise.all([
      db.from('finished_goods_stock').select('product_id,quantity_bags,products(name,brand,bag_weight_kg)').order('product_id'),
      db.from('finished_goods_movements').select('id,movement_date,movement_type,quantity_bags,description,products(name)')
        .order('movement_date',{ascending:false}).order('created_at',{ascending:false}).limit(8),
    ])
    if(stockResult.error||movementResult.error) setMessage(stockResult.error?.message||movementResult.error?.message||'Não foi possível carregar os produtos acabados.')
    else {
      setRows((stockResult.data||[]) as FinishedRow[])
      setMovements((movementResult.data||[]) as FinishedMovement[])
      setMessage('')
    }
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const totalBags=rows.reduce((sum,row)=>sum+Number(row.quantity_bags),0)
  const totalKg=rows.reduce((sum,row)=>sum+Number(row.quantity_bags)*Number(row.products?.bag_weight_kg||0),0)
  return <section className="content-card module-card finished-goods-panel">
    <div className="module-card-title">
      <div><span className="overline">ESTOQUE DE PRODUTOS ACABADOS</span><h2>Produtos disponíveis para pedidos</h2></div>
      <div className="form-actions-right"><div className="finished-goods-total"><strong>{number(totalBags)}</strong><span>sacos · {number(totalKg)} kg</span></div><button type="button" className="secondary-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
    </div>
    {loading?<div className="module-empty">Carregando estoque acabado...</div>:rows.length===0?<div className="module-empty"><Boxes size={22}/><strong>Nenhum produto cadastrado.</strong><span>Cadastre produtos e registre produções para formar o estoque acabado.</span></div>:(
      <div className="finished-goods-grid">
        {rows.map(row=><article className="finished-goods-item" key={row.product_id}>
          <div className="finished-goods-icon"><Boxes size={17}/></div>
          <div className="finished-goods-name"><strong>{row.products?.name||'Produto'}</strong><small>{row.products?.brand||''} · {number(Number(row.products?.bag_weight_kg||0))} kg/saco</small></div>
          <div className="finished-goods-quantity"><strong>{number(Number(row.quantity_bags))}</strong><small>sacos</small></div>
          <div className="finished-goods-weight">{number(Number(row.quantity_bags)*Number(row.products?.bag_weight_kg||0))} kg</div>
        </article>)}
      </div>
    )}
    {!compact&&<div className="finished-goods-history">
      <div className="finished-goods-history-title"><strong>Movimentações recentes</strong><span>Produções e baixas por pedido</span></div>
      {movements.length===0?<p className="form-hint">Ainda não há movimentações de produtos acabados.</p>:<div className="table-scroll"><table className="module-table"><thead><tr><th>Data</th><th>Produto</th><th>Movimentação</th><th>Quantidade</th><th>Detalhe</th></tr></thead><tbody>
        {movements.map(item=><tr key={item.id}><td>{dateLabel(item.movement_date)}</td><td><strong>{item.products?.name||'Produto'}</strong></td><td><span className={item.movement_type==='order_out'?'table-status warning':'table-status ok'}>{item.movement_type==='order_out'?'Saída por faturamento':item.movement_type==='production_in'?'Entrada da produção':'Ajuste de estoque'}</span></td><td>{number(Number(item.quantity_bags))} sacos</td><td>{item.description}</td></tr>)}
      </tbody></table></div>}
    </div>}
    <p className="stock-forecast-caption"><Truck size={13} style={{display:'inline',verticalAlign:'-2px',marginRight:5}}/>Ao passar o pedido para <b>Faturado</b>, o sistema baixa o estoque acabado. As etapas “À caminho” e “Entregue” não fazem uma segunda baixa.</p>
    {message&&<div className="notice">{message}</div>}
  </section>
}
