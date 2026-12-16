import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, Dispatch, FormEvent, ReactNode, SetStateAction } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Download,
  Droplets,
  FileInput,
  FileOutput,
  Gauge,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  List,
  Mail,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Settings2,
  Trash2,
  Truck,
  Upload,
  Wallet,
  X,
} from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import type { Json } from './types/database'

type Category = 'granel' | 'fracionado'
type MovementType = 'entrada' | 'saida'
type DeliveryStatus = 'a confirmar' | 'confirmada' | 'parcial' | 'cancelada'

type Product = {
  id: string
  name: string
  category: Category
  unit: string
  oilKgPerUnit: number | null
  active: boolean
  openingStockId?: string | null
}

type Movement = {
  id: string
  date: string
  type: MovementType
  category: Category
  product: string
  quantity: number
  unit: string
  unitPrice: number | null
  amount: number | null
  counterparty: string | null
  contract: string | null
  payment: string | null
  document: string | null
  order: string | null
  driver: string | null
  lossKg: number | null
  notes: string | null
  sourceSheet?: string | null
  sourceRow?: number | null
  sourceType?: string | null
  sourceProduct?: string | null
  sourceAmount?: number | null
  receivedQuantity?: number | null
  nfQuantity?: number | null
}

type ProductionEntry = {
  id: string
  date: string
  product: string
  quantity: number
  unit: string
  kgPerUnit: number
  sourceSheet?: string | null
  sourceRow?: number | null
  sourceNote?: string | null
  notes?: string | null
}

type Delivery = {
  id: string
  date: string
  customer: string
  product: string
  quantityKg: number
  status: DeliveryStatus
  notes: string | null
  sourceSheet?: string | null
  sourceRow?: number | null
}

type StockSnapshot = {
  id: string
  product: string
  sourceProduct?: string
  category: Category
  unit: string
  quantity: number
  asOf: string
  sourceSheet?: string | null
  sourceRow?: number | null
}

type OpeningBalance = {
  id: string
  product: string
  category: 'granel'
  unit: string
  quantity: number
  asOf: string
  sourceLabel: string | null
  sourceSheet?: string | null
  sourceRow?: number | null
  notes?: string | null
}

type WorkspaceState = {
  products: Product[]
  movements: Movement[]
  production: ProductionEntry[]
  deliveries: Delivery[]
  stockSnapshots: StockSnapshot[]
  openingBalances: OpeningBalance[]
}
type AdminProfile = { id: string; full_name: string; role: string; active: boolean }

type TabId = 'overview' | 'bulk' | 'fractioned' | 'production' | 'deliveries' | 'movements' | 'products' | 'files'
type EditorKind = 'movement' | 'production' | 'delivery' | 'product'
type EditorPayload =
  | { kind: 'movement'; record: Movement }
  | { kind: 'production'; record: ProductionEntry }
  | { kind: 'delivery'; record: Delivery }
  | { kind: 'product'; record: Product; stockQuantity: number; asOf: string }
type EditorRef = { kind: EditorKind; id?: string }
type ImportBundle = Partial<WorkspaceState>
type ExcelRowLike = {
  eachCell: (callback: (cell: { value: unknown }, column: number) => void) => void
  height?: number
  font?: unknown
  fill?: unknown
  alignment?: unknown
}
type ExcelWorksheetLike = {
  name: string
  rowCount: number
  columns: { width?: number }[]
  views: unknown[]
  autoFilter?: unknown
  getCell: (row: number, column: number) => { value: unknown }
  getRow: (row: number) => ExcelRowLike
  getColumn: (column: number) => { width?: number }
  addRow: (values: unknown[]) => unknown
  addRows: (values: unknown[][]) => unknown
}
type ExcelWorkbookLike = {
  worksheets: ExcelWorksheetLike[]
  xlsx: {
    load: (data: ArrayBuffer) => Promise<void>
    writeBuffer: () => Promise<ArrayBuffer | Uint8Array>
  }
  creator?: string
  subject?: string
  title?: string
  created?: Date
  addWorksheet: (name: string) => ExcelWorksheetLike
}

declare global {
  interface Window {
    ExcelJS?: { Workbook: new () => ExcelWorkbookLike }
  }
}

const navigation: { id: TabId; label: string; section: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Visão geral', section: 'GESTÃO', icon: LayoutDashboard },
  { id: 'bulk', label: 'Óleo a granel', section: 'ESTOQUE', icon: Droplets },
  { id: 'fractioned', label: 'Fracionados', section: 'ESTOQUE', icon: Boxes },
  { id: 'production', label: 'Envase diário', section: 'OPERAÇÃO', icon: Gauge },
  { id: 'deliveries', label: 'Entregas previstas', section: 'COMERCIAL', icon: Truck },
  { id: 'movements', label: 'Movimentações', section: 'COMERCIAL', icon: List },
  { id: 'products', label: 'Produtos e saldos', section: 'CADASTROS', icon: Package },
  { id: 'files', label: 'Importar / exportar', section: 'ARQUIVOS', icon: FileInput },
]

function normalizeWorkspaceState(value: unknown): WorkspaceState {
  const parsed = value && typeof value === 'object' ? value as Partial<WorkspaceState> : {}
  return {
    products: Array.isArray(parsed.products) ? parsed.products : [],
    movements: Array.isArray(parsed.movements) ? parsed.movements : [],
    production: Array.isArray(parsed.production) ? parsed.production : [],
    deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
    stockSnapshots: Array.isArray(parsed.stockSnapshots) ? parsed.stockSnapshots : [],
    openingBalances: Array.isArray(parsed.openingBalances) ? parsed.openingBalances : [],
  }
}

function makeId(prefix: string) {
  const randomPart = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2)
  return prefix + '-' + randomPart
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function slug(value: string) {
  return normalize(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function canonicalProductName(raw: string) {
  const value = normalize(raw)
  if (value.includes('oleo de soja refinado')) return 'Óleo de soja refinado'
  if (value.includes('oleo de soja degomado')) return 'Óleo de soja degomado'
  if (value.includes('margarina 24')) return 'Margarina 24 kg SINA 80% com sal'
  if (value.startsWith('pet oleo de soja') || value.startsWith('pet oleo')) return 'PET óleo de soja 4×4,5 L'
  if (value.startsWith('bb oleo de soja')) return 'BB óleo de soja 18 L'
  if (value.startsWith('balde margarina')) return 'Balde margarina 14,5 kg SINA 50%'
  if (value.startsWith('bb oleo de algod')) return 'BB óleo de algodão 18 L'
  if (value.startsWith('racao')) return 'Ração Timão Mantiqueira 15kg'
  return raw.trim()
}

function extractCounterparty(order: string | null, type: MovementType) {
  if (!order) return null
  if (type === 'entrada') return order
  return order.replace(/^Pedido\s+\d+\s*/i, '').trim() || order
}

function unitForProduct(name: string) {
  const value = normalize(name)
  if (value.includes('oleo de soja refinado') || value.includes('oleo de soja degomado')) return 'kg'
  if (value.includes('margarina 24')) return 'cx'
  if (value.includes('racao')) return 'pct'
  return 'un'
}

function localDate(value = new Date()) {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}

function formatDate(value: string) {
  if (!value) return '—'
  const parts = value.slice(0, 10).split('-').map(Number)
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return value
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(new Date(parts[0], parts[1] - 1, parts[2]))
}

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
}

function formatCurrency(value: number | null) {
  if (value === null || !Number.isFinite(value)) return 'Não informado'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 }).format(value)
}

function formatQuantity(value: number, unit: string, digits?: number) {
  const decimals = digits ?? (Math.abs(value % 1) > 0.0001 ? 1 : 0)
  return formatNumber(value, decimals) + ' ' + unit
}

function formatTonnes(valueKg: number) {
  return formatNumber(valueKg / 1000, 2) + ' t'
}

function getLocalToday() {
  return localDate(new Date())
}

function getMonths(state: WorkspaceState) {
  const values = [
    ...state.movements.map(item => item.date),
    ...state.production.map(item => item.date),
    ...state.deliveries.map(item => item.date),
  ]
    .filter(Boolean)
    .map(value => value.slice(0, 7))
  return Array.from(new Set(values)).sort((a, b) => b.localeCompare(a))
}

function inPeriod(date: string, period: string) {
  return period === 'all' || date.startsWith(period)
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}

function stockForProduct(product: Product, state: WorkspaceState) {
  if (product.category === 'granel') {
    const opening = state.openingBalances.find(item => normalize(item.product) === normalize(product.name))
    const base = opening?.quantity ?? 0
    const moveDelta = sum(state.movements
      .filter(item => item.category === 'granel' && normalize(item.product) === normalize(product.name))
      .map(item => item.type === 'entrada' ? item.quantity : -item.quantity))
    const packagedKg = normalize(product.name).includes('oleo de soja refinado')
      ? sum(state.production.map(item => item.quantity * item.kgPerUnit))
      : 0
    return base + moveDelta - packagedKg
  }
  const snapshot = state.stockSnapshots.find(item => normalize(item.product) === normalize(product.name))
  const base = snapshot?.quantity ?? 0
  if (!snapshot) return base
  const laterDelta = sum(state.movements
    .filter(item =>
      item.category === 'fracionado' &&
      normalize(item.product) === normalize(product.name) &&
      item.date > snapshot.asOf)
    .map(item => item.type === 'entrada' ? item.quantity : -item.quantity))
  return base + laterDelta
}

function createProductRecord(name: string, category: Category, unit: string, oilKgPerUnit: number | null): Product {
  return { id: 'product-' + slug(name), name, category, unit, oilKgPerUnit, active: true }
}

function upsertById<T extends { id: string }>(current: T[], incoming: T[]) {
  const records = new Map(current.map(item => [item.id, item]))
  incoming.forEach(item => records.set(item.id, item))
  return Array.from(records.values())
}

type ExcelValue = string | number | Date | null

function cellValue(value: unknown): ExcelValue {
  if (value instanceof Date) return value
  if (typeof value === 'number' || typeof value === 'string') return value
  if (value && typeof value === 'object' && 'result' in value) {
    return cellValue((value as { result?: unknown }).result)
  }
  if (value && typeof value === 'object' && 'text' in value) {
    return String((value as { text: unknown }).text)
  }
  if (value && typeof value === 'object' && 'richText' in value) {
    const parts = (value as { richText?: { text: string }[] }).richText ?? []
    return parts.map(part => part.text).join('')
  }
  return null
}

function cellText(value: unknown) {
  const raw = cellValue(value)
  return raw === null ? '' : String(raw).trim()
}

