
-- Estrutura contábil ajustada para separar competência, caixa e estoque.
alter table public.raw_materials
  add column if not exists cpv_account_code text not null default '3.01';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='raw_materials_cpv_account_code_check'
      and conrelid='public.raw_materials'::regclass
  ) then
    alter table public.raw_materials
      add constraint raw_materials_cpv_account_code_check
      check (cpv_account_code in ('3.01','3.02','3.03','3.04','3.05'));
  end if;
end $$;

alter table public.finished_goods_movements
  add column if not exists cpv_301 numeric(14,2) not null default 0,
  add column if not exists cpv_302 numeric(14,2) not null default 0,
  add column if not exists cpv_303 numeric(14,2) not null default 0,
  add column if not exists cpv_304 numeric(14,2) not null default 0,
  add column if not exists cpv_305 numeric(14,2) not null default 0;

update public.chart_accounts set
  name='Venda de Ração (À Vista)',
  description='Valor bruto de venda à vista (Pix, dinheiro e débito), reconhecido no faturamento do pedido.',
  dre_group=1,direction='entrada',active=true,updated_at=now()
where code='1.01';

update public.chart_accounts set
  name='Venda de Ração (A Prazo / 5x Semanal)',
  description='Valor total da venda a prazo reconhecido no faturamento do pedido (7/14/21/28/35 dias).',
  dre_group=1,direction='entrada',active=true,updated_at=now()
where code='1.02';

update public.chart_accounts set
  name='Outras Receitas Operacionais',
  description='Subprodutos, sobras ou sacaria reaproveitada.',
  dre_group=1,direction='entrada',active=true,updated_at=now()
where code='1.03';

update public.chart_accounts set name='Impostos sobre Vendas',
  description='DAS, ICMS, PIS/COFINS e demais impostos incidentes sobre o faturamento.',
  updated_at=now() where code='2.01';

update public.chart_accounts set name='Devoluções e Descontos Concedidos',
  description='Devoluções por avaria/validade e descontos comerciais concedidos aos clientes.',
  updated_at=now() where code='2.02';

update public.chart_accounts set name='Tarifas de Boletos e Meios de Pagamento',
  description='Emissão/liquidação de boletos normais e taxas de maquininha/Pix.',
  updated_at=now() where code='2.03';

update public.chart_accounts set name='Matéria-Prima (Grãos, Farinhas e Proteínas)',
  description='Compras ficam no estoque; o custo entra na DRE quando os produtos acabados são baixados na venda.',
  updated_at=now() where code='3.01';

update public.chart_accounts set name='Núcleos, Vitaminas e Aditivos',
  description='Compras ficam no estoque; o custo entra na DRE quando os produtos acabados são baixados na venda.',
  updated_at=now() where code='3.02';

update public.chart_accounts set name='Embalagens e Rótulos',
  description='Sacos, bobinas, fitas de costura e etiquetas; reconhecer no CPV na saída do produto vendido.',
  updated_at=now() where code='3.03';

update public.chart_accounts set name='Frete de Compra de Insumos (FOB)',
  description='Frete de entrada deve ser incorporado ao custo médio do estoque; não reconhecer imediatamente como despesa.',
  updated_at=now() where code='3.04';

update public.chart_accounts set name='Quebras e Perdas de Produção',
  description='Perdas por umidade, pragas, varredura ou lote reprovado.',
  updated_at=now() where code='3.05';

update public.chart_accounts set name='Despesas de Produção (Indiretas)',
  description='Energia da fábrica, gás/lenha, manutenção de máquinas e análises.',
  updated_at=now() where code='4.01';

update public.chart_accounts set name='Despesas Comerciais e Logística',
  description='Frete de entrega a clientes, combustível/manutenção e comissões.',
  updated_at=now() where code='4.02';

update public.chart_accounts set name='Despesas com Pessoal',
  description='Salários, encargos (FGTS/INSS), benefícios e pró-labore.',
  updated_at=now() where code='4.03';

update public.chart_accounts set name='Despesas Administrativas',
  description='Aluguel, água, internet, contador, ERP, licenças MAPA e despesas administrativas.',
  updated_at=now() where code='4.04';

update public.chart_accounts set name='Receitas Financeiras',
  description='Juros recebidos por atraso de clientes e rendimentos bancários.',
  updated_at=now() where code='5.01';

update public.chart_accounts set name='Despesas Financeiras – Juros de Empréstimos',
  description='Apenas juros e encargos das prestações de empréstimo.',
  updated_at=now() where code='5.02';

update public.chart_accounts set name='Despesas Financeiras – Desconto de Boletos',
  description='Deságio, juros de antecipação, tarifas de borderô e IOF.',
  updated_at=now() where code='5.03';

update public.chart_accounts set name='Outras Despesas Financeiras',
  description='Tarifas de conta, DOC/TED e juros por atraso a fornecedores.',
  updated_at=now() where code='5.04';

