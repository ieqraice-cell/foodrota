import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  hashPassword,
  loadDb,
  sanitizeUser,
  saveDb,
  verifyPassword,
  type StoredUser,
} from './server/db';
import type {
  Address,
  NeighborhoodDeliveryFee,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductOptionGroup,
  ProductTag,
  SelectedOrderOption,
  Store,
  UserRole,
} from './src/types/domain';
import { resolveStoreDeliveryFee } from './src/lib/deliveryFee';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface TokenPayload {
  uid: string;
  role: UserRole;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function signToken(user: StoredUser): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function resolveAuthUser(req: AuthedRequest): StoredUser | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) return undefined;
  const db = loadDb();
  const user = db.users.find((u) => u.id === payload.uid);
  if (!user || user.bloqueado) return undefined;
  return user;
}

function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  req.authUser = resolveAuthUser(req);
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = resolveAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = resolveAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ error: 'Você não tem permissão para acessar este recurso.' });
      return;
    }
    req.authUser = user;
    next();
  };
}

function slugifyText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `item-${Date.now()}`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sanitizeNeighborhoodFees(input: unknown): NeighborhoodDeliveryFee[] {
  if (!Array.isArray(input)) return [];
  const result: NeighborhoodDeliveryFee[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const rawBairro = (item as { bairro?: unknown }).bairro;
    const rawTaxa = (item as { taxa?: unknown }).taxa;
    if (typeof rawBairro !== 'string' || !rawBairro.trim()) continue;
    const numTaxa = Number(rawTaxa);
    result.push({
      bairro: rawBairro.trim(),
      taxa: Number.isFinite(numTaxa) && numTaxa >= 0 ? roundMoney(numTaxa) : 0,
    });
  }
  return result;
}

// SSE Broadcast Manager
const sseClients = new Set<Response>();