function cellNumber(value: unknown): number | null {
  const raw = cellValue(value)
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw !== 'string' || raw.trim() === '') return null
  const parsed = Number(raw.replace(/\s/g, '').replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function parseDateValue(value: unknown, defaultYear = 2026) {
  const raw = cellValue(value)
  if (raw instanceof Date) {
    return String(raw.getUTCFullYear()).padStart(4, '0') + '-' +
      String(raw.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(raw.getUTCDate()).padStart(2, '0')
  }
  if (typeof raw === 'number') {
    const date = new Date(Date.UTC(1899, 11, 30) + raw * 86_400_000)
    return localDate(date)
  }
  if (typeof raw !== 'string' || raw.trim() === '') return ''
  const text = raw.trim()
  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (isoMatch) return isoMatch[1] + '-' + isoMatch[2].padStart(2, '0') + '-' + isoMatch[3].padStart(2, '0')
  const brMatch = text.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/)
  if (brMatch) {
    let year = brMatch[3] ? Number(brMatch[3]) : defaultYear
    if (year < 100) year += 2000
    return String(year).padStart(4, '0') + '-' + brMatch[2].padStart(2, '0') + '-' + brMatch[1].padStart(2, '0')
  }
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? '' : localDate(parsed)
}

function sourceRowId(prefix: string, date: string, row: number) {
  return 'source-' + prefix + '-' + date + '-row-' + row
}

function parseOriginalWorkbook(workbook: ExcelWorkbookLike): ImportBundle | null {
  const find = (part: string) => workbook.worksheets.find(sheet => normalize(sheet.name).replace(/\s/g, '').includes(part))
  const fractionedSheet = find('estoquefracionados')
  const bulkSheet = find('estoquegranel')
  const productionSheet = find('producao')
  if (!fractionedSheet && !bulkSheet && !productionSheet) return null

  const movements: Movement[] = []
  const production: ProductionEntry[] = []
  const deliveries: Delivery[] = []
  const stockSnapshots: StockSnapshot[] = []
  const openingBalances: OpeningBalance[] = []
  const products = new Map<string, Product>()

  if (fractionedSheet) {
    for (let row = 2; row <= fractionedSheet.rowCount; row += 1) {
      const date = parseDateValue(fractionedSheet.getCell(row, 1).value)
      const rawProduct = cellText(fractionedSheet.getCell(row, 7).value)
      if (!date || !rawProduct) continue
      const rawType = cellText(fractionedSheet.getCell(row, 2).value)
      const type: MovementType = normalize(rawType) === 'entrada' ? 'entrada' : 'saida'
      const product = canonicalProductName(rawProduct)
      const quantity = cellNumber(fractionedSheet.getCell(row, 8).value) ?? 0
      const rawPrice = cellNumber(fractionedSheet.getCell(row, 9).value)
      const unitPrice = type === 'entrada' && rawPrice === 0 ? null : rawPrice
      const order = cellText(fractionedSheet.getCell(row, 6).value) || null
      movements.push({
        id: sourceRowId('frac', date, row),
        date,
        type,
        category: 'fracionado',
        product,
        quantity,
        unit: unitForProduct(product),
        unitPrice,
        amount: unitPrice === null ? null : quantity * unitPrice,
        counterparty: extractCounterparty(order, type),
        contract: cellText(fractionedSheet.getCell(row, 3).value) || null,
        payment: cellText(fractionedSheet.getCell(row, 4).value) || null,
        document: cellText(fractionedSheet.getCell(row, 5).value) || null,
        order,
        driver: null,
        lossKg: null,
        notes: type === 'entrada' && unitPrice === null ? 'Preço de compra não informado na planilha; a célula VALOR está zerada.' : null,
        sourceSheet: fractionedSheet.name.trim(),
        sourceRow: row,
        sourceType: rawType,
        sourceProduct: rawProduct,
        sourceAmount: cellNumber(fractionedSheet.getCell(row, 10).value),
      })
    }
    const snapshotDate = parseDateValue(fractionedSheet.getCell(1, 15).value) || '2026-12-10'
    for (let row = 3; row <= 8; row += 1) {
      const rawProduct = cellText(fractionedSheet.getCell(row, 13).value)
      if (!rawProduct) continue
      const product = canonicalProductName(rawProduct)
      const category = 'fracionado' as const
      const unit = cellText(fractionedSheet.getCell(row, 14).value) || unitForProduct(product)
      const quantity = cellNumber(fractionedSheet.getCell(row, 15).value) ?? 0
      stockSnapshots.push({
        id: 'source-snapshot-' + snapshotDate + '-row-' + row,
        product,
        sourceProduct: rawProduct,
        category,
        unit,
        quantity,
        asOf: snapshotDate,
        sourceSheet: fractionedSheet.name.trim(),
        sourceRow: row,
      })
      products.set(slug(product), createProductRecord(product, category, unit, product === 'BB óleo de soja 18 L' ? 16.35 : null))
    }
  }

  if (bulkSheet) {
    for (const row of [2, 19]) {
      const rawLabel = cellText(bulkSheet.getCell(row, 5).value)
      const quantity = cellNumber(bulkSheet.getCell(row, 6).value)
      if (quantity === null) continue
      const product = row === 2 ? 'Óleo de soja refinado' : 'Óleo de soja degomado'
      openingBalances.push({
        id: 'source-opening-' + slug(product) + '-2026-12-01-row-' + row,
        product,
        category: 'granel',
        unit: 'kg',
        quantity,
        asOf: '2026-12-01',
        sourceLabel: rawLabel,
        sourceSheet: bulkSheet.name,
        sourceRow: row,
        notes: row === 19 ? 'A planilha mantém esse saldo no fechamento de dezembro sem movimentações adicionais registradas.' : null,
      })
      products.set(slug(product), createProductRecord(product, 'granel', 'kg', null))
    }

    for (let row = 3; row <= bulkSheet.rowCount; row += 1) {
      const date = parseDateValue(bulkSheet.getCell(row, 1).value)
      const rawProduct = cellText(bulkSheet.getCell(row, 5).value)
      if (!date || !rawProduct) continue
      const product = canonicalProductName(rawProduct)
      const rawType = cellText(bulkSheet.getCell(row, 2).value)
      const type: MovementType = normalize(rawType) === 'entrada' ? 'entrada' : 'saida'
      const quantity = cellNumber(bulkSheet.getCell(row, 7).value) ?? cellNumber(bulkSheet.getCell(row, 6).value) ?? 0
      const rawPrice = cellNumber(bulkSheet.getCell(row, 9).value)
      const unitPrice = rawPrice === 0 ? null : rawPrice
      movements.push({
        id: sourceRowId('bulk', date, row),
        date,
        type,
        category: 'granel',
        product,
        quantity,
        unit: 'kg',
        unitPrice,
        amount: unitPrice === null ? null : quantity * unitPrice,
        counterparty: cellText(bulkSheet.getCell(row, 4).value) || null,
        contract: null,
        payment: null,
        document: cellText(bulkSheet.getCell(row, 3).value) || null,
        order: cellText(bulkSheet.getCell(row, 3).value) || null,
        driver: cellText(bulkSheet.getCell(row, 11).value) || null,
        lossKg: cellNumber(bulkSheet.getCell(row, 8).value),
        notes: cellText(bulkSheet.getCell(row, 12).value) || null,
        sourceSheet: bulkSheet.name,
        sourceRow: row,
        sourceType: rawType,
        sourceProduct: rawProduct,
        receivedQuantity: cellNumber(bulkSheet.getCell(row, 6).value),
        nfQuantity: cellNumber(bulkSheet.getCell(row, 7).value),
        sourceAmount: cellNumber(bulkSheet.getCell(row, 10).value),
      })
    }

    const noteDateYear = 2026
    for (let row = 54; row <= bulkSheet.rowCount; row += 1) {
      const raw = cellText(bulkSheet.getCell(row, 4).value)
      const match = raw.match(/(\d+(?:[.,]\d+)?)\s*tons?\s+(.+?)\s*\*\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i)
      if (!match) continue
      const date = parseDateValue(match[3], noteDateYear)
      if (!date) continue
      const product = 'Óleo de soja refinado'
      deliveries.push({
        id: sourceRowId('delivery', date, row),
        date,
        customer: match[2].trim(),
        product,
        quantityKg: Number(match[1].replace(',', '.')) * 1000,
        status: 'a confirmar',
        notes: raw,
        sourceSheet: bulkSheet.name,
        sourceRow: row,
      })
    }
  }

  if (productionSheet) {
    let kgPerUnit = 16.35
    const oilFormula = cellText(productionSheet.getCell(3, 8).value)
    const factorMatch = oilFormula.match(/\*\s*([\d.,]+)/)
    if (factorMatch) kgPerUnit = Number(factorMatch[1].replace(',', '.'))
    for (let row = 3; row <= 33; row += 1) {
      const date = parseDateValue(productionSheet.getCell(row, 1).value)
      const rawProduct = cellText(productionSheet.getCell(row, 2).value)
      const quantity = cellNumber(productionSheet.getCell(row, 6).value)
      if (!date || !rawProduct || quantity === null) continue
      const product = canonicalProductName(rawProduct)
      const noteCell = cellValue(productionSheet.getCell(row, 7).value)
      production.push({
        id: sourceRowId('prod', date, row),
        date,
        product,
        quantity,
        unit: 'un',
        kgPerUnit,
        sourceSheet: productionSheet.name,
        sourceRow: row,
        sourceNote: typeof noteCell === 'string' && !noteCell.startsWith('=') ? noteCell : null,
      })
      if (!products.has(slug(product))) products.set(slug(product), createProductRecord(product, 'fracionado', 'un', kgPerUnit))
    }
  }

  if (fractionedSheet) {
    const rawRation = cellText(fractionedSheet.getCell(8, 13).value)
    if (rawRation) {
      const name = canonicalProductName(rawRation)
      products.set(slug(name), createProductRecord(name, 'fracionado', 'pct', null))
    }
  }

  return {
    movements,
    production,
    deliveries,
    stockSnapshots,
    openingBalances,
    products: Array.from(products.values()),
  }
}

function parseExportWorkbook(workbook: ExcelWorkbookLike): ImportBundle | null {
  const normalizedSheet = (name: string) => normalize(name)
  const movementSheet = workbook.worksheets.find(sheet => normalizedSheet(sheet.name) === 'movimentacoes')
  const productionSheet = workbook.worksheets.find(sheet => normalizedSheet(sheet.name) === 'envase diario')
  const deliverySheet = workbook.worksheets.find(sheet => normalizedSheet(sheet.name) === 'entregas')
  const stockSheet = workbook.worksheets.find(sheet => normalizedSheet(sheet.name) === 'saldos')
  const productSheet = workbook.worksheets.find(sheet => normalizedSheet(sheet.name) === 'produtos')
  if (!movementSheet && !productionSheet && !deliverySheet && !stockSheet && !productSheet) return null

  const headerMap = (sheet: ExcelWorksheetLike | undefined) => {
    const map = new Map<string, number>()
    if (!sheet) return map
    sheet.getRow(1).eachCell((cell, column) => map.set(normalize(cellText(cell.value)), column))
    return map
  }
  const get = (sheet: ExcelWorksheetLike, row: number, map: Map<string, number>, names: string[]) => {
    for (const name of names) {
      const column = map.get(normalize(name))
      if (column) return sheet.getCell(row, column).value
    }
    return null
  }
  const movements: Movement[] = []
  const production: ProductionEntry[] = []
  const deliveries: Delivery[] = []
  const stockSnapshots: StockSnapshot[] = []
  const openingBalances: OpeningBalance[] = []
  const products: Product[] = []

  if (movementSheet) {
    const map = headerMap(movementSheet)
    for (let row = 2; row <= movementSheet.rowCount; row += 1) {
      const productRaw = cellText(get(movementSheet, row, map, ['Produto']))
      const date = parseDateValue(get(movementSheet, row, map, ['Data']))
      if (!productRaw || !date) continue
      const product = canonicalProductName(productRaw)
      const typeRaw = normalize(cellText(get(movementSheet, row, map, ['Tipo'])))
      const type: MovementType = typeRaw === 'entrada' ? 'entrada' : 'saida'
      const categoryRaw = normalize(cellText(get(movementSheet, row, map, ['Categoria'])))
      const category: Category = categoryRaw === 'granel' ? 'granel' : 'fracionado'
      const quantity = cellNumber(get(movementSheet, row, map, ['Quantidade'])) ?? 0
      const unitPrice = cellNumber(get(movementSheet, row, map, ['Preço unitário', 'Valor unitário']))
      const amount = cellNumber(get(movementSheet, row, map, ['Valor total', 'Total']))
      movements.push({
        id: cellText(get(movementSheet, row, map, ['ID'])) || makeId('movement'),
        date,
        type,
        category,
        product,
        quantity,
        unit: cellText(get(movementSheet, row, map, ['Unidade'])) || unitForProduct(product),
        unitPrice,
        amount: amount ?? (unitPrice === null ? null : quantity * unitPrice),
        counterparty: cellText(get(movementSheet, row, map, ['Cliente / fornecedor'])) || null,
        contract: cellText(get(movementSheet, row, map, ['Contrato'])) || null,
        payment: cellText(get(movementSheet, row, map, ['Pagamento'])) || null,
        document: cellText(get(movementSheet, row, map, ['NF / documento'])) || null,
        order: cellText(get(movementSheet, row, map, ['Pedido'])) || null,
        driver: cellText(get(movementSheet, row, map, ['Motorista'])) || null,
        lossKg: cellNumber(get(movementSheet, row, map, ['Quebra (kg)'])),
        notes: cellText(get(movementSheet, row, map, ['Observações'])) || null,
        sourceSheet: cellText(get(movementSheet, row, map, ['Aba de origem'])) || null,
        sourceRow: cellNumber(get(movementSheet, row, map, ['Linha de origem'])) ?? null,
        receivedQuantity: cellNumber(get(movementSheet, row, map, ['Recebido'])),
        nfQuantity: cellNumber(get(movementSheet, row, map, ['Quantidade NF'])),
      })
    }
  }

  if (productionSheet) {
    const map = headerMap(productionSheet)
    for (let row = 2; row <= productionSheet.rowCount; row += 1) {
      const date = parseDateValue(get(productionSheet, row, map, ['Data']))
      const productRaw = cellText(get(productionSheet, row, map, ['Produto']))
      const quantity = cellNumber(get(productionSheet, row, map, ['Quantidade']))
      if (!date || !productRaw || quantity === null) continue
      const product = canonicalProductName(productRaw)
      production.push({
        id: cellText(get(productionSheet, row, map, ['ID'])) || makeId('production'),
        date,
        product,
        quantity,
        unit: cellText(get(productionSheet, row, map, ['Unidade'])) || 'un',
        kgPerUnit: cellNumber(get(productionSheet, row, map, ['Kg por unidade'])) ?? 16.35,
        sourceSheet: cellText(get(productionSheet, row, map, ['Aba de origem'])) || null,
        sourceRow: cellNumber(get(productionSheet, row, map, ['Linha de origem'])) ?? null,
        sourceNote: cellText(get(productionSheet, row, map, ['Observação da planilha'])) || null,
        notes: cellText(get(productionSheet, row, map, ['Observações'])) || null,
      })
    }
  }

  if (deliverySheet) {
    const map = headerMap(deliverySheet)
    for (let row = 2; row <= deliverySheet.rowCount; row += 1) {
      const date = parseDateValue(get(deliverySheet, row, map, ['Data prevista']))
      const customer = cellText(get(deliverySheet, row, map, ['Cliente']))
      const quantityKg = cellNumber(get(deliverySheet, row, map, ['Quantidade (kg)']))
      if (!date || !customer || quantityKg === null) continue
      const rawStatus = normalize(cellText(get(deliverySheet, row, map, ['Status']))) as DeliveryStatus
      deliveries.push({
        id: cellText(get(deliverySheet, row, map, ['ID'])) || makeId('delivery'),
        date,
        customer,
        product: canonicalProductName(cellText(get(deliverySheet, row, map, ['Produto'])) || 'Óleo de soja refinado'),
        quantityKg,
        status: ['a confirmar', 'confirmada', 'parcial', 'cancelada'].includes(rawStatus) ? rawStatus : 'a confirmar',
        notes: cellText(get(deliverySheet, row, map, ['Observações'])) || null,
        sourceSheet: cellText(get(deliverySheet, row, map, ['Aba de origem'])) || null,
        sourceRow: cellNumber(get(deliverySheet, row, map, ['Linha de origem'])) ?? null,
      })
    }
  }

  if (stockSheet) {
    const map = headerMap(stockSheet)
    for (let row = 2; row <= stockSheet.rowCount; row += 1) {
      const name = cellText(get(stockSheet, row, map, ['Produto']))
      const quantity = cellNumber(get(stockSheet, row, map, ['Quantidade']))
      const kind = normalize(cellText(get(stockSheet, row, map, ['Tipo de saldo'])))
      if (!name || quantity === null) continue
      const product = canonicalProductName(name)
      const category: Category = normalize(cellText(get(stockSheet, row, map, ['Categoria']))) === 'granel' ? 'granel' : 'fracionado'
      const asOf = parseDateValue(get(stockSheet, row, map, ['Data de referência'])) || localDate()
      if (kind === 'abertura' || category === 'granel') {
        openingBalances.push({
          id: cellText(get(stockSheet, row, map, ['ID'])) || makeId('opening'),
          product,
          category: 'granel',
          unit: cellText(get(stockSheet, row, map, ['Unidade'])) || 'kg',
          quantity,
          asOf,
          sourceLabel: cellText(get(stockSheet, row, map, ['Referência'])) || 'Saldo importado',
          sourceSheet: cellText(get(stockSheet, row, map, ['Aba de origem'])) || null,
          sourceRow: cellNumber(get(stockSheet, row, map, ['Linha de origem'])) ?? null,
          notes: cellText(get(stockSheet, row, map, ['Observações'])) || null,
        })
      } else {
        stockSnapshots.push({
          id: cellText(get(stockSheet, row, map, ['ID'])) || makeId('snapshot'),
          product,
          category: 'fracionado',
          unit: cellText(get(stockSheet, row, map, ['Unidade'])) || unitForProduct(product),
          quantity,
          asOf,
          sourceSheet: cellText(get(stockSheet, row, map, ['Aba de origem'])) || null,
          sourceRow: cellNumber(get(stockSheet, row, map, ['Linha de origem'])) ?? null,
        })
      }
    }
  }

  if (productSheet) {
    const map = headerMap(productSheet)
    for (let row = 2; row <= productSheet.rowCount; row += 1) {
      const name = cellText(get(productSheet, row, map, ['Produto']))
      if (!name) continue
      const category: Category = normalize(cellText(get(productSheet, row, map, ['Categoria']))) === 'granel' ? 'granel' : 'fracionado'
      products.push({
        id: cellText(get(productSheet, row, map, ['ID'])) || 'product-' + slug(name),
        name: canonicalProductName(name),
        category,
        unit: cellText(get(productSheet, row, map, ['Unidade'])) || unitForProduct(name),
        oilKgPerUnit: cellNumber(get(productSheet, row, map, ['Kg óleo por unidade'])),
        active: normalize(cellText(get(productSheet, row, map, ['Ativo']))) !== 'nao',
      })
    }
  } else {
    const names = new Map<string, Product>()
    movements.forEach(item => names.set(slug(item.product), createProductRecord(item.product, item.category, item.unit, null)))
    stockSnapshots.forEach(item => names.set(slug(item.product), createProductRecord(item.product, item.category, item.unit, null)))
    openingBalances.forEach(item => names.set(slug(item.product), createProductRecord(item.product, 'granel', 'kg', null)))
    production.forEach(item => {
      if (!names.has(slug(item.product))) names.set(slug(item.product), createProductRecord(item.product, 'fracionado', item.unit, item.kgPerUnit))
    })
    products.push(...names.values())
  }

  return { movements, production, deliveries, stockSnapshots, openingBalances, products }
}

async function readExcelFile(file: File): Promise<ImportBundle> {
  const workbook = await createWorkbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  const original = parseOriginalWorkbook(workbook)
  const exported = original ? null : parseExportWorkbook(workbook)
  if (!original && !exported) {
    throw new Error('Não encontrei as abas da planilha de dezembro nem o modelo exportado pelo sistema.')
  }
  return original ?? exported ?? {}
}

let workbookLoader: Promise<ExcelWorkbookLike> | null = null

function createWorkbook(): Promise<ExcelWorkbookLike> {
  if (window.ExcelJS?.Workbook) return Promise.resolve(new window.ExcelJS.Workbook())
  if (workbookLoader) return workbookLoader
  const request = new Promise<ExcelWorkbookLike>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = import.meta.env.BASE_URL + 'exceljs-community.min.js'
    script.async = true
    script.onload = () => {
      if (window.ExcelJS?.Workbook) resolve(new window.ExcelJS.Workbook())
      else reject(new Error('O leitor de Excel não foi carregado. Atualize a página e tente novamente.'))
    }
    script.onerror = () => reject(new Error('Não foi possível carregar o leitor de Excel. Atualize a página e tente novamente.'))
    document.head.appendChild(script)
  })
  const inFlight = request.catch(error => {
    workbookLoader = null
    throw error
  })
  workbookLoader = inFlight
  return inFlight
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1200)
}