update public.chart_accounts set name='Investimentos e Imobilizado (CAPEX)',
  description='Compra de máquinas, equipamentos, veículos e reformas. Não entra na DRE.',
  dre_group=6,direction='saida',active=true,updated_at=now()
where code='6.01';

update public.chart_accounts set name='Receitas / Despesas Não Operacionais',
  description='Venda de equipamento usado ou eventos extraordinários. Entra no resultado da DRE.',
  dre_group=6,direction='entrada',active=true,updated_at=now()
where code='6.02';

update public.chart_accounts set name='Transferências entre Contas',
  description='Transferência entre bancos ou caixa físico e banco próprios. Não altera o caixa consolidado.',
  dre_group=7,direction='saida',active=true,updated_at=now()
where code='7.01';

update public.chart_accounts set name='Aporte / Retirada de Sócios (Lucros)',
  description='Entrada de capital dos sócios ou distribuição de lucros. Não entra na DRE.',
  dre_group=7,direction='saida',active=true,updated_at=now()
where code='7.02';

update public.chart_accounts set name='Entrada de Empréstimos Obtidos',
  description='Valor líquido recebido ao contratar empréstimo.',
  dre_group=7,direction='entrada',active=true,updated_at=now()
where code='7.03';

update public.chart_accounts set name='Amortização de Empréstimos (Principal)',
  description='Parte do principal devolvida no pagamento da parcela do empréstimo.',
  dre_group=7,direction='saida',active=true,updated_at=now()
where code='7.04';

insert into public.chart_accounts(code,name,dre_group,direction,description,active,updated_at)
values ('7.05','Antecipação / Desconto de Boletos (Principal)',7,'entrada',
  'Valor bruto dos boletos antecipados para controle de carteira e caixa. A tarifa/deságio é lançada separadamente em 5.03.',
  true,now())
on conflict(code) do update set
  name=excluded.name,dre_group=excluded.dre_group,direction=excluded.direction,
  description=excluded.description,active=true,updated_at=now();

-- As contas antigas de transferência são arquivadas; a conta única 7.01 aceita entrada ou saída.
update public.chart_accounts set active=false,
  description='Código antigo substituído pela conta única 7.01 — Transferências entre Contas.',
  updated_at=now()
where code in ('8.01','8.02');

-- Calcula o CPV dos produtos acabados pelo custo médio móvel dos lotes produzidos.
-- A compra da matéria-prima não gera CPV; a baixa por faturamento gera o custo da venda.
create or replace function public.capture_finished_goods_cpv_before_insert()
returns trigger
language plpgsql
set search_path=''
as $function$
declare
  v_bags numeric;
  v_301 numeric;
  v_302 numeric;
  v_303 numeric;
  v_304 numeric;
  v_305 numeric;
begin
  if new.movement_type not in ('order_out','production_correction_out') then
    return new;
  end if;

  select
    coalesce(sum(case when movement_type='production_in' then quantity_bags
      when movement_type in ('order_out','production_correction_out') then -quantity_bags else 0 end),0),
    coalesce(sum(case when movement_type='production_in' then cpv_301
      when movement_type in ('order_out','production_correction_out') then -cpv_301 else 0 end),0),
    coalesce(sum(case when movement_type='production_in' then cpv_302
      when movement_type in ('order_out','production_correction_out') then -cpv_302 else 0 end),0),
    coalesce(sum(case when movement_type='production_in' then cpv_303
      when movement_type in ('order_out','production_correction_out') then -cpv_303 else 0 end),0),
    coalesce(sum(case when movement_type='production_in' then cpv_304
      when movement_type in ('order_out','production_correction_out') then -cpv_304 else 0 end),0),
    coalesce(sum(case when movement_type='production_in' then cpv_305
      when movement_type in ('order_out','production_correction_out') then -cpv_305 else 0 end),0)
  into v_bags,v_301,v_302,v_303,v_304,v_305
  from public.finished_goods_movements
  where product_id=new.product_id;

  if v_bags>0 then
    new.cpv_301:=round(v_301/v_bags*new.quantity_bags,2);
    new.cpv_302:=round(v_302/v_bags*new.quantity_bags,2);
    new.cpv_303:=round(v_303/v_bags*new.quantity_bags,2);
    new.cpv_304:=round(v_304/v_bags*new.quantity_bags,2);
    new.cpv_305:=round(v_305/v_bags*new.quantity_bags,2);
  else
    new.cpv_301:=0; new.cpv_302:=0; new.cpv_303:=0; new.cpv_304:=0; new.cpv_305:=0;
  end if;
  return new;
end;
$function$;

create or replace function public.refresh_finished_goods_cpv_after_stock_exit()
returns trigger
language plpgsql
set search_path=''
as $function$
declare
  v_product_id uuid;
  v_total_bags numeric;
