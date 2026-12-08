-- Apply the currently configured product commission to historical order items
-- that were stored at 0 before the product commission field was introduced.
update public.commercial_order_items i
set commission_rate=p.commission_rate
from public.products p
where p.id=i.product_id
  and i.commission_rate=0
  and p.commission_rate>0;