async function exportWorkbook(state: WorkspaceState, template = false) {
  const workbook = await createWorkbook()
  workbook.creator = 'Fio de Ouro'
  workbook.subject = 'Estoque, movimentações e entregas'
  workbook.title = 'Controle Fio de Ouro'
  workbook.created = new Date()
  const addSheet = (name: string, headers: string[], rows: unknown[][]) => {
    const sheet = workbook.addWorksheet(name)
    sheet.addRow(headers)
    rows.forEach(row => sheet.addRow(row))
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
    sheet.autoFilter = { from: 'A1', to: String.fromCharCode(64 + Math.min(headers.length, 26)) + '1' }
    sheet.getRow(1).height = 28
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFE7C55F' }, size: 10 }
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17140D' } }
    sheet.getRow(1).alignment = { vertical: 'middle' }
    sheet.columns.forEach((column, index) => {
      column.width = Math.min(36, Math.max(15, headers[index].length + 4))
    })
    return sheet
  }
  const dateValue = (value: string) => value ? new Date(value + 'T12:00:00Z') : null
  const movementHeaders = ['ID', 'Data', 'Tipo', 'Categoria', 'Produto', 'Quantidade', 'Unidade', 'Preço unitário', 'Valor total', 'Cliente / fornecedor', 'Contrato', 'Pagamento', 'NF / documento', 'Pedido', 'Motorista', 'Quebra (kg)', 'Recebido', 'Quantidade NF', 'Observações', 'Aba de origem', 'Linha de origem']
  const productionHeaders = ['ID', 'Data', 'Produto', 'Quantidade', 'Unidade', 'Kg por unidade', 'Consumo de óleo (kg)', 'Observação da planilha', 'Observações', 'Aba de origem', 'Linha de origem']
  const deliveryHeaders = ['ID', 'Data prevista', 'Cliente', 'Produto', 'Quantidade (kg)', 'Status', 'Observações', 'Aba de origem', 'Linha de origem']
  const stockHeaders = ['ID', 'Tipo de saldo', 'Produto', 'Categoria', 'Unidade', 'Quantidade', 'Data de referência', 'Referência', 'Observações', 'Aba de origem', 'Linha de origem']
  const productHeaders = ['ID', 'Produto', 'Categoria', 'Unidade', 'Kg óleo por unidade', 'Ativo']
  addSheet('Movimentações', movementHeaders, template ? [] : state.movements.map(item => [
    item.id, dateValue(item.date), item.type, item.category, item.product, item.quantity, item.unit, item.unitPrice,
    item.amount, item.counterparty, item.contract, item.payment, item.document, item.order, item.driver, item.lossKg,
    item.receivedQuantity, item.nfQuantity, item.notes, item.sourceSheet, item.sourceRow,
  ]))
  addSheet('Envase diário', productionHeaders, template ? [] : state.production.map(item => [
    item.id, dateValue(item.date), item.product, item.quantity, item.unit, item.kgPerUnit,
    item.quantity * item.kgPerUnit, item.sourceNote, item.notes, item.sourceSheet, item.sourceRow,
  ]))
  addSheet('Entregas', deliveryHeaders, template ? [] : state.deliveries.map(item => [
    item.id, dateValue(item.date), item.customer, item.product, item.quantityKg, item.status, item.notes, item.sourceSheet, item.sourceRow,
  ]))
  const stockRows = [
    ...state.openingBalances.map(item => [item.id, 'Abertura', item.product, item.category, item.unit, item.quantity, dateValue(item.asOf), item.sourceLabel, item.notes, item.sourceSheet, item.sourceRow]),
    ...state.stockSnapshots.map(item => [item.id, 'Snapshot', item.product, item.category, item.unit, item.quantity, dateValue(item.asOf), 'Saldo informado na planilha', null, item.sourceSheet, item.sourceRow]),
  ]
  addSheet('Saldos', stockHeaders, template ? [] : stockRows)
  addSheet('Produtos', productHeaders, template ? [] : state.products.map(item => [
    item.id, item.name, item.category, item.unit, item.oilKgPerUnit, item.active ? 'Sim' : 'Não',
  ]))
  const notes = workbook.addWorksheet('Leia-me')
  notes.addRows([
    ['Controle Fio de Ouro'],
    ['Use as abas Movimentações, Envase diário, Entregas, Saldos e Produtos para atualizar o arquivo.'],
    ['Mantenha os cabeçalhos e o ID dos registros para que uma nova importação atualize a linha existente.'],
    ['Importe somente arquivos .xlsx. Os dados são lidos no próprio navegador.'],
  ])
  notes.getColumn(1).width = 100
  notes.getRow(1).font = { bold: true, color: { argb: 'FFE7C55F' }, size: 16 }
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const date = localDate()
  downloadBlob(blob, template ? 'modelo-fio-de-ouro.xlsx' : 'fio-de-ouro-' + date + '.xlsx')
}

