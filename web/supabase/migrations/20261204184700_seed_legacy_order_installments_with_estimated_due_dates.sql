alter table public.commercial_order_installments
  add column schedule_estimated boolean not null default false;

with legacy_orders as (
  select o.id,o.payment_method,o.order_date,o.first_due_date,
         greatest(1,coalesce(o.payment_installments,1)) as installment_count,o.total_amount
  from public.commercial_orders o
  where not exists(select 1 from public.commercial_order_installments i where i.order_id=o.id)
),
scheduled as (
  select l.*,gs.n as installment_number,
    case when l.payment_method in ('boleto','cartao_debito','cartao_credito')
      then coalesce(l.first_due_date,l.order_date)+(gs.n-1)*30
      else l.order_date end as due_date,
    case when gs.n<l.installment_count then round(l.total_amount/l.installment_count,2)
      else l.total_amount-round(l.total_amount/l.installment_count,2)*(l.installment_count-1) end as amount
  from legacy_orders l
  cross join lateral generate_series(
    1,case when l.payment_method in ('boleto','cartao_debito','cartao_credito') then l.installment_count else 1 end
  ) gs(n)
)
insert into public.commercial_order_installments(
  order_id,installment_number,payment_method,due_date,amount,schedule_estimated
)
select id,installment_number,payment_method,due_date,amount,true
from scheduled where amount>0
on conflict(order_id,installment_number) do nothing;
