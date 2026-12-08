insert into public.chart_accounts(code,name,dre_group,direction,description,active,updated_at) values
 ('1.01','Vendas de produtos — pedidos entregues',1,'entrada','Valor preenchido automaticamente a partir dos pedidos marcados como Entregue. Não lançar novamente em Contas.',true,now()),
 ('1.02','Outras receitas de vendas',1,'entrada','Receitas adicionais diretamente relacionadas às vendas.',true,now()),
 ('1.03','Outras receitas operacionais',1,'entrada','Receitas da atividade operacional que não estejam nos códigos 1.01 e 1.02.',true,now()),
 ('2.01','Impostos sobre vendas',2,'saida','Impostos incidentes sobre as vendas.',true,now()),
 ('2.02','Devoluções de vendas',2,'saida','Devoluções e cancelamentos que reduzem a receita bruta.',true,now()),
 ('2.03','Descontos e abatimentos sobre vendas',2,'saida','Descontos comerciais e abatimentos concedidos aos clientes.',true,now()),
 ('3.01','Matéria-prima incorporada ao produto',3,'saida','Custo de matéria-prima reconhecido nos produtos vendidos.',true,now()),
 ('3.02','Embalagens e materiais diretos',3,'saida','Sacos, embalagens e outros materiais incorporados ao produto.',true,now()),
 ('3.03','Mão de obra direta',3,'saida','Mão de obra diretamente associada à fabricação dos produtos vendidos.',true,now()),
 ('3.04','Energia e custos diretos de produção',3,'saida','Energia e demais custos diretamente atribuíveis à produção.',true,now()),
 ('3.05','Outros custos diretos',3,'saida','Outros custos diretamente associados aos produtos vendidos.',true,now()),
 ('4.01','Despesas administrativas',4,'saida','Despesas administrativas e estrutura da empresa.',true,now()),
 ('4.02','Despesas comerciais',4,'saida','Despesas de vendas, marketing, comissões e atendimento comercial.',true,now()),
 ('4.03','Despesas com pessoal',4,'saida','Salários, encargos, benefícios e demais despesas de pessoal não alocadas ao CPV.',true,now()),
 ('4.04','Despesas operacionais da fábrica',4,'saida','Despesas operacionais da fábrica não classificadas no CPV.',true,now()),
 ('5.01','Receitas financeiras',5,'entrada','Rendimentos, juros recebidos e outras receitas financeiras.',true,now()),
 ('5.02','Juros de empréstimos',5,'saida','Juros e encargos de empréstimos e financiamentos.',true,now()),
 ('5.03','Taxas / deságio de desconto de boletos',5,'saida','Custo financeiro de antecipação de boletos e parcelas, inclusive antecipações de 7 dias.',true,now()),
 ('5.04','Outras despesas financeiras',5,'saida','Tarifas bancárias e demais despesas financeiras que não sejam juros ou deságio de boletos.',true,now()),
 ('6.01','Investimentos / CAPEX',6,'saida','Aquisição de máquinas, equipamentos, instalações e demais investimentos de capital.',true,now()),
 ('7.02','Retirada de sócios',7,'saida','Retiradas e distribuições de recursos aos sócios.',true,now()),
 ('7.03','Entrada de empréstimos',7,'entrada','Recursos recebidos por contratação de empréstimos e financiamentos.',true,now()),
 ('7.04','Amortização de empréstimos',7,'saida','Pagamento do principal de empréstimos e financiamentos.',true,now())
on conflict(code) do update set name=excluded.name,dre_group=excluded.dre_group,direction=excluded.direction,description=excluded.description,active=excluded.active,updated_at=now();

update public.chart_accounts set name='Transferências internas — entradas',description='Transferências entre contas bancárias próprias. Não devem ser consideradas entrada externa no DFC.',updated_at=now() where code='8.01';
update public.chart_accounts set name='Transferências internas — saídas',description='Transferências entre contas bancárias próprias. Não devem ser consideradas saída externa no DFC.',updated_at=now() where code='8.02';

update public.chart_accounts set active=false,name='Conta antiga — outras despesas não operacionais',description='Classificação antiga substituída pela estrutura personalizada da DRE.',updated_at=now()
where code='6.02' and not exists(select 1 from public.financial_entries where account_id=public.chart_accounts.id);

update public.chart_accounts set active=false,name='Conta antiga — investimentos e imobilizado (7.01)',description='Classificação antiga substituída por 6.01 (CAPEX).',updated_at=now()
where code='7.01' and not exists(select 1 from public.financial_entries where account_id=public.chart_accounts.id);