function Sidebar({ active, onNavigate }: { active: TabId; onNavigate: (id: TabId) => void }) {
  const sections = Array.from(new Set(navigation.map(item => item.section)))
  return (
    <aside className="sidebar">
      <div className="brand-block">
        <div className="brand-mark"><img src={import.meta.env.BASE_URL + 'fio-de-ouro-logo.png'} alt="Fio de Ouro" /></div>
        <div className="brand-copy"><strong>FIO DE OURO</strong><span>ÓLEOS VEGETAIS</span></div>
      </div>
      <div className="workspace-label"><span className="workspace-dot" /> GESTÃO OPERACIONAL</div>
      <nav className="navigation" aria-label="Navegação principal">
        {sections.map(section => (
          <div className="nav-section" key={section}>
            <span className="nav-heading">{section}</span>
            {navigation.filter(item => item.section === section).map(item => {
              const Icon = item.icon
              return (
                <button className={'nav-link' + (active === item.id ? ' active' : '')} key={item.id} onClick={() => onNavigate(item.id)}>
                  <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>
                </button>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="secure-note"><Check size={14} /><span>Dados salvos neste navegador</span></div>
        <div className="sidebar-version"><span>FIO DE OURO</span><small>OPERAÇÃO 01</small></div>
      </div>
    </aside>
  )
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        <span className="overline">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  )
}

function MetricCard({ label, value, caption, icon: Icon, tone = 'gold' }: { label: string; value: string; caption: string; icon: typeof LayoutDashboard; tone?: string }) {
  return (
    <div className="metric-card">
      <div className="metric-heading"><span>{label}</span><span className={'metric-icon ' + tone}><Icon size={17} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">{caption}</div>
    </div>
  )
}

function Panel({ title, eyebrow, action, children, className = '' }: { title: string; eyebrow?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={'panel ' + className}>
      <div className="panel-heading">
        <div>{eyebrow && <span className="panel-eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
        {action}
      </div>
      {children}
    </section>
  )
}

function StatusBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={'status-badge ' + tone}>{children}</span>
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="row-actions">
      <button className="row-action" aria-label="Editar registro" title="Editar" onClick={onEdit}><Pencil size={14} /></button>
      <button className="row-action danger" aria-label="Excluir registro" title="Excluir" onClick={onDelete}><Trash2 size={14} /></button>
    </div>
  )
}

function EmptyState({ title, message }: { title: string; message: string }) {
  return <div className="empty-state"><span><Package size={21} /></span><strong>{title}</strong><p>{message}</p></div>
}

function OverviewPage({ state, period, setPeriod, onEdit, onDelete, onCreate }: {
  state: WorkspaceState
  period: string
  setPeriod: (value: string) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
  onCreate: (kind: EditorKind) => void
}) {
  const currentStock = state.products.filter(item => item.category === 'granel' && item.active)
  const refined = currentStock.find(item => normalize(item.name).includes('refinado'))
  const degummed = currentStock.find(item => normalize(item.name).includes('degomado'))
  const refinedKg = refined ? stockForProduct(refined, state) : 0
  const degummedKg = degummed ? stockForProduct(degummed, state) : 0
  const sales = state.movements.filter(item => item.type === 'saida' && inPeriod(item.date, period))
  const revenue = sum(sales.map(item => item.amount ?? 0))
  const purchases = state.movements.filter(item => item.type === 'entrada' && inPeriod(item.date, period))
  const missingPurchaseCosts = purchases.filter(item => item.amount === null)
  const deliveries = state.deliveries.filter(item => item.status === 'a confirmar' || item.status === 'parcial')
  const openKg = sum(deliveries.map(item => item.quantityKg))
  const late = deliveries.filter(item => item.date < getLocalToday())
  const dateValues = Array.from(new Set([
    ...state.movements.filter(item => inPeriod(item.date, period)).map(item => item.date),
  ])).sort()
  const chartDates = dateValues.slice(-12)
  const dailySales = chartDates.map(date => ({
    date,
    value: sum(sales.filter(item => item.date === date).map(item => item.amount ?? 0)),
  }))
  const maxSale = Math.max(1, ...dailySales.map(item => item.value))
  const productSales = Array.from(new Set(sales.map(item => item.product))).map(product => ({
    product,
    value: sum(sales.filter(item => item.product === product).map(item => item.amount ?? 0)),
  })).sort((a, b) => b.value - a.value).slice(0, 5)
  const maxProduct = Math.max(1, ...productSales.map(item => item.value))
  const recent = [...state.movements].filter(item => inPeriod(item.date, period)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
  const monthLabel = period === 'all'
    ? 'Todo o histórico'
    : new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 1, 1))
  const productionQty = sum(state.production.filter(item => inPeriod(item.date, period)).map(item => item.quantity))

  return (
    <>
      <PageHeading
        eyebrow="PAINEL PRINCIPAL"
        title="Visão geral"
        description="Estoque, vendas e entregas da operação Fio de Ouro."
        action={<button className="primary-button" onClick={() => onCreate('movement')}><Plus size={16} /> Nova movimentação</button>}
      />
      <div className="metric-grid">
        <MetricCard label="Faturamento no período" value={formatCurrency(revenue)} caption={sales.length + ' saídas registradas'} icon={Wallet} tone="gold" />
        <MetricCard label="Óleo refinado disponível" value={formatTonnes(refinedKg)} caption={formatQuantity(refinedKg, 'kg', 1) + ' refinado · ' + formatQuantity(degummedKg, 'kg') + ' degomado'} icon={Droplets} tone="blue" />
        <MetricCard label="Compromissos em aberto" value={formatTonnes(openKg)} caption={deliveries.length + ' entregas; ' + late.length + ' com data vencida'} icon={Truck} tone="amber" />
        <MetricCard label="Envase no período" value={formatNumber(productionQty) + ' un'} caption={formatQuantity(sum(state.production.filter(item => inPeriod(item.date, period)).map(item => item.quantity * item.kgPerUnit)), 'kg', 1) + ' de óleo utilizado'} icon={Gauge} tone="violet" />
      </div>

      <div className="dashboard-grid top-dashboard-grid">
        <Panel title="Movimento de vendas" eyebrow={monthLabel} action={
          <select aria-label="Filtrar período" className="select-control compact-select" value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="all">Todo o histórico</option>
            {getMonths(state).map(month => (
              <option key={month} value={month}>{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1))}</option>
            ))}
          </select>
        }>
          {dailySales.length ? (
            <div className="chart-area">
              <div className="chart-y-labels"><span>{formatCurrency(maxSale)}</span><span>{formatCurrency(maxSale / 2)}</span><span>R$ 0</span></div>
              <div className="bar-chart">
                {dailySales.map(item => (
                  <div className="bar-column" key={item.date} title={formatDate(item.date) + ' · ' + formatCurrency(item.value)}>
                    <div className="bar-track"><span className="chart-bar" style={{ height: Math.max(3, item.value / maxSale * 100) + '%' }} /></div>
                    <small>{item.date.slice(8, 10)}</small>
                  </div>
                ))}
              </div>
            </div>
          ) : <EmptyState title="Sem vendas neste período" message="Inclua uma saída para ver o movimento comercial." />}
          <div className="chart-footer"><span><i className="legend-dot" /> Vendas fracionadas e a granel</span><strong>{formatCurrency(revenue)}</strong></div>
        </Panel>
        <Panel title="Saldo de óleo a granel" eyebrow="CONFERÊNCIA DE ESTOQUE" action={<button className="text-action" onClick={() => onCreate('movement')}>Lançar entrada ou saída <ChevronDown size={14} /></button>}>
          <div className="inventory-list">
            {[refined, degummed].filter((item): item is Product => Boolean(item)).map(item => {
              const quantity = stockForProduct(item, state)
              const opening = state.openingBalances.find(row => normalize(row.product) === normalize(item.name))
              return (
                <div className="inventory-row" key={item.id}>
                  <span className="inventory-mark"><Droplets size={15} /></span>
                  <div className="inventory-name"><strong>{item.name}</strong><small>Saldo de referência {formatDate(opening?.asOf ?? '')}</small></div>
                  <div className="inventory-value"><strong className={quantity < 0 ? 'negative-number' : ''}>{formatQuantity(quantity, 'kg', 1)}</strong><small>{formatTonnes(quantity)}</small></div>
                </div>
              )
            })}
          </div>
          <div className="balance-note"><span className="status-dot" /> O cálculo considera compras, saídas e óleo usado no envase.</div>
        </Panel>
      </div>

      <div className="dashboard-grid lower-dashboard-grid">
        <Panel title="Produtos com maior faturamento" eyebrow="SAÍDAS NO PERÍODO">
          {productSales.length ? (
            <div className="ranking-list">
              {productSales.map((item, index) => (
                <div className="ranking-row" key={item.product}>
                  <span className="ranking-number">{String(index + 1).padStart(2, '0')}</span>
                  <div className="ranking-detail"><div><strong>{item.product}</strong><span>{formatCurrency(item.value)}</span></div><div className="ranking-track"><span style={{ width: Math.max(2, item.value / maxProduct * 100) + '%' }} /></div></div>
                </div>
              ))}
            </div>
          ) : <EmptyState title="Sem saídas registradas" message="As vendas por produto aparecerão conforme os lançamentos forem incluídos." />}
        </Panel>
        <Panel title="Últimas movimentações" eyebrow="LANÇAMENTOS RECENTES" action={<button className="text-action" onClick={() => onCreate('movement')}><Plus size={14} /> Novo lançamento</button>}>
          {recent.length ? (
            <div className="recent-list">
              {recent.map(item => (
                <div className="recent-row" key={item.id}>
                  <span className={'recent-icon ' + (item.type === 'entrada' ? 'in' : 'out')}>{item.type === 'entrada' ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}</span>
                  <div className="recent-main"><strong>{item.product}</strong><small>{formatDate(item.date)} · {item.category === 'granel' ? 'A granel' : 'Fracionado'}</small></div>
                  <div className="recent-value"><strong>{item.type === 'entrada' ? '+' : '−'}{formatQuantity(item.quantity, item.unit)}</strong><small>{item.amount === null ? 'Valor não informado' : formatCurrency(item.amount)}</small></div>
                  <RowActions onEdit={() => onEdit('movement', item.id)} onDelete={() => onDelete('movement', item.id)} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="Sem movimentações" message="Cadastre entradas e saídas para acompanhar o estoque." />}
        </Panel>
      </div>

      <div className="alert-grid">
        {late.length > 0 && (
          <div className="review-alert warning">
            <span><Clock3 size={16} /></span><div><strong>{late.length} entrega(s) aguardam confirmação</strong><p>{formatTonnes(sum(late.map(item => item.quantityKg)))} têm data prevista anterior a hoje e continuam sem baixa na planilha.</p></div>
          </div>
        )}
        <div className="review-alert">
          <span><AlertTriangle size={16} /></span><div><strong>Confira a referência da produção</strong><p>A movimentação de envase no granel está intitulada “NOVEMBRO 26”, mas a fórmula da planilha usa a aba de produção de dezembro.</p></div>
        </div>
        {missingPurchaseCosts.length > 0 && (
          <div className="review-alert">
            <span><FileInput size={16} /></span><div><strong>Há compras sem custo informado</strong><p>{missingPurchaseCosts.length} entrada(s) vieram com valor zero na planilha. O sistema mantém o custo como não informado.</p></div>
          </div>
        )}
      </div>
    </>
  )
}

function BulkPage({ state, period, onCreate, onEdit, onDelete }: {
  state: WorkspaceState
  period: string
  onCreate: (kind: EditorKind) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
}) {
  const products = state.products.filter(item => item.category === 'granel' && item.active)
  const moves = state.movements.filter(item => item.category === 'granel' && inPeriod(item.date, period)).sort((a, b) => b.date.localeCompare(a.date))
  const productionKg = sum(state.production.filter(item => inPeriod(item.date, period)).map(item => item.quantity * item.kgPerUnit))
  const inKg = sum(moves.filter(item => item.type === 'entrada').map(item => item.quantity))
  const outKg = sum(moves.filter(item => item.type === 'saida').map(item => item.quantity))
  const revenue = sum(moves.filter(item => item.type === 'saida').map(item => item.amount ?? 0))
  return (
    <>
      <PageHeading eyebrow="ESTOQUE · GRANEL" title="Óleo a granel" description="Compras, vendas, ajustes e consumo de óleo no envase." action={<button className="primary-button" onClick={() => onCreate('movement')}><Plus size={16} /> Nova movimentação</button>} />
      <div className="metric-grid three-metrics">
        {products.map((item, index) => {
          const balance = stockForProduct(item, state)
          const opening = state.openingBalances.find(row => normalize(row.product) === normalize(item.name))
          return <MetricCard key={item.id} label={item.name} value={formatQuantity(balance, 'kg', 1)} caption={'Referência: ' + (opening?.sourceLabel ?? 'saldo inicial')} icon={Droplets} tone={index === 0 ? 'gold' : 'blue'} />
        })}
        <MetricCard label="Óleo consumido no envase" value={formatQuantity(productionKg, 'kg', 1)} caption="Produção registrada no período" icon={Gauge} tone="violet" />
      </div>
      <div className="insight-strip">
        <div><span className="strip-label">ENTRADAS</span><strong>{formatQuantity(inKg, 'kg')}</strong></div>
        <div><span className="strip-label">SAÍDAS E AJUSTES</span><strong>{formatQuantity(outKg, 'kg')}</strong></div>
        <div><span className="strip-label">VALOR DE SAÍDAS</span><strong>{formatCurrency(revenue)}</strong></div>
        <div><span className="strip-label">CONSUMO NO ENVASE</span><strong>{formatQuantity(productionKg, 'kg', 1)}</strong></div>
      </div>
      <Panel title="Movimentações de óleo a granel" eyebrow="DETALHE DO PERÍODO">
        <MovementTable rows={moves} onEdit={id => onEdit('movement', id)} onDelete={id => onDelete('movement', id)} />
      </Panel>
      <Panel title="Como o saldo é calculado" eyebrow="RECONCILIAÇÃO">
        <div className="calculation-grid">
          {products.map(item => {
            const opening = state.openingBalances.find(row => normalize(row.product) === normalize(item.name))
            const entries = sum(state.movements.filter(row => row.category === 'granel' && row.type === 'entrada' && normalize(row.product) === normalize(item.name)).map(row => row.quantity))
            const outputs = sum(state.movements.filter(row => row.category === 'granel' && row.type === 'saida' && normalize(row.product) === normalize(item.name)).map(row => row.quantity))
            const packaging = normalize(item.name).includes('oleo de soja refinado') ? sum(state.production.map(row => row.quantity * row.kgPerUnit)) : 0
            return (
              <div className="calculation-card" key={item.id}>
                <strong>{item.name}</strong>
                <div><span>Saldo de referência</span><b>{formatQuantity(opening?.quantity ?? 0, 'kg')}</b></div>
                <div><span>+ Entradas</span><b>{formatQuantity(entries, 'kg')}</b></div>
                <div><span>− Saídas registradas</span><b>{formatQuantity(outputs, 'kg')}</b></div>
                {packaging > 0 && <div><span>− Consumo pelo envase</span><b>{formatQuantity(packaging, 'kg', 1)}</b></div>}
                <div className="calculation-total"><span>Saldo calculado</span><b>{formatQuantity(stockForProduct(item, state), 'kg', 1)}</b></div>
              </div>
            )
          })}
        </div>
      </Panel>
    </>
  )
}

function FractionedPage({ state, period, onCreate, onEdit, onDelete }: {
  state: WorkspaceState
  period: string
  onCreate: (kind: EditorKind) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
}) {
  const products = state.products.filter(item => item.category === 'fracionado' && item.active)
  const moves = state.movements.filter(item => item.category === 'fracionado' && inPeriod(item.date, period)).sort((a, b) => b.date.localeCompare(a.date))
  const sales = moves.filter(item => item.type === 'saida')
  const revenue = sum(sales.map(item => item.amount ?? 0))
  const snapshotDate = state.stockSnapshots[0]?.asOf
  return (
    <>
      <PageHeading eyebrow="ESTOQUE · FRACIONADOS" title="Fracionados" description="Produtos em unidades, caixas e pacotes, com saldo informado e movimentações." action={<button className="primary-button" onClick={() => onCreate('movement')}><Plus size={16} /> Nova movimentação</button>} />
      <div className="metric-grid three-metrics">
        <MetricCard label="Faturamento de fracionados" value={formatCurrency(revenue)} caption={sales.length + ' saídas no período'} icon={Wallet} tone="gold" />
        <MetricCard label="Produtos com saldo informado" value={String(products.filter(item => state.stockSnapshots.some(stock => normalize(stock.product) === normalize(item.name))).length)} caption="Saldos lidos da planilha" icon={Boxes} tone="blue" />
        <MetricCard label="Data do saldo informado" value={snapshotDate ? formatDate(snapshotDate) : '—'} caption="Movimentos anteriores seguem no histórico" icon={CalendarDays} tone="amber" />
      </div>
      <Panel title="Saldo de produtos" eyebrow="SALDO CONFORME PLANILHA">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Produto</th><th>Unidade</th><th>Saldo atual</th><th>Referência</th><th>Preço de venda médio</th><th></th></tr></thead>
            <tbody>
              {products.map(item => {
                const snapshot = state.stockSnapshots.find(row => normalize(row.product) === normalize(item.name))
                const itemSales = sales.filter(row => normalize(row.product) === normalize(item.name))
                const qty = sum(itemSales.map(row => row.quantity))
                const value = sum(itemSales.map(row => row.amount ?? 0))
                return (
                  <tr key={item.id}>
                    <td><strong className="table-primary">{item.name}</strong></td>
                    <td><span className="unit-pill">{item.unit}</span></td>
                    <td><strong>{formatQuantity(stockForProduct(item, state), item.unit)}</strong></td>
                    <td>{snapshot ? formatDate(snapshot.asOf) : 'Sem saldo inicial'}</td>
                    <td>{qty > 0 ? formatCurrency(value / qty) : '—'}</td>
                    <td><RowActions onEdit={() => onEdit('product', item.id)} onDelete={() => onDelete('product', item.id)} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="table-note"><AlertTriangle size={14} /> Os saldos fracionados são snapshots de 10/12/2026; novos movimentos com data posterior ajustam esses valores.</div>
      </Panel>
      <Panel title="Entradas e saídas fracionadas" eyebrow="DETALHE DO PERÍODO">
        <MovementTable rows={moves} onEdit={id => onEdit('movement', id)} onDelete={id => onDelete('movement', id)} />
      </Panel>
    </>
  )
}

function ProductionPage({ state, period, onCreate, onEdit, onDelete }: {
  state: WorkspaceState
  period: string
  onCreate: (kind: EditorKind) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
}) {
  const rows = state.production.filter(item => inPeriod(item.date, period)).sort((a, b) => b.date.localeCompare(a.date))
  const quantity = sum(rows.map(item => item.quantity))
  const oil = sum(rows.map(item => item.quantity * item.kgPerUnit))
  const weeks = new Map<string, number>()
  rows.forEach(item => {
    const date = new Date(Number(item.date.slice(0, 4)), Number(item.date.slice(5, 7)) - 1, Number(item.date.slice(8, 10)))
    const monday = new Date(date)
    monday.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    const key = localDate(monday)
    weeks.set(key, (weeks.get(key) ?? 0) + item.quantity)
  })
  return (
    <>
      <PageHeading eyebrow="OPERAÇÃO · ENVASE" title="Envase diário" description="A produção registrada e o volume de óleo consumido em cada embalagem." action={<button className="primary-button" onClick={() => onCreate('production')}><Plus size={16} /> Registrar envase</button>} />
      <div className="metric-grid three-metrics">
        <MetricCard label="Unidades envasadas" value={formatNumber(quantity)} caption={rows.length + ' dias com quantidade informada'} icon={Gauge} tone="gold" />
        <MetricCard label="Óleo consumido" value={formatQuantity(oil, 'kg', 1)} caption="Conforme conversão de cada produto" icon={Droplets} tone="blue" />
        <MetricCard label="Média por dia registrado" value={formatNumber(rows.length ? quantity / rows.length : 0, 1) + ' un'} caption="Dias sem quantidade não entram na média" icon={Activity} tone="violet" />
      </div>
      <Panel title="Produção por semana" eyebrow="SOMA AUTOMÁTICA DO PERÍODO">
        {weeks.size ? (
          <div className="week-grid">
            {Array.from(weeks.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([start, total]) => (
              <div className="week-card" key={start}><span>SEMANA DE {formatDate(start)}</span><strong>{formatNumber(total)} <small>unidades</small></strong><small>{formatQuantity(total * (rows[0]?.kgPerUnit ?? 16.35), 'kg', 1)} de óleo</small></div>
            ))}
          </div>
        ) : <EmptyState title="Sem envase registrado" message="Registre a produção diária para acompanhar o consumo de óleo." />}
      </Panel>
      <Panel title="Lançamentos diários" eyebrow="DADOS IMPORTADOS E NOVOS">
        {rows.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Data</th><th>Produto</th><th>Quantidade</th><th>Óleo consumido</th><th>Observação da planilha</th><th></th></tr></thead>
              <tbody>{rows.map(item => (
                <tr key={item.id}>
                  <td>{formatDate(item.date)}</td><td><strong className="table-primary">{item.product}</strong></td>
                  <td>{formatQuantity(item.quantity, item.unit)}</td><td>{formatQuantity(item.quantity * item.kgPerUnit, 'kg', 1)}</td>
                  <td className="notes-cell">{item.sourceNote || item.notes || '—'}</td>
                  <td><RowActions onEdit={() => onEdit('production', item.id)} onDelete={() => onDelete('production', item.id)} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="Nenhum dia lançado" message="O arquivo de dezembro tem quantidades informadas de 1 a 9 de dezembro." />}
      </Panel>
      <div className="review-alert"><span><AlertTriangle size={16} /></span><div><strong>Datas sem quantidade continuam em aberto</strong><p>A planilha original tem registros preenchidos até 09/12 e não informa volume nos demais dias. Esses dias não foram convertidos em produção zero.</p></div></div>
    </>
  )
}

function DeliveriesPage({ state, period, onCreate, onEdit, onDelete, onStatus }: {
  state: WorkspaceState
  period: string
  onCreate: (kind: EditorKind) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
  onStatus: (id: string, status: DeliveryStatus) => void
}) {
  const rows = state.deliveries.filter(item => inPeriod(item.date, period)).sort((a, b) => a.date.localeCompare(b.date))
  const open = rows.filter(item => item.status !== 'cancelada')
  return (
    <>
      <PageHeading eyebrow="COMERCIAL · PROGRAMAÇÃO" title="Entregas previstas" description="Acompanhe datas combinadas, volumes e confirmação de cada entrega." action={<button className="primary-button" onClick={() => onCreate('delivery')}><Plus size={16} /> Nova entrega</button>} />
      <div className="metric-grid three-metrics">
        <MetricCard label="Volume programado" value={formatTonnes(sum(open.map(item => item.quantityKg)))} caption="Pedidos em aberto no período" icon={Truck} tone="gold" />
        <MetricCard label="A confirmar" value={String(open.filter(item => item.status === 'a confirmar').length)} caption={formatTonnes(sum(open.filter(item => item.status === 'a confirmar').map(item => item.quantityKg)))} icon={Clock3} tone="amber" />
        <MetricCard label="Confirmadas ou parciais" value={String(open.filter(item => item.status === 'confirmada' || item.status === 'parcial').length)} caption="Atualize o status após cada baixa" icon={Check} tone="blue" />
      </div>
      <Panel title="Programação de entregas" eyebrow="REGISTROS IMPORTADOS">
        {rows.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Data prevista</th><th>Cliente</th><th>Produto</th><th>Quantidade</th><th>Status</th><th>Observação de origem</th><th></th></tr></thead>
              <tbody>{rows.map(item => {
                const overdue = item.status === 'a confirmar' && item.date < getLocalToday()
                return (
                  <tr key={item.id}>
                    <td><strong className={overdue ? 'overdue-date' : 'table-primary'}>{formatDate(item.date)}{overdue && <small className="overdue-caption">Data passou</small>}</strong></td>
                    <td>{item.customer}</td><td>{item.product}</td><td><strong>{formatQuantity(item.quantityKg, 'kg')}</strong><small className="table-subtext">{formatTonnes(item.quantityKg)}</small></td>
                    <td><select className={'status-select status-' + slug(item.status)} value={item.status} onChange={event => onStatus(item.id, event.target.value as DeliveryStatus)} aria-label={'Editar status de ' + item.customer}><option value="a confirmar">A confirmar</option><option value="confirmada">Confirmada</option><option value="parcial">Parcial</option><option value="cancelada">Cancelada</option></select></td>
                    <td className="notes-cell">{item.notes || '—'}</td>
                    <td><RowActions onEdit={() => onEdit('delivery', item.id)} onDelete={() => onDelete('delivery', item.id)} /></td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
        ) : <EmptyState title="Nenhuma entrega neste período" message="Cadastre uma entrega prevista para incluí-la no acompanhamento." />}
        <div className="table-note"><AlertTriangle size={14} /> A planilha informa 56.000 kg em quatro entregas de 14 toneladas. Os status iniciam como “A confirmar” porque não havia confirmação de baixa no arquivo.</div>
      </Panel>
    </>
  )
}

function MovementTable({ rows, onEdit, onDelete }: { rows: Movement[]; onEdit: (id: string) => void; onDelete: (id: string) => void }) {
  if (!rows.length) return <EmptyState title="Nenhuma movimentação neste período" message="Inclua uma entrada ou saída para acompanhar o estoque." />
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr><th>Data</th><th>Tipo</th><th>Produto</th><th>Quantidade</th><th>Preço unitário</th><th>Valor total</th><th>Cliente / fornecedor</th><th>NF / documento</th><th></th></tr></thead>
        <tbody>{rows.map(item => (
          <tr key={item.id}>
            <td>{formatDate(item.date)}</td>
            <td><StatusBadge tone={item.type === 'entrada' ? 'positive' : 'negative'}>{item.type === 'entrada' ? 'Entrada' : 'Saída'}</StatusBadge></td>
            <td><strong className="table-primary">{item.product}</strong><small className="table-subtext">{item.category === 'granel' ? 'A granel' : 'Fracionado'}</small></td>
            <td>{formatQuantity(item.quantity, item.unit)}</td>
            <td>{item.unitPrice === null ? 'Não informado' : formatCurrency(item.unitPrice)}</td>
            <td><strong>{item.amount === null ? 'Não informado' : formatCurrency(item.amount)}</strong></td>
            <td>{item.counterparty || '—'}<small className="table-subtext">{[item.order, item.contract ? 'Contrato ' + item.contract : null, item.payment].filter(Boolean).join(' · ') || '—'}</small></td>
            <td>{item.document || '—'}<small className="table-subtext">{item.driver || (item.lossKg !== null && item.lossKg !== undefined ? 'Quebra: ' + formatQuantity(item.lossKg, 'kg') : item.notes || '—')}</small></td>
            <td><RowActions onEdit={() => onEdit(item.id)} onDelete={() => onDelete(item.id)} /></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function MovementsPage({ state, period, onCreate, onEdit, onDelete }: {
  state: WorkspaceState
  period: string
  onCreate: (kind: EditorKind) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [type, setType] = useState('all')
  const rows = state.movements.filter(item =>
    inPeriod(item.date, period) &&
    (category === 'all' || item.category === category) &&
    (type === 'all' || item.type === type) &&
    (!query || normalize([item.product, item.counterparty, item.document, item.order, item.notes].join(' ')).includes(normalize(query))),
  ).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <PageHeading eyebrow="COMERCIAL · REGISTROS" title="Movimentações" description="Entradas e saídas de produtos, com edição e histórico por data." action={<button className="primary-button" onClick={() => onCreate('movement')}><Plus size={16} /> Novo lançamento</button>} />
      <Panel title="Livro de movimentações" eyebrow={rows.length + ' REGISTRO(S)'}>
        <div className="table-toolbar">
          <label className="search-field"><Search size={15} /><input placeholder="Buscar produto, cliente, NF..." value={query} onChange={event => setQuery(event.target.value)} /></label>
          <label className="filter-select"><span>Categoria</span><select className="select-control" value={category} onChange={event => setCategory(event.target.value)}><option value="all">Todas</option><option value="granel">A granel</option><option value="fracionado">Fracionados</option></select></label>
          <label className="filter-select"><span>Tipo</span><select className="select-control" value={type} onChange={event => setType(event.target.value)}><option value="all">Entradas e saídas</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select></label>
        </div>
        <MovementTable rows={rows} onEdit={id => onEdit('movement', id)} onDelete={id => onDelete('movement', id)} />
      </Panel>
    </>
  )
}

function ProductsPage({ state, onCreate, onEdit, onDelete }: {
  state: WorkspaceState
  onCreate: (kind: EditorKind) => void
  onEdit: (kind: EditorKind, id: string) => void
  onDelete: (kind: EditorKind, id: string) => void
}) {
  const rows = state.products.filter(item => item.active)
  return (
    <>
      <PageHeading eyebrow="CADASTROS · ESTOQUE" title="Produtos e saldos" description="Cadastre produtos, unidades e saldos de referência usados nos painéis." action={<button className="primary-button" onClick={() => onCreate('product')}><Plus size={16} /> Novo produto</button>} />
      <Panel title="Catálogo e posição atual" eyebrow={rows.length + ' PRODUTO(S) ATIVO(S)'}>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Produto</th><th>Categoria</th><th>Unidade</th><th>Saldo calculado</th><th>Conversão para envase</th><th></th></tr></thead>
            <tbody>{rows.map(item => {
              const stock = stockForProduct(item, state)
              return (
                <tr key={item.id}>
                  <td><strong className="table-primary">{item.name}</strong></td>
                  <td><span className="unit-pill">{item.category === 'granel' ? 'A granel' : 'Fracionado'}</span></td>
                  <td>{item.unit}</td>
                  <td><strong className={stock < 0 ? 'negative-number' : ''}>{formatQuantity(stock, item.unit, Math.abs(stock % 1) > 0.0001 ? 1 : 0)}</strong></td>
                  <td>{item.oilKgPerUnit ? formatQuantity(item.oilKgPerUnit, 'kg / un', 2) : '—'}</td>
                  <td><RowActions onEdit={() => onEdit('product', item.id)} onDelete={() => onDelete('product', item.id)} /></td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
        <div className="table-note"><Settings2 size={14} /> Os saldos fracionados partem da posição registrada em 10/12/2026. O óleo refinado desconta automaticamente o consumo de cada dia de envase.</div>
      </Panel>
      <div className="review-alert"><span><AlertTriangle size={16} /></span><div><strong>Custos de compra sem valor de origem</strong><p>As entradas fracionadas de algodão e margarina chegaram com preço zerado. A ficha preserva o custo como não informado para evitar mostrar compra gratuita.</p></div></div>
    </>
  )
}

function ImportExportPage({ state, onImport, onExport, busy }: {
  state: WorkspaceState
  onImport: (file: File) => Promise<void>
  onExport: (template?: boolean) => Promise<void>
  busy: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const fileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImporting(true)
    try {
      await onImport(file)
    } finally {
      setImporting(false)
      event.target.value = ''
    }
  }
  const recordCount = state.movements.length + state.production.length + state.deliveries.length
  return (
    <>
      <PageHeading eyebrow="ARQUIVOS · DADOS" title="Importar / exportar" description="Leve os dados da planilha para o painel e gere cópias completas em Excel." />
      <div className="transfer-hero">
        <div className="transfer-mark"><FileInput size={23} /></div>
        <div className="transfer-copy"><span className="overline">ARQUIVO XLSX</span><h2>Planilha de entrada e backup</h2><p>Importe a planilha de dezembro ou um arquivo exportado pelo sistema. Os registros são lidos no navegador e os dados ficam salvos neste dispositivo.</p></div>
        <div className="transfer-count"><strong>{recordCount}</strong><span>registros no painel</span></div>
      </div>
      <div className="transfer-grid">
        <Panel title="Importar uma planilha" eyebrow="ENTRADAS">
          <div className="transfer-card-content">
            <p>O importador reconhece as três abas da planilha original e o modelo gerado pelo Fio de Ouro. Registros com o mesmo ID são atualizados; linhas novas são adicionadas.</p>
            <button className="primary-button" onClick={() => inputRef.current?.click()} disabled={busy || importing}><Upload size={16} />{importing ? 'Lendo planilha…' : 'Selecionar arquivo Excel'}</button>
            <input ref={inputRef} className="file-input-hidden" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={fileSelected} />
            <span className="muted-caption">Compatível com .xlsx da operação e arquivos exportados por este painel.</span>
          </div>
        </Panel>
        <Panel title="Exportar os dados" eyebrow="SAÍDAS">
          <div className="transfer-card-content">
            <p>Gere um arquivo com movimentações, envase, entregas, saldos e catálogo. Você pode guardar uma cópia ou importar o mesmo arquivo depois.</p>
            <div className="transfer-actions">
              <button className="primary-button" onClick={() => void onExport(false)} disabled={busy}><Download size={16} />Exportar base completa</button>
              <button className="secondary-button" onClick={() => void onExport(true)} disabled={busy}><FileOutput size={16} />Baixar modelo vazio</button>
            </div>
            <span className="muted-caption">A exportação inclui IDs para reconhecer alterações na próxima importação.</span>
          </div>
        </Panel>
      </div>
      <Panel title="Conteúdo já carregado" eyebrow="ESTOQUE DE DEZEMBRO">
        <div className="source-content-grid">
          <div><strong>3</strong><span>abas analisadas</span><small>Produção, Fracionados e Granel</small></div>
          <div><strong>{state.movements.length}</strong><span>movimentações</span><small>Entradas e saídas com documentos</small></div>
          <div><strong>{state.production.length}</strong><span>dias de envase</span><small>Quantidades registradas na planilha</small></div>
          <div><strong>{state.deliveries.length}</strong><span>entregas previstas</span><small>Quatro cargas de 14 toneladas</small></div>
        </div>
      </Panel>
      <div className="review-alert"><span><AlertTriangle size={16} /></span><div><strong>Persistência local</strong><p>As alterações ficam neste navegador. Para mudar de computador ou manter uma cópia, exporte o Excel atualizado e importe-o no outro dispositivo.</p></div></div>
    </>
  )
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="form-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

function EditorDialog({ editor, state, onClose, onSave }: {
  editor: EditorRef
  state: WorkspaceState
  onClose: () => void
  onSave: (payload: EditorPayload) => void
}) {
  const item = editor.kind === 'movement'
    ? state.movements.find(row => row.id === editor.id)
    : editor.kind === 'production'
      ? state.production.find(row => row.id === editor.id)
      : editor.kind === 'delivery'
        ? state.deliveries.find(row => row.id === editor.id)
        : state.products.find(row => row.id === editor.id)
  const itemProduct = editor.kind === 'product' ? item as Product | undefined : undefined
  const stockProduct = itemProduct
    ? state.stockSnapshots.find(row => normalize(row.product) === normalize(itemProduct.name)) ??
      state.openingBalances.find(row => normalize(row.product) === normalize(itemProduct.name))
    : undefined
  const [form, setForm] = useState<Record<string, string>>({})
  useEffect(() => {
    const current = item as Record<string, unknown> | undefined
    if (editor.kind === 'movement') {
      setForm({
        date: String(current?.date ?? localDate()),
        type: String(current?.type ?? 'saida'),
        category: String(current?.category ?? 'fracionado'),
        product: String(current?.product ?? state.products.find(row => row.active)?.name ?? ''),
        quantity: String(current?.quantity ?? ''),
        unit: String(current?.unit ?? ''),
        unitPrice: current?.unitPrice === null || current?.unitPrice === undefined ? '' : String(current.unitPrice),
        counterparty: String(current?.counterparty ?? ''),
        contract: String(current?.contract ?? ''),
        payment: String(current?.payment ?? ''),
        document: String(current?.document ?? ''),
        order: String(current?.order ?? ''),
        driver: String(current?.driver ?? ''),
        lossKg: current?.lossKg === null || current?.lossKg === undefined ? '' : String(current.lossKg),
        notes: String(current?.notes ?? ''),
      })
    } else if (editor.kind === 'production') {
      setForm({
        date: String(current?.date ?? localDate()),
        product: String(current?.product ?? state.products.find(row => normalize(row.name).includes('bb oleo de soja'))?.name ?? ''),
        quantity: String(current?.quantity ?? ''),
        kgPerUnit: String(current?.kgPerUnit ?? '16.35'),
        sourceNote: String(current?.sourceNote ?? ''),
        notes: String(current?.notes ?? ''),
      })
    } else if (editor.kind === 'delivery') {
      setForm({
        date: String(current?.date ?? localDate()),
        customer: String(current?.customer ?? ''),
        product: String(current?.product ?? 'Óleo de soja refinado'),
        quantityKg: String(current?.quantityKg ?? ''),
        status: String(current?.status ?? 'a confirmar'),
        notes: String(current?.notes ?? ''),
      })
    } else {
      const product = itemProduct
      setForm({
        name: String(product?.name ?? ''),
        category: String(product?.category ?? 'fracionado'),
        unit: String(product?.unit ?? 'un'),
        oilKgPerUnit: product?.oilKgPerUnit ? String(product.oilKgPerUnit) : '',
        stockQuantity: String(stockProduct?.quantity ?? ''),
        asOf: String(stockProduct?.asOf ?? localDate()),
      })
    }
  }, [editor.kind, editor.id])

  const field = (name: string, value: string) => setForm(previous => ({ ...previous, [name]: value }))
  const title = editor.id ? 'Editar ' + ({
    movement: 'movimentação',
    production: 'envase',
    delivery: 'entrega',
    product: 'produto e saldo',
  } as Record<EditorKind, string>)[editor.kind] : 'Novo ' + ({
    movement: 'lançamento',
    production: 'registro de envase',
    delivery: 'entrega prevista',
    product: 'produto',
  } as Record<EditorKind, string>)[editor.kind]
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (editor.kind === 'movement') {
      const product = state.products.find(row => row.name === form.product)
      const quantity = Number(form.quantity) || 0
      const price = form.unitPrice.trim() === '' ? null : Number(form.unitPrice)
      const record: Movement = {
        ...(item as Movement | undefined),
        id: editor.id ?? makeId('movement'),
        date: form.date,
        type: form.type as MovementType,
        category: form.category as Category,
        product: form.product,
        quantity,
        unit: form.unit || product?.unit || unitForProduct(form.product),
        unitPrice: price,
        amount: price === null ? null : quantity * price,
        counterparty: form.counterparty.trim() || null,
        contract: form.contract.trim() || null,
        payment: form.payment.trim() || null,
        document: form.document.trim() || null,
        order: form.order.trim() || null,
        driver: form.driver.trim() || null,
        lossKg: form.lossKg === '' ? null : Number(form.lossKg),
        notes: form.notes.trim() || null,
      }
      onSave({ kind: 'movement', record })
    } else if (editor.kind === 'production') {
      const product = state.products.find(row => row.name === form.product)
      const record: ProductionEntry = {
        ...(item as ProductionEntry | undefined),
        id: editor.id ?? makeId('production'),
        date: form.date,
        product: form.product,
        quantity: Number(form.quantity) || 0,
        unit: product?.unit || 'un',
        kgPerUnit: Number(form.kgPerUnit) || product?.oilKgPerUnit || 16.35,
        sourceNote: form.sourceNote.trim() || null,
        notes: form.notes.trim() || null,
      }
      onSave({ kind: 'production', record })
    } else if (editor.kind === 'delivery') {
      const record: Delivery = {
        ...(item as Delivery | undefined),
        id: editor.id ?? makeId('delivery'),
        date: form.date,
        customer: form.customer.trim(),
        product: form.product,
        quantityKg: Number(form.quantityKg) || 0,
        status: form.status as DeliveryStatus,
        notes: form.notes.trim() || null,
      }
      onSave({ kind: 'delivery', record })
    } else {
      const record: Product = {
        ...(itemProduct ?? {}),
        id: editor.id ?? 'product-' + slug(form.name),
        name: form.name.trim(),
        category: form.category as Category,
        unit: form.unit.trim() || 'un',
        oilKgPerUnit: form.oilKgPerUnit.trim() === '' ? null : Number(form.oilKgPerUnit),
        active: true,
      }
      onSave({ kind: 'product', record, stockQuantity: Number(form.stockQuantity) || 0, asOf: form.asOf || localDate() })
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div className="modal-heading"><div><span className="overline">FIO DE OURO · REGISTRO</span><h2 id="editor-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={18} /></button></div>
        <form onSubmit={submit}>
          {editor.kind === 'movement' && (
            <div className="form-grid">
              <Field label="Data"><input type="date" required value={form.date ?? ''} onChange={event => field('date', event.target.value)} /></Field>
              <Field label="Tipo"><select value={form.type ?? 'saida'} onChange={event => field('type', event.target.value)}><option value="entrada">Entrada</option><option value="saida">Saída</option></select></Field>
              <Field label="Categoria"><select value={form.category ?? 'fracionado'} onChange={event => field('category', event.target.value)}><option value="granel">A granel</option><option value="fracionado">Fracionado</option></select></Field>
              <Field label="Produto"><select required value={form.product ?? ''} onChange={event => { const product = state.products.find(row => row.name === event.target.value); field('product', event.target.value); field('unit', product?.unit ?? '') }}><option value="">Selecione</option>{state.products.filter(row => row.active && row.category === form.category).map(row => <option key={row.id} value={row.name}>{row.name}</option>)}</select></Field>
              <Field label="Quantidade"><input type="number" min="0" step="0.001" required value={form.quantity ?? ''} onChange={event => field('quantity', event.target.value)} /></Field>
              <Field label="Unidade"><input value={form.unit ?? ''} onChange={event => field('unit', event.target.value)} /></Field>
              <Field label="Preço unitário (R$)" hint="Deixe vazio quando o custo não estiver informado."><input type="number" min="0" step="0.01" value={form.unitPrice ?? ''} onChange={event => field('unitPrice', event.target.value)} /></Field>
              <Field label="Cliente / fornecedor"><input value={form.counterparty ?? ''} onChange={event => field('counterparty', event.target.value)} /></Field>
              <Field label="Contrato"><input value={form.contract ?? ''} onChange={event => field('contract', event.target.value)} /></Field>
              <Field label="Pagamento"><input value={form.payment ?? ''} onChange={event => field('payment', event.target.value)} /></Field>
              <Field label="NF / documento"><input value={form.document ?? ''} onChange={event => field('document', event.target.value)} /></Field>
              <Field label="Pedido"><input value={form.order ?? ''} onChange={event => field('order', event.target.value)} /></Field>
              {form.category === 'granel' && <><Field label="Motorista / veículo"><input value={form.driver ?? ''} onChange={event => field('driver', event.target.value)} /></Field><Field label="Quebra (kg)"><input type="number" min="0" step="0.001" value={form.lossKg ?? ''} onChange={event => field('lossKg', event.target.value)} /></Field></>}
              <Field label="Observações"><textarea rows={3} value={form.notes ?? ''} onChange={event => field('notes', event.target.value)} /></Field>
            </div>
          )}
          {editor.kind === 'production' && (
            <div className="form-grid">
              <Field label="Data"><input type="date" required value={form.date ?? ''} onChange={event => field('date', event.target.value)} /></Field>
              <Field label="Produto"><select required value={form.product ?? ''} onChange={event => { const product = state.products.find(row => row.name === event.target.value); field('product', event.target.value); if (product?.oilKgPerUnit) field('kgPerUnit', String(product.oilKgPerUnit)) }}><option value="">Selecione</option>{state.products.filter(row => row.active && row.category === 'fracionado' && row.oilKgPerUnit).map(row => <option key={row.id} value={row.name}>{row.name}</option>)}</select><small>Cadastre a conversão no produto para incluí-lo no envase.</small></Field>
              <Field label="Quantidade envasada"><input type="number" min="0" step="1" required value={form.quantity ?? ''} onChange={event => field('quantity', event.target.value)} /></Field>
              <Field label="Kg de óleo por unidade"><input type="number" min="0" step="0.01" required value={form.kgPerUnit ?? '16.35'} onChange={event => field('kgPerUnit', event.target.value)} /></Field>
              <Field label="Observação que veio na planilha"><input value={form.sourceNote ?? ''} onChange={event => field('sourceNote', event.target.value)} /></Field>
              <Field label="Observações"><textarea rows={3} value={form.notes ?? ''} onChange={event => field('notes', event.target.value)} /></Field>
            </div>
          )}
          {editor.kind === 'delivery' && (
            <div className="form-grid">
              <Field label="Data prevista"><input type="date" required value={form.date ?? ''} onChange={event => field('date', event.target.value)} /></Field>
              <Field label="Cliente"><input required value={form.customer ?? ''} onChange={event => field('customer', event.target.value)} /></Field>
              <Field label="Produto"><select value={form.product ?? 'Óleo de soja refinado'} onChange={event => field('product', event.target.value)}>{state.products.filter(row => row.active).map(row => <option key={row.id} value={row.name}>{row.name}</option>)}</select></Field>
              <Field label="Quantidade (kg)"><input type="number" min="0" step="1" required value={form.quantityKg ?? ''} onChange={event => field('quantityKg', event.target.value)} /></Field>
              <Field label="Status"><select value={form.status ?? 'a confirmar'} onChange={event => field('status', event.target.value)}><option value="a confirmar">A confirmar</option><option value="confirmada">Confirmada</option><option value="parcial">Parcial</option><option value="cancelada">Cancelada</option></select></Field>
              <Field label="Observações"><textarea rows={3} value={form.notes ?? ''} onChange={event => field('notes', event.target.value)} /></Field>
            </div>
          )}
          {editor.kind === 'product' && (
            <div className="form-grid">
              <Field label="Nome do produto"><input required value={form.name ?? ''} onChange={event => field('name', event.target.value)} /></Field>
              <Field label="Categoria"><select value={form.category ?? 'fracionado'} onChange={event => field('category', event.target.value)}><option value="granel">A granel</option><option value="fracionado">Fracionado</option></select></Field>
              <Field label="Unidade de estoque"><input required value={form.unit ?? ''} onChange={event => field('unit', event.target.value)} /></Field>
              <Field label="Saldo de referência"><input type="number" step="0.001" required value={form.stockQuantity ?? ''} onChange={event => field('stockQuantity', event.target.value)} /></Field>
              <Field label="Data de referência"><input type="date" required value={form.asOf ?? ''} onChange={event => field('asOf', event.target.value)} /></Field>
              <Field label="Kg de óleo consumido por unidade" hint="Usado para calcular o consumo no envase."><input type="number" min="0" step="0.01" value={form.oilKgPerUnit ?? ''} onChange={event => field('oilKgPerUnit', event.target.value)} /></Field>
            </div>
          )}
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button"><Check size={16} />Salvar alterações</button></div>
        </form>
      </div>
    </div>
  )
}

type WorkspaceSaveStatus = 'saving' | 'saved' | 'error'
type WorkspaceAppProps = {
  state: WorkspaceState
  setState: Dispatch<SetStateAction<WorkspaceState>>
  userName: string
  saveStatus: WorkspaceSaveStatus
  onSignOut: () => void
}

function WorkspaceApp({ state, setState, userName, saveStatus, onSignOut }: WorkspaceAppProps) {
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [period, setPeriod] = useState('2026-12')
  const [editor, setEditor] = useState<EditorRef | null>(null)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const [busy, setBusy] = useState(false)
  const periodOptions = useMemo(() => getMonths(state), [state])

  useEffect(() => {
    if (toast) {
      const timer = window.setTimeout(() => setToast(null), 5000)
      return () => window.clearTimeout(timer)
    }
  }, [toast])

  useEffect(() => {
    if (period !== 'all' && !periodOptions.includes(period)) setPeriod(periodOptions[0] ?? 'all')
  }, [periodOptions, period])

  const remove = (kind: EditorKind, id: string) => {
    const messages: Record<EditorKind, string> = {
      movement: 'Excluir esta movimentação?',
      production: 'Excluir este registro de envase? O saldo de óleo será recalculado.',
      delivery: 'Excluir esta entrega prevista?',
      product: 'Excluir o produto do catálogo? O histórico existente será mantido.',
    }
    if (!window.confirm(messages[kind])) return
    setState(previous => {
      if (kind === 'movement') return { ...previous, movements: previous.movements.filter(item => item.id !== id) }
      if (kind === 'production') return { ...previous, production: previous.production.filter(item => item.id !== id) }
      if (kind === 'delivery') return { ...previous, deliveries: previous.deliveries.filter(item => item.id !== id) }
      const product = previous.products.find(item => item.id === id)
      if (!product) return previous
      return {
        ...previous,
        products: previous.products.filter(item => item.id !== id),
        stockSnapshots: previous.stockSnapshots.filter(item => normalize(item.product) !== normalize(product.name)),
        openingBalances: previous.openingBalances.filter(item => normalize(item.product) !== normalize(product.name)),
      }
    })
    setToast({ message: 'Registro excluído.', tone: 'success' })
  }

  const save = (payload: EditorPayload) => {
    setState(previous => {
      if (payload.kind === 'movement') return { ...previous, movements: upsertById(previous.movements, [payload.record]) }
      if (payload.kind === 'production') return { ...previous, production: upsertById(previous.production, [payload.record]) }
      if (payload.kind === 'delivery') return { ...previous, deliveries: upsertById(previous.deliveries, [payload.record]) }

      const product = payload.record
      const oldProduct = previous.products.find(item => item.id === product.id)
      const changed = oldProduct && (oldProduct.name !== product.name || oldProduct.category !== product.category)
        ? { from: oldProduct.name, to: product.name }
        : null
      const movementRows = changed ? previous.movements.map(item => item.product === changed.from ? { ...item, product: changed.to, category: product.category } : item) : previous.movements
      const productionRows = changed ? previous.production.map(item => item.product === changed.from ? { ...item, product: changed.to } : item) : previous.production
      const deliveryRows = changed ? previous.deliveries.map(item => item.product === changed.from ? { ...item, product: changed.to } : item) : previous.deliveries
      const snapshots = changed ? previous.stockSnapshots.map(item => item.product === changed.from ? { ...item, product: changed.to, unit: product.unit, category: product.category } : item) : previous.stockSnapshots
      const openings = changed ? previous.openingBalances.map(item => item.product === changed.from ? { ...item, product: changed.to, unit: product.unit } : item) : previous.openingBalances
      if (product.category === 'granel') {
        const existing = openings.find(item => item.id === product.openingStockId) ?? openings.find(item => normalize(item.product) === normalize(product.name))
        const opening: OpeningBalance = {
          id: existing?.id ?? makeId('opening'),
          product: product.name,
          category: 'granel',
          unit: product.unit,
          quantity: payload.stockQuantity,
          asOf: payload.asOf,
          sourceLabel: existing?.sourceLabel ?? 'Saldo de referência atualizado no painel',
          sourceSheet: existing?.sourceSheet,
          sourceRow: existing?.sourceRow,
          notes: existing?.notes,
        }
        return {
          ...previous,
          products: upsertById(previous.products, [product]),
          movements: movementRows,
          production: productionRows,
          deliveries: deliveryRows,
          stockSnapshots: snapshots.filter(item => normalize(item.product) !== normalize(product.name)),
          openingBalances: upsertById(openings.filter(item => normalize(item.product) !== normalize(product.name)), [opening]),
        }
      }
      const existing = snapshots.find(item => item.id === product.openingStockId) ?? snapshots.find(item => normalize(item.product) === normalize(product.name))
      const snapshot: StockSnapshot = {
        id: existing?.id ?? makeId('snapshot'),
        product: product.name,
        category: 'fracionado',
        unit: product.unit,
        quantity: payload.stockQuantity,
        asOf: payload.asOf,
        sourceSheet: existing?.sourceSheet,
        sourceRow: existing?.sourceRow,
      }
      return {
        ...previous,
        products: upsertById(previous.products, [product]),
        movements: movementRows,
        production: productionRows,
        deliveries: deliveryRows,
        openingBalances: openings.filter(item => normalize(item.product) !== normalize(product.name)),
        stockSnapshots: upsertById(snapshots.filter(item => normalize(item.product) !== normalize(product.name)), [snapshot]),
      }
    })
    setEditor(null)
    setToast({ message: 'Alterações salvas.', tone: 'success' })
  }

  const importFile = async (file: File) => {
    setBusy(true)
    try {
      const bundle = await readExcelFile(file)
      setState(previous => ({
        products: upsertById(previous.products, bundle.products ?? []),
        movements: upsertById(previous.movements, bundle.movements ?? []),
        production: upsertById(previous.production, bundle.production ?? []),
        deliveries: upsertById(previous.deliveries, bundle.deliveries ?? []),
        stockSnapshots: upsertById(previous.stockSnapshots, bundle.stockSnapshots ?? []),
        openingBalances: upsertById(previous.openingBalances, bundle.openingBalances ?? []),
      }))
      const count = (bundle.movements?.length ?? 0) + (bundle.production?.length ?? 0) + (bundle.deliveries?.length ?? 0)
      setToast({ message: count + ' registro(s) importado(s). Linhas com o mesmo ID foram atualizadas.', tone: 'success' })
    } catch (error) {
      setToast({ message: error instanceof Error ? error.message : 'Não foi possível ler esse arquivo.', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const exportFile = async (template = false) => {
    setBusy(true)
    try {
      await exportWorkbook(state, template)
      setToast({ message: template ? 'Modelo Excel baixado.' : 'Arquivo Excel exportado.', tone: 'success' })
    } catch (error) {
      setToast({ message: error instanceof Error ? error.message : 'Não foi possível exportar o Excel.', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const updateDeliveryStatus = (id: string, status: DeliveryStatus) => {
    setState(previous => ({
      ...previous,
      deliveries: previous.deliveries.map(item => item.id === id ? { ...item, status } : item),
    }))
    setToast({ message: 'Status da entrega atualizado.', tone: 'success' })
  }

  const title = navigation.find(item => item.id === activeTab)?.label ?? 'Visão geral'
  const monthOptions = periodOptions.length ? periodOptions : ['2026-12']

  return (
    <div className="app-shell">
      <Sidebar active={activeTab} onNavigate={setActiveTab} />
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>FIO DE OURO</span><b>/</b><strong>{title}</strong></div>
          <div className="topbar-actions">
            <label className="period-control"><CalendarDays size={15} /><span>Período</span><select value={period} onChange={event => setPeriod(event.target.value)}><option value="all">Todo o histórico</option>{monthOptions.map(month => <option value={month} key={month}>{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1))}</option>)}</select><ChevronDown size={13} /></label>
            <div className={'save-status ' + (saveStatus === 'error' ? 'save-error' : '')}><span className="save-dot" />{saveStatus === 'saving' ? 'Sincronizando…' : saveStatus === 'error' ? 'Falha ao salvar' : 'Sincronizado'}</div>
            <div className="profile-chip"><span>{userName.slice(0, 1).toUpperCase()}</span><div><strong>{userName}</strong><small>Conta administrativa</small></div></div>
            <button className="icon-button sign-out-button" type="button" onClick={onSignOut} title="Sair da conta" aria-label="Sair da conta"><LogOut size={15} /></button>
          </div>
        </header>
        <div className="mobile-brand"><img src={import.meta.env.BASE_URL + 'fio-de-ouro-logo.png'} alt="" /><strong>FIO DE OURO</strong></div>
        <div className="mobile-navigation">
          {navigation.map(item => {
            const Icon = item.icon
            return <button key={item.id} className={activeTab === item.id ? 'selected' : ''} onClick={() => setActiveTab(item.id)}><Icon size={15} /><span>{item.label}</span></button>
          })}
        </div>
        <div className="page-content">
          {activeTab === 'overview' && <OverviewPage state={state} period={period} setPeriod={setPeriod} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} onCreate={kind => setEditor({ kind })} />}
          {activeTab === 'bulk' && <BulkPage state={state} period={period} onCreate={kind => setEditor({ kind })} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} />}
          {activeTab === 'fractioned' && <FractionedPage state={state} period={period} onCreate={kind => setEditor({ kind })} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} />}
          {activeTab === 'production' && <ProductionPage state={state} period={period} onCreate={kind => setEditor({ kind })} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} />}
          {activeTab === 'deliveries' && <DeliveriesPage state={state} period={period} onCreate={kind => setEditor({ kind })} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} onStatus={updateDeliveryStatus} />}
          {activeTab === 'movements' && <MovementsPage state={state} period={period} onCreate={kind => setEditor({ kind })} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} />}
          {activeTab === 'products' && <ProductsPage state={state} onCreate={kind => setEditor({ kind })} onEdit={(kind, id) => setEditor({ kind, id })} onDelete={remove} />}
          {activeTab === 'files' && <ImportExportPage state={state} onImport={importFile} onExport={exportFile} busy={busy} />}
          <footer className="page-footer"><span>Fio de Ouro · Controle de estoque e comercial</span><span>Atualizado em {formatDate(getLocalToday())}</span></footer>
        </div>
      </main>
      {editor && <EditorDialog key={editor.kind + '-' + (editor.id ?? 'new')} editor={editor} state={state} onClose={() => setEditor(null)} onSave={save} />}
      {toast && <div className={'toast-message ' + toast.tone}><span>{toast.tone === 'success' ? <Check size={15} /> : <AlertTriangle size={15} />}</span>{toast.message}<button onClick={() => setToast(null)} aria-label="Fechar aviso"><X size={14} /></button></div>}
    </div>
  )
}

function LoginScreen({
  message,
  busy,
  onSubmit,
}: {
  message: string
  busy: boolean
  onSubmit: (email: string, password: string) => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit(email.trim(), password)
  }

  return (
    <main className="login-shell">
      <section className="login-story">
        <div className="login-brand">
          <div className="brand-mark"><img src={import.meta.env.BASE_URL + 'fio-de-ouro-logo.png'} alt="" /></div>
          <div><strong>FIO DE OURO</strong><span>GESTÃO E ESTOQUE</span></div>
        </div>
        <div className="login-message">
          <span className="overline">CONTROLE · EFICIÊNCIA · RESULTADO</span>
          <h1>Seu estoque, com clareza para decidir.</h1>
          <p>Entre para consultar os painéis de óleo, fracionados, envase e entregas.</p>
        </div>
        <div className="login-footer">FIO DE OURO <span>•</span> ACESSO ADMINISTRATIVO</div>
      </section>

      <section className="login-form-wrap">
        <div className="login-card">
          <div className="login-icon"><LockKeyhole size={22} /></div>
          <span className="overline">ACESSO RESTRITO</span>
          <h2>Entrar no sistema</h2>
          <p className="muted">Use o mesmo e-mail e senha da sua conta do Cerealista Moreira.</p>
          <form onSubmit={submit}>
            <label className="login-label">
              E-mail
              <span className="login-input-wrap"><Mail size={17} /><input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="seuemail@empresa.com.br" required /></span>
            </label>
            <label className="login-label">
              Senha
              <span className="login-input-wrap"><LockKeyhole size={17} /><input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Sua senha" required /></span>
            </label>
            <button className="primary-button login-button" type="submit" disabled={busy}>
              {busy ? <RefreshCw className="spin" size={17} /> : <LockKeyhole size={17} />}
              {busy ? 'Validando acesso…' : 'Entrar'}
            </button>
          </form>
          {message && <div className="notice login-notice" role="status">{message}</div>}
          <div className="login-security"><ShieldCheck size={16} /> Acesso conferido pela conta administrativa</div>
        </div>
      </section>
    </main>
  )
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AdminProfile | null>(null)
  const [workspaceState, setWorkspaceState] = useState<WorkspaceState | null>(null)
  const [checking, setChecking] = useState(true)
  const [loginMessage, setLoginMessage] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')
  const [saveStatus, setSaveStatus] = useState<WorkspaceSaveStatus>('saved')
  const authCheckId = useRef(0)

  const verifySession = useCallback(async (currentSession: Session | null) => {
    const checkId = ++authCheckId.current
    if (!currentSession) {
      setSession(null)
      setProfile(null)
      setWorkspaceState(null)
      setWorkspaceError('')
      setChecking(false)
      setSaveStatus('saved')
      return
    }

    setSession(currentSession)
    setChecking(true)
    setLoginMessage('')

    const { data: nextProfile, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, role, active')
      .eq('id', currentSession.user.id)
      .maybeSingle()

    if (checkId !== authCheckId.current) return

    if (profileError || !nextProfile || !nextProfile.active || nextProfile.role !== 'admin') {
      setLoginMessage('Esta conta ainda não está liberada como administradora.')
      await supabase.auth.signOut()
      if (checkId !== authCheckId.current) return
      setSession(null)
      setProfile(null)
      setWorkspaceState(null)
      setChecking(false)
      return
    }

    setProfile(nextProfile)
    const { data: workspace, error: workspaceLoadError } = await supabase
      .from('fio_de_ouro_state')
      .select('payload')
      .eq('id', 'main')
      .maybeSingle()

    if (checkId !== authCheckId.current) return

    if (workspaceLoadError || !workspace) {
      setWorkspaceError('Não foi possível carregar os dados do Fio de Ouro. Tente novamente em instantes.')
      setWorkspaceState(null)
      setChecking(false)
      return
    }

    setWorkspaceState(normalizeWorkspaceState(workspace.payload))
    setWorkspaceError('')
    setChecking(false)
  }, [])

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) void verifySession(data.session)
    }).catch(() => {
      if (mounted) {
        setLoginMessage('Não foi possível conectar ao serviço de acesso.')
        setChecking(false)
      }
    })
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) void verifySession(nextSession)
    })
    return () => {
      mounted = false
      authCheckId.current += 1
      authListener.subscription.unsubscribe()
    }
  }, [verifySession])

  useEffect(() => {
    if (!session || !profile || !workspaceState) return
    setSaveStatus('saving')
    const timer = window.setTimeout(async () => {
      const { error } = await supabase.from('fio_de_ouro_state').upsert({
        id: 'main',
        payload: workspaceState as unknown as Json,
        updated_at: new Date().toISOString(),
        updated_by: session.user.id,
      })
      setSaveStatus(error ? 'error' : 'saved')
    }, 650)
    return () => window.clearTimeout(timer)
  }, [session, profile, workspaceState])

  const handleLogin = async (email: string, password: string) => {
    setLoginBusy(true)
    setLoginMessage('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setLoginMessage('Não foi possível entrar. Confira o e-mail e a senha da sua conta.')
    setLoginBusy(false)
  }

  const userName = profile?.full_name?.trim() || session?.user.email || 'Administrador'
  const setReadyWorkspaceState: Dispatch<SetStateAction<WorkspaceState>> = action => {
    setWorkspaceState(current => {
      if (!current) return current
      return typeof action === 'function' ? action(current) : action
    })
  }

  if (checking) {
    return <main className="auth-loading"><img src={import.meta.env.BASE_URL + 'fio-de-ouro-logo.png'} alt="" /><RefreshCw className="spin" size={19} /><span>Conectando ao Fio de Ouro…</span></main>
  }

  if (session && profile && workspaceError) {
    return (
      <main className="auth-error-shell">
        <div className="auth-error-card">
          <div className="login-icon"><AlertTriangle size={21} /></div>
          <h1>Não foi possível abrir os dados</h1>
          <p>{workspaceError}</p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => void verifySession(session)}>Tentar novamente</button>
            <button className="primary-button" onClick={() => void supabase.auth.signOut()}>Sair</button>
          </div>
        </div>
      </main>
    )
  }

  if (!session || !profile || !workspaceState) {
    return <LoginScreen message={loginMessage} busy={loginBusy} onSubmit={handleLogin} />
  }

  return (
    <WorkspaceApp
      state={workspaceState}
      setState={setReadyWorkspaceState}
      userName={userName}
      saveStatus={saveStatus}
      onSignOut={() => void supabase.auth.signOut()}
    />
  )
}

export default App