function broadcastEvent(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sanitizeImageUrl(url: unknown, fallback = ''): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function isValidImageMagic(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // SSE endpoint for live order & catalog notifications
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================

  app.get('/api/auth/admin-status', (_req: Request, res: Response) => {
    const db = loadDb();
    const hasAdmin = db.users.some((u) => u.role === 'admin' && !u.bloqueado);
    const requiresEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    res.json({ hasAdmin, requiresEnvPasscode });
  });

  app.post('/api/auth/claim-admin', (req: Request, res: Response) => {
    const db = loadDb();
    const hasAdmin = db.users.some((u) => u.role === 'admin' && !u.bloqueado);
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    const { nome, username, email, password, passcode } = req.body as {
      nome?: string;
      username?: string;
      email?: string;
      password?: string;
      passcode?: string;
    };

    if (hasAdmin) {
      if (!envPasscode || passcode !== envPasscode) {
        res.status(409).json({
          error: 'Já existe um administrador configurado. Entre com sua conta ou informe o ADMIN_PASSCODE.',
        });
        return;
      }
    } else if (envPasscode && passcode !== envPasscode) {
      res.status(403).json({ error: 'Código de ativação administrativa inválido.' });
      return;
    }

    if (!nome?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Informe nome, e-mail válido e senha com no mínimo 6 caracteres.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username?.trim().toLowerCase() || undefined;
    if (
      db.users.some(
        (u) =>
          u.email === normalizedEmail ||
          (normalizedUsername && u.username?.toLowerCase() === normalizedUsername)
      )
    ) {
      res.status(409).json({ error: 'Já existe uma conta cadastrada com este usuário ou e-mail.' });
      return;
    }

    const newAdmin: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      nome: nome.trim(),
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      role: 'admin',
      telefone: '(11) 99999-0000',
      bloqueado: false,
      createdAt: new Date().toISOString(),
    };

    db.users.push(newAdmin);
    saveDb(db);

    const token = signToken(newAdmin);
    res.status(201).json({ token, user: sanitizeUser(newAdmin), addresses: [] });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const db = loadDb();
    const {
      nome,
      email,
      password,
      telefone,
      role,
      storeName,
      categoriaId,
      categoriasIds,
      taxaEntrega,
      taxasPorBairro,
    } = req.body as {
      nome?: string;
      email?: string;
      password?: string;
      telefone?: string;
      role?: UserRole;
      storeName?: string;
      categoriaId?: string;
      categoriasIds?: string[];
      taxaEntrega?: number;
      taxasPorBairro?: NeighborhoodDeliveryFee[];
    };

    if (!nome?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Preencha nome, e-mail e senha (mínimo 6 caracteres).' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'Este e-mail já está em uso.' });
      return;
    }

    const assignedRole: UserRole = role === 'lojista' ? 'lojista' : 'cliente';
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      nome: nome.trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      role: assignedRole,
      telefone: telefone?.trim() || '(11) 99000-0000',
      bloqueado: false,
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);

    if (assignedRole === 'lojista') {
      const storeTitle = storeName?.trim() || `Loja de ${newUser.nome.split(' ')[0]}`;
      const baseSlug = slugifyText(storeTitle);
      const uniqueSlug = db.stores.some((s) => s.slug === baseSlug)
        ? `${baseSlug}-${Date.now().toString().slice(-4)}`
        : baseSlug;
      const storeId = `store-${crypto.randomUUID().slice(0, 8)}`;
      const primaryCategoryId =
        categoriaId && db.categories.some((c) => c.id === categoriaId)
          ? categoriaId
          : db.categories[0]?.id || 'cat-lanches';
      const extraCategories = Array.isArray(categoriasIds)
        ? categoriasIds.filter((cid) => db.categories.some((c) => c.id === cid))
        : [];
      const mergedCategories = Array.from(new Set([primaryCategoryId, ...extraCategories]));
      const defaultFee =
        typeof taxaEntrega === 'number' && Number.isFinite(taxaEntrega) && taxaEntrega >= 0
          ? roundMoney(taxaEntrega)
          : 5.9;
      const customNeighborhoodFees = sanitizeNeighborhoodFees(taxasPorBairro);

      const newStore: Store = {
        id: storeId,
        ownerId: newUser.id,
        nome: storeTitle,
        slug: uniqueSlug,
        logoUrl: '/src/assets/images/craft_kitchen_grill_1795729147483.jpg',
        bannerUrl: '/src/assets/images/hero_smash_burger_1795729144202.jpg',
        descricao: 'Cardápio personalizado criado no Construtor de Cardápios.',
        endereco: 'Endereço a configurar — São Paulo, SP',
        categoriaId: primaryCategoryId,
        categoriasIds: mergedCategories,
        taxaEntrega: defaultFee,
        taxasPorBairro: customNeighborhoodFees,
        tempoMedio: 35,
        avaliacao: 5.0,
        totalAvaliacoes: 0,
        aberto: true,
        status: 'aberta',
        pagamentosAceitos: ['pix', 'cartao', 'dinheiro'],
        horarioJson: { abertura: '10:00', fechamento: '23:00' },
      };
      db.stores.push(newStore);
      db.storeCategories.push({
        id: `sc-${crypto.randomUUID().slice(0, 8)}`,
        storeId,
        nome: 'Destaques do Cardápio',
        ordem: 1,
        ativo: true,
      });
    }

    saveDb(db);
    const token = signToken(newUser);
    res.status(201).json({ token, user: sanitizeUser(newUser), addresses: [] });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const db = loadDb();
    const { identifier, email, password } = req.body as {
      identifier?: string;
      email?: string;
      password?: string;
    };
    const rawLogin = (identifier || email || '').trim().toLowerCase();
    if (!rawLogin || !password) {
      res.status(400).json({ error: 'Informe usuário ou e-mail e senha.' });
      return;
    }

    const user = db.users.find(
      (u) => u.email === rawLogin || (u.username && u.username.toLowerCase() === rawLogin)
    );
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Usuário/e-mail ou senha inválidos.' });
      return;
    }

    if (user.bloqueado) {
      res.status(403).json({ error: 'Esta conta foi bloqueada pelo administrador.' });
      return;
    }

    const token = signToken(user);
    const addresses = db.addresses.filter((a) => a.userId === user.id);
    res.json({ token, user: sanitizeUser(user), addresses });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = req.authUser!;
    const addresses = db.addresses.filter((a) => a.userId === user.id);
    res.json({ user: sanitizeUser(user), addresses });
  });

  app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const { nome, telefone, avatar } = req.body as {
      nome?: string;
      telefone?: string;
      avatar?: string;
    };

    if (nome?.trim()) user.nome = nome.trim();
    if (typeof telefone === 'string') user.telefone = telefone.trim();
    if (typeof avatar === 'string') user.avatar = sanitizeImageUrl(avatar, user.avatar || '');

    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/addresses', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const userId = req.authUser!.id;
    const { apelido, rua, numero, bairro, cidade, uf, cep, complemento, padrao } = req.body as Partial<Address>;

    if (!rua?.trim() || !numero?.trim() || !bairro?.trim() || !cidade?.trim() || !cep?.trim()) {
      res.status(400).json({ error: 'Preencha todos os campos obrigatórios do endereço.' });
      return;
    }

    if (padrao) {
      db.addresses.forEach((a) => {
        if (a.userId === userId) a.padrao = false;
      });
    }

    const address: Address = {
      id: `addr-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      apelido: apelido?.trim() || 'Casa',
      rua: rua.trim(),
      numero: numero.trim(),
      bairro: bairro.trim(),
      cidade: cidade.trim(),
      uf: (uf?.trim() || 'SP').toUpperCase().slice(0, 2),
      cep: cep.trim(),
      complemento: complemento?.trim() || '',
      padrao: Boolean(padrao) || !db.addresses.some((a) => a.userId === userId),
    };

    db.addresses.push(address);
    saveDb(db);
    res.status(201).json({ address });
  });

  app.delete('/api/auth/addresses/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const idx = db.addresses.findIndex(
      (a) => a.id === req.params.id && (a.userId === req.authUser!.id || req.authUser!.role === 'admin')
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Endereço não encontrado.' });
      return;
    }
    db.addresses.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // =========================================================================
  // PUBLIC MARKETPLACE CATALOG ROUTES
  // =========================================================================

  app.get('/api/catalog', (_req: Request, res: Response) => {
    const db = loadDb();
    const categories = [...db.categories]
      .filter((c) => c.ativo)
      .sort((a, b) => a.ordem - b.ordem);
    const banners = [...db.settings.banners]
      .filter((b) => b.ativo)
      .sort((a, b) => a.ordem - b.ordem);
    const stores = db.stores.map((store) => ({
      ...store,
      productCount: db.products.filter((p) => p.storeId === store.id && p.disponivel).length,
    }));

    res.json({
      categories,
      stores,
      banners,
      minOrderValue: db.settings.minOrderValue,
    });
  });

  app.get('/api/stores/:slug', (req: Request, res: Response) => {
    const db = loadDb();
    const store = db.stores.find((s) => s.slug === req.params.slug || s.id === req.params.slug);
    if (!store) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }

    const category = db.categories.find((c) => c.id === store.categoriaId) || null;
    const storeCategories = [...db.storeCategories]
      .filter((c) => c.storeId === store.id && c.ativo)
      .sort((a, b) => a.ordem - b.ordem);
    const products = [...db.products]
      .filter((p) => p.storeId === store.id)
      .sort((a, b) => a.ordem - b.ordem);
    const reviews = [...db.reviews]
      .filter((r) => r.storeId === store.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      store,
      category,
      storeCategories,
      products,
      reviews,
    });
  });

  // =========================================================================
  // FILE UPLOAD (IMAGE CROP/COMPRESSION TARGET)
  // =========================================================================

  app.post('/api/uploads', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearerToken) {
      res.status(401).json({ error: 'Faça login antes de enviar imagens.' });
      return;
    }

    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      if (!cfg.apiKey) {
        res.status(500).json({ error: 'Configuração do Firebase ausente no servidor.' });
        return;
      }
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: bearerToken }),
        }
      );
      const lookupJson = (await lookupRes.json()) as { users?: Array<{ localId?: string; emailVerified?: boolean }> };
      if (!lookupRes.ok || !lookupJson.users || !lookupJson.users[0]?.localId) {
        res.status(401).json({ error: 'Sessão do Firebase inválida ou expirada.' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'Não foi possível validar sua sessão.' });
      return;
    }

    const { mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };

    const allowedMimes: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };

    if (!mimeType || !allowedMimes[mimeType] || typeof dataBase64 !== 'string') {
      res.status(400).json({ error: 'Formato inválido. Envie uma imagem JPG, PNG ou WebP.' });
      return;
    }

    const base64Clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    if (!base64Clean || base64Clean.length > 4_500_000) {
      res.status(413).json({ error: 'Imagem muito grande. O limite máximo é 3 MB.' });
      return;
    }

    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length > 3_200_000 || !isValidImageMagic(buffer, mimeType)) {
      res.status(400).json({ error: 'Conteúdo da imagem inválido ou acima do tamanho permitido.' });
      return;
    }

    const safeFileName = `${crypto.randomUUID()}.${allowedMimes[mimeType]}`;
    const resolvedTarget = path.resolve(UPLOADS_DIR, safeFileName);
    if (!resolvedTarget.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Caminho de upload inválido.' });
      return;
    }

    fs.writeFileSync(resolvedTarget, buffer);
    res.status(201).json({ url: `/uploads/${safeFileName}` });
  });

  // =========================================================================
  // ORDERS & REVIEWS (SERVER-AUTHORITATIVE PRICING + RBAC + SSE)
  // =========================================================================

  app.post('/api/orders', attachOptionalAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const {
      storeId,
      clienteNome,
      clienteTelefone,
      endereco,
      formaPagamento,
      troco,
      observacoes,
      itens,
    } = req.body as {
      storeId?: string;
      clienteNome?: string;
      clienteTelefone?: string;
      endereco?: Order['enderecoJson'];
      formaPagamento?: PaymentMethod;
      troco?: number | null;
      observacoes?: string;
      itens?: Array<{
        productId: string;
        quantidade: number;
        optionIds?: string[];
        observacao?: string;
      }>;
    };

    const store = db.stores.find((s) => s.id === storeId);
    if (!store) {
      res.status(404).json({ error: 'Loja selecionada não encontrada.' });
      return;
    }

    if (!store.aberto || store.status !== 'aberta') {
      res.status(400).json({ error: 'Esta loja está fechada ou pausada no momento.' });
      return;
    }

    if (!clienteNome?.trim() || !clienteTelefone?.trim()) {
      res.status(400).json({ error: 'Informe nome e telefone para contato.' });
      return;
    }

    if (
      !endereco ||
      !endereco.rua?.trim() ||
      !endereco.numero?.trim() ||
      !endereco.bairro?.trim() ||
      !endereco.cidade?.trim() ||
      !endereco.cep?.trim()
    ) {
      res.status(400).json({ error: 'Endereço de entrega incompleto.' });
      return;
    }

    if (!formaPagamento || !store.pagamentosAceitos.includes(formaPagamento)) {
      res.status(400).json({ error: 'Forma de pagamento não aceita por esta loja.' });
      return;
    }

    if (!Array.isArray(itens) || itens.length === 0) {
      res.status(400).json({ error: 'Seu carrinho está vazio.' });
      return;
    }

    const orderItems: OrderItem[] = [];
    let subtotal = 0;

    for (const rawItem of itens) {
      const product = db.products.find((p) => p.id === rawItem.productId && p.storeId === store.id);
      if (!product) {
        res.status(400).json({ error: 'Um dos produtos do carrinho não pertence a esta loja.' });
        return;
      }
      if (!product.disponivel) {
        res.status(400).json({ error: `O item "${product.nome}" está esgotado no momento.` });
        return;
      }

      const qty = Math.max(1, Math.min(50, Math.floor(Number(rawItem.quantidade) || 1)));
      const requestedOptIds = new Set(Array.isArray(rawItem.optionIds) ? rawItem.optionIds : []);
      const selectedOptions: SelectedOrderOption[] = [];
      let optionsTotal = 0;

      for (const group of product.optionGroups) {
        const pickedInGroup = group.itens.filter((it) => requestedOptIds.has(it.id));
        if (group.obrigatorio && pickedInGroup.length === 0) {
          res.status(400).json({
            error: `Selecione uma opção obrigatória em "${group.nome}" para "${product.nome}".`,
          });
          return;
        }
        if (pickedInGroup.length > group.maxEscolhas) {
          res.status(400).json({
            error: `Limite de escolhas excedido em "${group.nome}" para "${product.nome}".`,
          });
          return;
        }
        for (const picked of pickedInGroup) {
          selectedOptions.push({
            groupId: group.id,
            groupName: group.nome,
            itemId: picked.id,
            nome: picked.nome,
            preco: picked.preco,
          });
          optionsTotal += picked.preco;
        }
      }

      const activePrice =
        typeof product.precoPromo === 'number' && product.precoPromo >= 0 && product.precoPromo < product.preco
          ? product.precoPromo
          : product.preco;
      const unitPrice = roundMoney(activePrice + optionsTotal);
      subtotal = roundMoney(subtotal + unitPrice * qty);

      orderItems.push({
        id: `oi-${crypto.randomUUID().slice(0, 8)}`,
        productId: product.id,
        nomeSnapshot: product.nome,
        fotoSnapshot: product.fotoUrl,
        quantidade: qty,
        precoUnitario: unitPrice,
        opcionais: selectedOptions,
        observacao: rawItem.observacao?.trim() || '',
      });
    }

    const { fee: resolvedFee } = resolveStoreDeliveryFee(store, endereco.bairro);
    const taxaEntrega = roundMoney(resolvedFee);
    const total = roundMoney(subtotal + taxaEntrega);

    let parsedTroco: number | null = null;
    if (formaPagamento === 'dinheiro' && troco !== undefined && troco !== null && Number(troco) > 0) {
      parsedTroco = roundMoney(Number(troco));
    }

    const now = new Date().toISOString();
    const orderCode = `RF-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: Order = {
      id: `ord-${crypto.randomUUID().slice(0, 10)}`,
      codigo: orderCode,
      userId: req.authUser ? req.authUser.id : null,
      storeId: store.id,
      storeName: store.nome,
      clienteNome: clienteNome.trim(),
      clienteTelefone: clienteTelefone.trim(),
      enderecoJson: {
        rua: endereco.rua.trim(),
        numero: endereco.numero.trim(),
        bairro: endereco.bairro.trim(),
        cidade: endereco.cidade.trim(),
        uf: (endereco.uf || 'SP').trim().toUpperCase().slice(0, 2),
        cep: endereco.cep.trim(),
        complemento: endereco.complemento?.trim() || '',
      },
      status: 'recebido',
      subtotal,
      taxaEntrega,
      total,
      formaPagamento,
      troco: parsedTroco,
      observacoes: observacoes?.trim() || '',
      itens: orderItems,
      createdAt: now,
      updatedAt: now,
      reviewed: false,
    };

    db.orders.unshift(newOrder);
    saveDb(db);
    broadcastEvent('order_created', { order: newOrder });
    res.status(201).json({ order: newOrder });
  });

  app.get('/api/orders', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = req.authUser!;
    let visibleOrders: Order[] = [];

    if (user.role === 'admin') {
      visibleOrders = [...db.orders];
    } else if (user.role === 'lojista') {
      const ownedStoreIds = new Set(db.stores.filter((s) => s.ownerId === user.id).map((s) => s.id));
      visibleOrders = db.orders.filter((o) => ownedStoreIds.has(o.storeId) || o.userId === user.id);
    } else {
      visibleOrders = db.orders.filter((o) => o.userId === user.id);
    }

    visibleOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ orders: visibleOrders });
  });

  app.get('/api/orders/:id', attachOptionalAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id || o.codigo === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    // If order belongs to a registered user, verify access unless admin or store owner
    if (order.userId) {
      const user = req.authUser;
      const store = db.stores.find((s) => s.id === order.storeId);
      const isAllowed =
        user &&
        (user.role === 'admin' ||
          order.userId === user.id ||
          (user.role === 'lojista' && store?.ownerId === user.id));
      if (!isAllowed) {
        res.status(403).json({ error: 'Faça login com a conta do pedido para visualizá-lo.' });
        return;
      }
    }

    res.json({ order });
  });

  app.patch(
    '/api/orders/:id/status',
    requireRole('admin', 'lojista'),
    (req: AuthedRequest, res: Response) => {
      const db = loadDb();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Pedido não encontrado.' });
        return;
      }

      const store = db.stores.find((s) => s.id === order.storeId);
      if (req.authUser!.role === 'lojista' && store?.ownerId !== req.authUser!.id) {
        res.status(403).json({ error: 'Você só pode atualizar pedidos da sua própria loja.' });
        return;
      }

      const { status } = req.body as { status?: OrderStatus };
      const validStatuses: OrderStatus[] = ['recebido', 'preparando', 'saiu_entrega', 'entregue', 'cancelado'];
      if (!status || !validStatuses.includes(status)) {
        res.status(400).json({ error: 'Status de pedido inválido.' });
        return;
      }

      order.status = status;
      order.updatedAt = new Date().toISOString();
      saveDb(db);

      broadcastEvent('order_updated', { order });
      res.json({ order });
    }
  );

  app.post('/api/reviews', attachOptionalAuth, (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const { orderId, nota, comentario } = req.body as {
      orderId?: string;
      nota?: number;
      comentario?: string;
    };

    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    if (order.status !== 'entregue') {
      res.status(400).json({ error: 'Avalie o pedido somente após a entrega.' });
      return;
    }
    if (order.reviewed || db.reviews.some((r) => r.orderId === order.id)) {
      res.status(409).json({ error: 'Este pedido já foi avaliado.' });
      return;
    }
    if (order.userId && req.authUser && order.userId !== req.authUser.id && req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'Você não pode avaliar este pedido.' });
      return;
    }

    const score = Math.max(1, Math.min(5, Math.round(Number(nota) || 5)));
    const review = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      orderId: order.id,
      userId: req.authUser?.id || order.userId,
      storeId: order.storeId,
      clienteNome: req.authUser?.nome || order.clienteNome,
      nota: score,
      comentario: comentario?.trim() || '',
      createdAt: new Date().toISOString(),
    };

    db.reviews.unshift(review);
    order.reviewed = true;

    const store = db.stores.find((s) => s.id === order.storeId);
    if (store) {
      const storeReviews = db.reviews.filter((r) => r.storeId === store.id);
      const totalVotes = store.totalAvaliacoes + 1;
      const weightedSum = store.avaliacao * store.totalAvaliacoes + score;
      store.totalAvaliacoes = Math.max(totalVotes, storeReviews.length);
      store.avaliacao = Math.round((weightedSum / totalVotes) * 10) / 10;
    }

    saveDb(db);
    res.status(201).json({ review });
  });

  // =========================================================================
  // MERCHANT & MENU BUILDER ROUTES (ROLE: ADMIN OR LOJISTA OWNER)
  // =========================================================================

  function canAccessStore(user: StoredUser, store: Store): boolean {
    return user.role === 'admin' || store.ownerId === user.id;
  }

  app.get('/api/merchant/stores', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = req.authUser!;
    const stores =
      user.role === 'admin' ? db.stores : db.stores.filter((s) => s.ownerId === user.id);

    const storeIds = new Set(stores.map((s) => s.id));
    const storeCategories = db.storeCategories.filter((sc) => storeIds.has(sc.storeId));
    const products = db.products.filter((p) => storeIds.has(p.storeId));

    res.json({ stores, storeCategories, products });
  });

  app.post('/api/merchant/stores', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = req.authUser!;
    const body = req.body as Partial<Store>;

    if (!body.nome?.trim() || !body.categoriaId) {
      res.status(400).json({ error: 'Informe nome e categoria da loja.' });
      return;
    }

    const baseSlug = slugifyText(body.nome);
    const slug = db.stores.some((s) => s.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;

    const newStore: Store = {
      id: `store-${crypto.randomUUID().slice(0, 8)}`,
      ownerId: user.role === 'admin' && body.ownerId !== undefined ? body.ownerId : user.id,
      nome: body.nome.trim(),
      slug,
      logoUrl: sanitizeImageUrl(body.logoUrl, '/src/assets/images/craft_kitchen_grill_1795729147483.jpg'),
      bannerUrl: sanitizeImageUrl(body.bannerUrl, '/src/assets/images/hero_smash_burger_1795729144202.jpg'),
      descricao: body.descricao?.trim() || '',
      endereco: body.endereco?.trim() || 'São Paulo, SP',
      categoriaId: body.categoriaId,
      categoriasIds: Array.isArray(body.categoriasIds)
        ? Array.from(new Set([body.categoriaId, ...body.categoriasIds]))
        : [body.categoriaId],
      taxaEntrega: Math.max(0, roundMoney(Number(body.taxaEntrega) || 0)),
      taxasPorBairro: sanitizeNeighborhoodFees(body.taxasPorBairro),
      tempoMedio: Math.max(5, Number(body.tempoMedio) || 35),
      avaliacao: 5.0,
      totalAvaliacoes: 0,
      aberto: body.status !== 'fechada' && body.status !== 'pausada',
      status: body.status || 'aberta',
      pagamentosAceitos:
        Array.isArray(body.pagamentosAceitos) && body.pagamentosAceitos.length > 0
          ? body.pagamentosAceitos
          : ['pix', 'cartao', 'dinheiro'],
      horarioJson: body.horarioJson || { abertura: '10:00', fechamento: '23:00' },
    };

    db.stores.push(newStore);
    db.storeCategories.push({
      id: `sc-${crypto.randomUUID().slice(0, 8)}`,
      storeId: newStore.id,
      nome: 'Principais',
      ordem: 1,
      ativo: true,
    });
    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'store_created', storeId: newStore.id });
    res.status(201).json({ store: newStore });
  });

  app.put('/api/merchant/stores/:id', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const store = db.stores.find((s) => s.id === req.params.id);
    if (!store) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    if (!canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Acesso negado para editar esta loja.' });
      return;
    }

    const body = req.body as Partial<Store>;
    if (body.nome?.trim()) store.nome = body.nome.trim();
    if (typeof body.descricao === 'string') store.descricao = body.descricao.trim();
    if (typeof body.endereco === 'string') store.endereco = body.endereco.trim();
    if (body.categoriaId) store.categoriaId = body.categoriaId;
    if (Array.isArray(body.categoriasIds)) {
      store.categoriasIds = Array.from(
        new Set([store.categoriaId, ...body.categoriasIds].filter(Boolean))
      );
    }
    if (body.logoUrl !== undefined) store.logoUrl = sanitizeImageUrl(body.logoUrl, store.logoUrl);
    if (body.bannerUrl !== undefined) store.bannerUrl = sanitizeImageUrl(body.bannerUrl, store.bannerUrl);
    if (body.taxaEntrega !== undefined) {
      store.taxaEntrega = Math.max(0, roundMoney(Number(body.taxaEntrega) || 0));
    }
    if (body.taxasPorBairro !== undefined) {
      store.taxasPorBairro = sanitizeNeighborhoodFees(body.taxasPorBairro);
    }
    if (body.tempoMedio !== undefined) store.tempoMedio = Math.max(5, Number(body.tempoMedio) || 30);
    if (Array.isArray(body.pagamentosAceitos) && body.pagamentosAceitos.length > 0) {
      store.pagamentosAceitos = body.pagamentosAceitos;
    }
    if (body.horarioJson) store.horarioJson = body.horarioJson;
    if (body.status && ['aberta', 'fechada', 'pausada'].includes(body.status)) {
      store.status = body.status;
      store.aberto = body.status === 'aberta';
    }
    if (req.authUser!.role === 'admin' && body.ownerId !== undefined) {
      store.ownerId = body.ownerId || null;
    }

    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'store_updated', storeId: store.id });
    res.json({ store });
  });

  app.delete('/api/merchant/stores/:id', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const idx = db.stores.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    const store = db.stores[idx];
    if (!canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Acesso negado para remover esta loja.' });
      return;
    }

    db.stores.splice(idx, 1);
    db.storeCategories = db.storeCategories.filter((sc) => sc.storeId !== store.id);
    db.products = db.products.filter((p) => p.storeId !== store.id);
    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'store_deleted', storeId: store.id });
    res.json({ ok: true });
  });

  app.post('/api/merchant/categories', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const { storeId, nome } = req.body as { storeId?: string; nome?: string };
    const store = db.stores.find((s) => s.id === storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Loja não encontrada ou sem permissão.' });
      return;
    }
    if (!nome?.trim()) {
      res.status(400).json({ error: 'Nome da categoria é obrigatório.' });
      return;
    }

    const existing = db.storeCategories.filter((c) => c.storeId === store.id);
    const category = {
      id: `sc-${crypto.randomUUID().slice(0, 8)}`,
      storeId: store.id,
      nome: nome.trim(),
      ordem: existing.length + 1,
      ativo: true,
    };
    db.storeCategories.push(category);
    saveDb(db);
    res.status(201).json({ category });
  });

  app.put('/api/merchant/categories/:id', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const category = db.storeCategories.find((c) => c.id === req.params.id);
    if (!category) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    const store = db.stores.find((s) => s.id === category.storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }

    const { nome, ordem, ativo } = req.body as { nome?: string; ordem?: number; ativo?: boolean };
    if (nome?.trim()) category.nome = nome.trim();
    if (typeof ordem === 'number') category.ordem = ordem;
    if (typeof ativo === 'boolean') category.ativo = ativo;

    saveDb(db);
    res.json({ category });
  });

  app.delete('/api/merchant/categories/:id', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const idx = db.storeCategories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    const category = db.storeCategories[idx];
    const store = db.stores.find((s) => s.id === category.storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }

    db.storeCategories.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/merchant/products', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const body = req.body as Partial<Product>;
    const store = db.stores.find((s) => s.id === body.storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Loja inválida ou sem permissão.' });
      return;
    }
    if (!body.nome?.trim() || typeof body.preco !== 'number' || body.preco < 0) {
      res.status(400).json({ error: 'Nome e preço válido são obrigatórios.' });
      return;
    }

    const storeCats = db.storeCategories.filter((c) => c.storeId === store.id);
    const categoryId = body.categoryId || storeCats[0]?.id || '';
    const existingProducts = db.products.filter((p) => p.storeId === store.id);

    const product: Product = {
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      storeId: store.id,
      categoryId,
      nome: body.nome.trim(),
      descricao: body.descricao?.trim() || '',
      fotoUrl: sanitizeImageUrl(body.fotoUrl, '/src/assets/images/burger_classic_smash_1795729144792.jpg'),
      preco: roundMoney(body.preco),
      precoPromo:
        typeof body.precoPromo === 'number' && body.precoPromo > 0 && body.precoPromo < body.preco
          ? roundMoney(body.precoPromo)
          : null,
      disponivel: body.disponivel !== false,
      tempoPreparo: Math.max(1, Number(body.tempoPreparo) || 20),
      tags: Array.isArray(body.tags) ? (body.tags as ProductTag[]) : [],
      optionGroups: Array.isArray(body.optionGroups)
        ? (body.optionGroups as ProductOptionGroup[]).map((g) => ({
            id: g.id || `og-${crypto.randomUUID().slice(0, 6)}`,
            nome: g.nome.trim() || 'Opções',
            obrigatorio: Boolean(g.obrigatorio),
            maxEscolhas: Math.max(1, Number(g.maxEscolhas) || 1),
            itens: Array.isArray(g.itens)
              ? g.itens.map((it) => ({
                  id: it.id || `opt-${crypto.randomUUID().slice(0, 6)}`,
                  nome: it.nome.trim() || 'Item',
                  preco: Math.max(0, roundMoney(Number(it.preco) || 0)),
                }))
              : [],
          }))
        : [],
      ordem: existingProducts.length + 1,
    };

    db.products.push(product);
    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'product_created', storeId: store.id });
    res.status(201).json({ product });
  });

  app.put('/api/merchant/products/bulk', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const { storeId, productIds, disponivel } = req.body as {
      storeId?: string;
      productIds?: string[];
      disponivel?: boolean;
    };

    const store = db.stores.find((s) => s.id === storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão para atualizar itens desta loja.' });
      return;
    }

    const idSet = new Set(Array.isArray(productIds) ? productIds : []);
    let updatedCount = 0;
    db.products.forEach((p) => {
      if (p.storeId === store.id && idSet.has(p.id) && typeof disponivel === 'boolean') {
        p.disponivel = disponivel;
        updatedCount += 1;
      }
    });

    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'products_bulk', storeId: store.id });
    res.json({ updatedCount });
  });

  app.put('/api/merchant/products/reorder', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const { storeId, orderedIds } = req.body as { storeId?: string; orderedIds?: string[] };
    const store = db.stores.find((s) => s.id === storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }

    if (Array.isArray(orderedIds)) {
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
      db.products.forEach((p) => {
        if (p.storeId === store.id && orderMap.has(p.id)) {
          p.ordem = orderMap.get(p.id)!;
        }
      });
      saveDb(db);
    }

    res.json({ ok: true });
  });

  app.put('/api/merchant/products/:id', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const store = db.stores.find((s) => s.id === product.storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }

    const body = req.body as Partial<Product>;
    if (body.nome?.trim()) product.nome = body.nome.trim();
    if (typeof body.descricao === 'string') product.descricao = body.descricao.trim();
    if (body.categoryId !== undefined) product.categoryId = body.categoryId;
    if (body.fotoUrl !== undefined) product.fotoUrl = sanitizeImageUrl(body.fotoUrl, product.fotoUrl);
    if (typeof body.preco === 'number' && body.preco >= 0) product.preco = roundMoney(body.preco);
    if (body.precoPromo !== undefined) {
      product.precoPromo =
        typeof body.precoPromo === 'number' && body.precoPromo > 0 && body.precoPromo < product.preco
          ? roundMoney(body.precoPromo)
          : null;
    }
    if (typeof body.disponivel === 'boolean') product.disponivel = body.disponivel;
    if (typeof body.tempoPreparo === 'number') product.tempoPreparo = Math.max(1, body.tempoPreparo);
    if (Array.isArray(body.tags)) product.tags = body.tags;
    if (Array.isArray(body.optionGroups)) {
      product.optionGroups = body.optionGroups.map((g) => ({
        id: g.id || `og-${crypto.randomUUID().slice(0, 6)}`,
        nome: g.nome.trim() || 'Opções',
        obrigatorio: Boolean(g.obrigatorio),
        maxEscolhas: Math.max(1, Number(g.maxEscolhas) || 1),
        itens: Array.isArray(g.itens)
          ? g.itens.map((it) => ({
              id: it.id || `opt-${crypto.randomUUID().slice(0, 6)}`,
              nome: it.nome.trim() || 'Item',
              preco: Math.max(0, roundMoney(Number(it.preco) || 0)),
            }))
          : [],
      }));
    }

    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'product_updated', storeId: store.id });
    res.json({ product });
  });

  app.post('/api/merchant/products/:id/duplicate', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const original = db.products.find((p) => p.id === req.params.id);
    if (!original) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const store = db.stores.find((s) => s.id === original.storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }

    const storeProducts = db.products.filter((p) => p.storeId === store.id);
    const cloned: Product = {
      ...JSON.parse(JSON.stringify(original)),
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      nome: `${original.nome} (Cópia)`,
      ordem: storeProducts.length + 1,
    };

    db.products.push(cloned);
    saveDb(db);
    res.status(201).json({ product: cloned });
  });

  app.delete('/api/merchant/products/:id', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const product = db.products[idx];
    const store = db.stores.find((s) => s.id === product.storeId);
    if (!store || !canAccessStore(req.authUser!, store)) {
      res.status(403).json({ error: 'Sem permissão.' });
      return;
    }

    db.products.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN ONLY ROUTES (CATEGORIES, STORES, USERS, SETTINGS, ANALYTICS)
  // =========================================================================

  app.get('/api/admin/overview', requireRole('admin', 'lojista'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = req.authUser!;

    const scopedStores =
      user.role === 'admin' ? db.stores : db.stores.filter((s) => s.ownerId === user.id);
    const storeIds = new Set(scopedStores.map((s) => s.id));
    const scopedOrders = db.orders.filter((o) => storeIds.has(o.storeId) && o.status !== 'cancelado');

    const todayStr = new Date().toISOString().slice(0, 10);
    const ordersToday = scopedOrders.filter((o) => o.createdAt.slice(0, 10) === todayStr);
    const faturamentoTotal = roundMoney(scopedOrders.reduce((acc, o) => acc + o.total, 0));
    const faturamentoHoje = roundMoney(ordersToday.reduce((acc, o) => acc + o.total, 0));
    const ticketMedio = scopedOrders.length > 0 ? roundMoney(faturamentoTotal / scopedOrders.length) : 0;
    const novosClientes =
      user.role === 'admin'
        ? db.users.filter((u) => u.role === 'cliente').length
        : new Set(scopedOrders.map((o) => o.clienteTelefone)).size;

    // 7-day sales trend
    const salesByDay: Array<{ dia: string; faturamento: number; pedidos: number }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const isoPrefix = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const dayOrders = scopedOrders.filter((o) => o.createdAt.slice(0, 10) === isoPrefix);
      salesByDay.push({
        dia: label,
        faturamento: roundMoney(dayOrders.reduce((acc, o) => acc + o.total, 0)),
        pedidos: dayOrders.length,
      });
    }

    // Top products
    const productStats = new Map<string, { nome: string; quantidade: number; receita: number }>();
    for (const order of scopedOrders) {
      for (const item of order.itens) {
        const cur = productStats.get(item.nomeSnapshot) || {
          nome: item.nomeSnapshot,
          quantidade: 0,
          receita: 0,
        };
        cur.quantidade += item.quantidade;
        cur.receita = roundMoney(cur.receita + item.precoUnitario * item.quantidade);
        productStats.set(item.nomeSnapshot, cur);
      }
    }
    const topProducts = [...productStats.values()]
      .sort((a, b) => b.quantidade - a.quantidade)
      .slice(0, 6);

    // Sales by category
    const catStats = new Map<string, { categoria: string; receita: number }>();
    for (const order of scopedOrders) {
      const store = db.stores.find((s) => s.id === order.storeId);
      const cat = db.categories.find((c) => c.id === store?.categoriaId);
      const catName = cat?.nome.split('/')[0].trim() || 'Outros';
      const cur = catStats.get(catName) || { categoria: catName, receita: 0 };
      cur.receita = roundMoney(cur.receita + order.total);
      catStats.set(catName, cur);
    }
    const salesByCategory = [...catStats.values()];

    res.json({
      kpis: {
        pedidosHoje: ordersToday.length,
        totalPedidos: scopedOrders.length,
        faturamentoTotal,
        faturamentoHoje,
        ticketMedio,
        novosClientes,
      },
      salesByDay,
      topProducts,
      salesByCategory,
    });
  });

  app.get('/api/admin/categories', requireRole('admin'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ categories: [...db.categories].sort((a, b) => a.ordem - b.ordem) });
  });

  app.post('/api/admin/categories', requireRole('admin'), (req: Request, res: Response) => {
    const db = loadDb();
    const { nome, icone, ordem, ativo, imagemUrl } = req.body as {
      nome?: string;
      icone?: string;
      ordem?: number;
      ativo?: boolean;
      imagemUrl?: string;
    };
    if (!nome?.trim()) {
      res.status(400).json({ error: 'Nome da categoria é obrigatório.' });
      return;
    }

    const baseSlug = slugifyText(nome);
    const slug = db.categories.some((c) => c.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-3)}`
      : baseSlug;

    const category = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      nome: nome.trim(),
      slug,
      icone: icone?.trim() || 'utensils',
      imagemUrl: sanitizeImageUrl(imagemUrl, ''),
      ordem: typeof ordem === 'number' ? ordem : db.categories.length + 1,
      ativo: ativo !== false,
    };

    db.categories.push(category);
    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'category_created', categoryId: category.id });
    res.status(201).json({ category });
  });

  app.put('/api/admin/categories/:id', requireRole('admin'), (req: Request, res: Response) => {
    const db = loadDb();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    const { nome, icone, ordem, ativo, imagemUrl } = req.body as {
      nome?: string;
      icone?: string;
      ordem?: number;
      ativo?: boolean;
      imagemUrl?: string;
    };
    if (nome?.trim()) cat.nome = nome.trim();
    if (icone?.trim()) cat.icone = icone.trim();
    if (typeof ordem === 'number') cat.ordem = ordem;
    if (typeof ativo === 'boolean') cat.ativo = ativo;
    if (imagemUrl !== undefined) cat.imagemUrl = sanitizeImageUrl(imagemUrl, cat.imagemUrl || '');

    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'category_updated', categoryId: cat.id });
    res.json({ category: cat });
  });

  app.delete('/api/admin/categories/:id', requireRole('admin'), (req: Request, res: Response) => {
    const db = loadDb();
    const idx = db.categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    const [removed] = db.categories.splice(idx, 1);
    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'category_deleted', categoryId: removed.id });
    res.json({ ok: true });
  });

  app.get('/api/admin/users', requireRole('admin'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ users: db.users.map(sanitizeUser) });
  });

  app.patch('/api/admin/users/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const { role, bloqueado } = req.body as { role?: UserRole; bloqueado?: boolean };
    if (user.id === req.authUser!.id && bloqueado === true) {
      res.status(400).json({ error: 'Você não pode bloquear sua própria conta.' });
      return;
    }
    if (role && ['admin', 'lojista', 'cliente'].includes(role)) user.role = role;
    if (typeof bloqueado === 'boolean') user.bloqueado = bloqueado;
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/admin/settings', requireRole('admin'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ settings: db.settings });
  });

  app.put('/api/admin/settings', requireRole('admin'), (req: Request, res: Response) => {
    const db = loadDb();
    const body = req.body as Partial<typeof db.settings>;
    if (typeof body.platformFeeRate === 'number') {
      db.settings.platformFeeRate = Math.max(0, roundMoney(body.platformFeeRate));
    }
    if (typeof body.commissionRate === 'number') {
      db.settings.commissionRate = Math.max(0, Math.min(100, roundMoney(body.commissionRate)));
    }
    if (typeof body.minOrderValue === 'number') {
      db.settings.minOrderValue = Math.max(0, roundMoney(body.minOrderValue));
    }
    if (typeof body.supportPhone === 'string') {
      db.settings.supportPhone = body.supportPhone.trim();
    }
    if (Array.isArray(body.banners)) {
      db.settings.banners = body.banners.map((b, index) => ({
        id: b.id || `ban-${crypto.randomUUID().slice(0, 6)}`,
        titulo: b.titulo?.trim() || 'Promoção',
        subtitulo: b.subtitulo?.trim() || '',
        badge: b.badge?.trim() || 'Destaque',
        ctaTexto: b.ctaTexto?.trim() || 'Ver Loja',
        ctaLink: b.ctaLink?.trim() || '/',
        imagemUrl: sanitizeImageUrl(b.imagemUrl, '/src/assets/images/hero_smash_burger_1795729144202.jpg'),
        corFundo: b.corFundo || '#18181B',
        ativo: b.ativo !== false,
        ordem: typeof b.ordem === 'number' ? b.ordem : index + 1,
      }));
    }
    saveDb(db);
    broadcastEvent('catalog_updated', { type: 'settings_updated' });
    res.json({ settings: db.settings });
  });

  // Serve src/assets in production if needed
  app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src', 'assets')));

  // Vite dev middleware or production static bundle
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    loadDb();
    console.log(`RotaFood server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