begin
  if new.production_id is null or new.movement_type<>'exit' then
    return new;
  end if;

  select product_id into v_product_id
  from public.production_records where id=new.production_id;

  if v_product_id is null then return new; end if;

  select coalesce(sum(quantity_bags),0) into v_total_bags
  from public.finished_goods_movements
  where production_id=new.production_id
    and product_id=v_product_id
    and movement_type='production_in';

  if v_total_bags<=0 then return new; end if;

  update public.finished_goods_movements fg
  set
    cpv_301=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.01'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_302=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.02'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_303=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.03'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_304=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.04'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_305=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.05'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2)
  where fg.production_id=new.production_id
    and fg.product_id=v_product_id
    and fg.movement_type='production_in';

  return new;
end;
$function$;

-- Reprocessa a formação de custo dos produtos produzidos já registrados.
with production_bags as (
  select production_id,product_id,sum(quantity_bags) as bags
  from public.finished_goods_movements
  where movement_type='production_in' and production_id is not null
  group by production_id,product_id
)
update public.finished_goods_movements fg
set
  cpv_301=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost) from public.stock_movements sm
    join public.raw_materials rm on rm.id=sm.raw_material_id
    where sm.production_id=fg.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.01'),0)
    * fg.quantity_bags/nullif(pb.bags,0),2),
  cpv_302=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost) from public.stock_movements sm
    join public.raw_materials rm on rm.id=sm.raw_material_id
    where sm.production_id=fg.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.02'),0)
    * fg.quantity_bags/nullif(pb.bags,0),2),
  cpv_303=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost) from public.stock_movements sm
    join public.raw_materials rm on rm.id=sm.raw_material_id
    where sm.production_id=fg.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.03'),0)
    * fg.quantity_bags/nullif(pb.bags,0),2),
  cpv_304=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost) from public.stock_movements sm
    join public.raw_materials rm on rm.id=sm.raw_material_id
    where sm.production_id=fg.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.04'),0)
    * fg.quantity_bags/nullif(pb.bags,0),2),
  cpv_305=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost) from public.stock_movements sm
    join public.raw_materials rm on rm.id=sm.raw_material_id
    where sm.production_id=fg.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.05'),0)
    * fg.quantity_bags/nullif(pb.bags,0),2)
from production_bags pb
where fg.production_id=pb.production_id and fg.product_id=pb.product_id
  and fg.movement_type='production_in';

-- Recalcula a saída histórica pelo custo médio disponível antes de cada baixa.
do $function$
declare
  v_move record;
  v_bags numeric;
  v_301 numeric;
  v_302 numeric;
  v_303 numeric;
  v_304 numeric;
  v_305 numeric;
begin
  for v_move in
    select id,product_id,quantity_bags,movement_date,created_at
    from public.finished_goods_movements
    where movement_type in ('order_out','production_correction_out')
    order by movement_date,created_at,id
  loop
    select
      coalesce(sum(case when movement_type='production_in' then quantity_bags
        when movement_type in ('order_out','production_correction_out') then -quantity_bags else 0 end),0),
      coalesce(sum(case when movement_type='production_in' then cpv_301
        when movement_type in ('order_out','production_correction_out') then -cpv_301 else 0 end),0),
      coalesce(sum(case when movement_type='production_in' then cpv_302
        when movement_type in ('order_out','production_correction_out') then -cpv_302 else 0 end),0),
      coalesce(sum(case when movement_type='production_in' then cpv_303
        when movement_type in ('order_out','production_correction_out') then -cpv_303 else 0 end),0),
      coalesce(sum(case when movement_type='production_in' then cpv_304
        when movement_type in ('order_out','production_correction_out') then -cpv_304 else 0 end),0),
      coalesce(sum(case when movement_type='production_in' then cpv_305
        when movement_type in ('order_out','production_correction_out') then -cpv_305 else 0 end),0)
    into v_bags,v_301,v_302,v_303,v_304,v_305
    from public.finished_goods_movements
    where product_id=v_move.product_id
      and (movement_date,created_at,id)<(v_move.movement_date,v_move.created_at,v_move.id);

    update public.finished_goods_movements
    set
      cpv_301=case when v_bags>0 then round(v_301/v_bags*v_move.quantity_bags,2) else 0 end,
      cpv_302=case when v_bags>0 then round(v_302/v_bags*v_move.quantity_bags,2) else 0 end,
      cpv_303=case when v_bags>0 then round(v_303/v_bags*v_move.quantity_bags,2) else 0 end,
      cpv_304=case when v_bags>0 then round(v_304/v_bags*v_move.quantity_bags,2) else 0 end,
      cpv_305=case when v_bags>0 then round(v_305/v_bags*v_move.quantity_bags,2) else 0 end
    where id=v_move.id;
  end loop;
end;
$function$;

drop trigger if exists trg_capture_finished_goods_cpv on public.finished_goods_movements;
create trigger trg_capture_finished_goods_cpv
before insert on public.finished_goods_movements
for each row execute function public.capture_finished_goods_cpv_before_insert();

drop trigger if exists trg_refresh_finished_goods_cpv on public.stock_movements;
create trigger trg_refresh_finished_goods_cpv
after insert on public.stock_movements
for each row when (new.production_id is not null and new.movement_type='exit')
execute function public.refresh_finished_goods_cpv_after_stock_exit();

