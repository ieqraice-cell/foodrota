# RotaFood — Marketplace de Delivery & Construtor de Cardápios

Plataforma completa de delivery de alimentos e mercadorias estilo marketplace (iFood / Rappi), construída com React, TypeScript, Tailwind CSS, Zustand, Recharts, Express e PWA instalável, além de esquema SQL e políticas RLS prontas para Supabase.

## Principais Recursos

- **Catálogo & Descoberta**: 14 categorias de mercado, banners promocionais rotativos, busca global instantânea e filtros por loja aberta, frete grátis, taxa, tempo de entrega e avaliação.
- **Página da Loja & Customização**: Cardápio com categorias laterais fixas, preços promocionais, tags dietéticas, modal de opcionais/adicionais com validação de obrigatoriedade e máximo de escolhas, e sacola lateral persistente.
- **Checkout com ViaCEP & Acompanhamento em Tempo Real**: Busca automática de endereço via CEP (`viacep.com.br`), pagamentos PIX, Cartão e Dinheiro (com cálculo de troco) e atualização de status ao vivo via Server-Sent Events (SSE).
- **Painel Administrativo & Lojista (`/admin`)**:
  - **Dashboard com KPIs e Gráficos (Recharts)**: Faturamento, pedidos do dia, ticket médio, vendas por período e produtos/categorias mais vendidos.
  - **Construtor de Cardápio**: Upload de foto com recorte e compressão direta no navegador, categorias próprias da loja, opcionais obrigatórios/opcionais, tags, duplicação de item, ações em massa, ordenação drag-and-drop e pré-visualização como cliente.
  - **Gestão Completa**: Pedidos com impressão de comanda/cupom, lojas, categorias globais, usuários/permissões e exportação CSV de vendas.
- **PWA & Modo Escuro**: Instalável em desktop/mobile com suporte offline para navegação e alternância de tema claro/escuro.

## Instalação e Execução Local

```bash
npm install
cp .env.example .env
npm run dev
```

A aplicação inicia em `http://localhost:3000` servindo a API Express e o frontend Vite em conjunto.

## Primeiro Acesso Administrativo

Para segurança, nenhuma senha administrativa padrão é chumbada no código:
1. Acesse `/entrar` e selecione a aba **Configurar Admin**, ou defina `ADMIN_PASSCODE` no arquivo `.env`.
2. Contas de **Lojista** e **Cliente** também podem ser criadas livremente pela tela de cadastro.

## Configuração com Supabase (Opcional / Produção Externa)

1. Crie um projeto no [Supabase](https://supabase.com).
2. No **SQL Editor**, execute `supabase/schema.sql` para criar as 10 tabelas e políticas de Row Level Security (RLS).
3. Execute `supabase/seed.sql` para popular as 14 categorias, 3 lojas e 16 produtos iniciais.
4. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no arquivo `.env`.

## Deploy (Vercel / Netlify / Node)

```bash
npm run build
npm start
```

- **Vercel / Netlify (Frontend estático + Supabase)**: Configure `Build command: npm run build`, `Output directory: dist` e adicione as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- **Servidor Full-Stack (Cloud Run / Railway / Render)**: Utilize `npm run build` no build e `npm start` como comando de inicialização na porta `3000`.
