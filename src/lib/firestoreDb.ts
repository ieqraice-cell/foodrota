import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { resolveStoreDeliveryFee } from '@/src/lib/deliveryFee';
import type {
  Address,
  Category,
  NeighborhoodDeliveryFee,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PlatformSettings,
  Product,
  ProductOptionGroup,
  ProductTag,
  PromoBanner,
  Review,
  SelectedOrderOption,
  Store,
  StoreCategory,
  User,
  UserRole,
} from '@/src/types/domain';

export const ADMIN_EMAIL = 'rotafood32@gmail.com';

export const DEFAULT_GLOBAL_CATEGORIES: Category[] = [
  { id: 'cat-lanches', nome: 'Lanches / Fast Food', slug: 'lanches', icone: 'beef', ordem: 1, ativo: true },
  { id: 'cat-pizzas', nome: 'Pizzas', slug: 'pizzas', icone: 'pizza', ordem: 2, ativo: true },
  { id: 'cat-japonesa', nome: 'Japonesa / Sushi', slug: 'japonesa', icone: 'fish', ordem: 3, ativo: true },
  { id: 'cat-brasileira', nome: 'Brasileira / Comida Caseira', slug: 'brasileira', icone: 'utensils', ordem: 4, ativo: true },
  { id: 'cat-acai', nome: 'Açaí / Sorvetes', slug: 'acai-sorvetes', icone: 'ice-cream-cone', ordem: 5, ativo: true },
  { id: 'cat-bebidas', nome: 'Bebidas', slug: 'bebidas', icone: 'cup-soda', ordem: 6, ativo: true },
  { id: 'cat-doces', nome: 'Doces / Sobremesas', slug: 'doces', icone: 'cake-slice', ordem: 7, ativo: true },
  { id: 'cat-saudavel', nome: 'Saudável / Fitness', slug: 'saudavel', icone: 'salad', ordem: 8, ativo: true },
  { id: 'cat-mercado', nome: 'Mercado / Conveniência', slug: 'mercado', icone: 'shopping-basket', ordem: 9, ativo: true },
  { id: 'cat-farmacia', nome: 'Farmácia', slug: 'farmacia', icone: 'pill', ordem: 10, ativo: true },
  { id: 'cat-pet', nome: 'Pet Shop', slug: 'pet-shop', icone: 'paw-print', ordem: 11, ativo: true },
  { id: 'cat-padaria', nome: 'Padaria', slug: 'padaria', icone: 'croissant', ordem: 12, ativo: true },
  { id: 'cat-churrasco', nome: 'Churrasco', slug: 'churrasco', icone: 'flame', ordem: 13, ativo: true },
  { id: 'cat-vegetariano', nome: 'Vegetariano / Vegano', slug: 'vegetariano', icone: 'leaf', ordem: 14, ativo: true },
];

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  platformFeeRate: 0,
  commissionRate: 0,
  supportPhone: '',
  minOrderValue: 0,
  banners: [],
};

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function makeId(prefix: string): string {
  const raw = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/[^a-zA-Z0-9-]/g, '').slice(0, 12)
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${raw}`;
}

export function slugifyText(input: string): string {
  const s = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 100);
  return s || `item-${Date.now()}`;
}

function clampStr(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, max);
}

function sanitizeImageUrl(url: unknown, fallback = ''): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim().slice(0, 500);
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
  } catch {
    return fallback;
  }
  return fallback;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function sanitizeNeighborhoodFees(input: unknown): NeighborhoodDeliveryFee[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((it): it is { bairro: string; taxa?: number } => Boolean(it && typeof it === 'object' && typeof (it as { bairro?: unknown }).bairro === 'string' && (it as { bairro: string }).bairro.trim()))
    .slice(0, 50)
    .map((it) => ({
      bairro: clampStr(it.bairro, 100),
      taxa: Number.isFinite(Number(it.taxa)) && Number(it.taxa) >= 0 ? roundMoney(Number(it.taxa)) : 0,
    }));
}

function mapUserDoc(data: Record<string, unknown>, id: string): User {
  return {
    id,
    nome: clampStr(data.nome, 120, 'Usuário'),
    email: clampStr(data.email, 160),
    role: (data.role as UserRole) || 'cliente',
    telefone: clampStr(data.telefone, 32),
    avatar: typeof data.avatar === 'string' ? data.avatar : undefined,
    bloqueado: Boolean(data.bloqueado),
    createdAt: tsToIso(data.createdAt),
  };
}

function mapStoreDoc(data: Record<string, unknown>, id: string): Store {
  const horario = (data.horarioJson as { abertura?: string; fechamento?: string }) || {};
  return {
    id,
    ownerId: typeof data.ownerId === 'string' && data.ownerId ? data.ownerId : null,
    nome: clampStr(data.nome, 120),
    slug: clampStr(data.slug, 120),
    logoUrl: clampStr(data.logoUrl, 500),
    bannerUrl: clampStr(data.bannerUrl, 500),
    descricao: clampStr(data.descricao, 500),
    endereco: clampStr(data.endereco, 240),
    whatsapp: clampStr(data.whatsapp, 32),
    categoriaId: clampStr(data.categoriaId, 128),
    categoriasIds: Array.isArray(data.categoriasIds) ? (data.categoriasIds as string[]) : [],
    taxaEntrega: Number(data.taxaEntrega) || 0,
    taxasPorBairro: Array.isArray(data.taxasPorBairro) ? (data.taxasPorBairro as NeighborhoodDeliveryFee[]) : [],
    tempoMedio: Number(data.tempoMedio) || 35,
    avaliacao: Number(data.avaliacao) || 5.0,
    totalAvaliacoes: Number(data.totalAvaliacoes) || 0,
    aberto: Boolean(data.aberto),
    status: (data.status as Store['status']) || 'aberta',
    pagamentosAceitos: Array.isArray(data.pagamentosAceitos)
      ? (data.pagamentosAceitos as PaymentMethod[])
      : ['pix', 'cartao', 'dinheiro'],
    horarioJson: {
      abertura: clampStr(horario.abertura, 10, '10:00'),
      fechamento: clampStr(horario.fechamento, 10, '23:00'),
    },
  };
}

function mapProductDoc(data: Record<string, unknown>, id: string): Product {
  return {
    id,
    storeId: clampStr(data.storeId, 128),
    categoryId: clampStr(data.categoryId, 128),
    nome: clampStr(data.nome, 120),
    descricao: clampStr(data.descricao, 600),
    fotoUrl: clampStr(data.fotoUrl, 500),
    preco: Number(data.preco) || 0,
    precoPromo: typeof data.precoPromo === 'number' ? data.precoPromo : null,
    disponivel: data.disponivel !== false,
    tempoPreparo: Number(data.tempoPreparo) || 20,
    tags: Array.isArray(data.tags) ? (data.tags as ProductTag[]) : [],
    optionGroups: Array.isArray(data.optionGroups) ? (data.optionGroups as ProductOptionGroup[]) : [],
    ordem: Number(data.ordem) || 0,
  };
}

function mapOrderDoc(data: Record<string, unknown>, id: string): Order {
  const addr = (data.enderecoJson as Order['enderecoJson']) || {
    rua: '',
    numero: '',
    bairro: '',
    cidade: '',
    uf: 'SP',
    cep: '',
    complemento: '',
  };
  return {
    id,
    codigo: clampStr(data.codigo, 24),
    userId: typeof data.userId === 'string' ? data.userId : null,
    storeId: clampStr(data.storeId, 128),
    storeName: clampStr(data.storeName, 120),
    clienteNome: clampStr(data.clienteNome, 120),
    clienteTelefone: clampStr(data.clienteTelefone, 32),
    enderecoJson: addr,
    status: (data.status as OrderStatus) || 'recebido',
    subtotal: Number(data.subtotal) || 0,
    taxaEntrega: Number(data.taxaEntrega) || 0,
    total: Number(data.total) || 0,
    formaPagamento: (data.formaPagamento as PaymentMethod) || 'pix',
    troco: typeof data.troco === 'number' ? data.troco : null,
    observacoes: typeof data.observacoes === 'string' ? data.observacoes : '',
    itens: Array.isArray(data.itens) ? (data.itens as OrderItem[]) : [],
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
    reviewed: Boolean(data.reviewed),
  };
}

function mapReviewDoc(data: Record<string, unknown>, id: string): Review {
  return {
    id,
    orderId: clampStr(data.orderId, 128),
    userId: typeof data.userId === 'string' ? data.userId : null,
    storeId: clampStr(data.storeId, 128),
    clienteNome: clampStr(data.clienteNome, 120),
    nota: Number(data.nota) || 5,
    comentario: clampStr(data.comentario, 500),
    createdAt: tsToIso(data.createdAt),
  };
}

// ============================================================================
// AUTH PROFILE & INITIAL ADMIN BOOTSTRAP
// ============================================================================

const bootstrapInFlight = new Map<string, Promise<{ user: User; addresses: Address[] }>>();

export function ensureUserProfileAndBootstrap(fbUser: FirebaseUser): Promise<{
  user: User;
  addresses: Address[];
}> {
  const key = `${fbUser.uid}:${fbUser.emailVerified ? '1' : '0'}`;
  const existing = bootstrapInFlight.get(key);
  if (existing) return existing;

  const promise = runUserProfileAndBootstrap(fbUser).finally(() => {
    bootstrapInFlight.delete(key);
  });
  bootstrapInFlight.set(key, promise);
  return promise;
}

async function runUserProfileAndBootstrap(fbUser: FirebaseUser): Promise<{
  user: User;
  addresses: Address[];
}> {
  const uid = fbUser.uid;
  const email = (fbUser.email || '').trim().toLowerCase();
  const isBootstrappedAdmin = email === ADMIN_EMAIL && fbUser.emailVerified;

  if (!fbUser.emailVerified) {
    return {
      user: {
        id: uid,
        nome: clampStr(fbUser.displayName || email.split('@')[0], 120, 'Usuário'),
        email: clampStr(email, 160, `${uid}@user.local`),
        role: 'cliente',
        telefone: clampStr(fbUser.phoneNumber || '', 32),
        avatar: sanitizeImageUrl(fbUser.photoURL, '') || undefined,
        bloqueado: false,
        createdAt: new Date().toISOString(),
      },
      addresses: [],
    };
  }

  const userRef = doc(db, 'users', uid);

  let profile: User;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const role: UserRole = isBootstrappedAdmin ? 'admin' : 'cliente';
      const nome = clampStr(fbUser.displayName || email.split('@')[0], 120, 'Usuário');
      const avatar = sanitizeImageUrl(fbUser.photoURL, '');
      const payload: Record<string, unknown> = {
        id: uid,
        nome,
        email: clampStr(email, 160, `${uid}@user.local`),
        role,
        telefone: clampStr(fbUser.phoneNumber || '', 32),
        bloqueado: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (avatar) payload.avatar = avatar;
      try {
        await setDoc(userRef, payload);
        profile = {
          id: uid,
          nome,
          email: payload.email as string,
          role,
          telefone: payload.telefone as string,
          avatar: avatar || undefined,
          bloqueado: false,
          createdAt: new Date().toISOString(),
        };
      } catch (createErr) {
        const retrySnap = await getDoc(userRef);
        if (!retrySnap.exists()) throw createErr;
        profile = mapUserDoc(retrySnap.data(), retrySnap.id);
        if (isBootstrappedAdmin && profile.role !== 'admin') {
          await updateDoc(userRef, {
            role: 'admin',
            updatedAt: serverTimestamp(),
          });
          profile = { ...profile, role: 'admin' };
        }
      }
    } else {
      profile = mapUserDoc(snap.data(), snap.id);
      if (isBootstrappedAdmin && profile.role !== 'admin') {
        await updateDoc(userRef, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        profile = { ...profile, role: 'admin' };
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  // If admin, ensure admins/{uid}, default global categories, and default settings exist
  if (profile.role === 'admin') {
    await ensureAdminDefaults(uid, profile.email);
  }

  // Load user addresses
  const addresses = await fetchUserAddresses(uid);
  return { user: profile, addresses };
}

async function ensureAdminDefaults(uid: string, email: string): Promise<void> {
  try {
    const adminRef = doc(db, 'admins', uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      try {
        await setDoc(adminRef, {
          uid,
          email: clampStr(email, 160),
          createdAt: serverTimestamp(),
        });
      } catch (adminCreateErr) {
        const retryAdmin = await getDoc(adminRef);
        if (!retryAdmin.exists()) throw adminCreateErr;
      }
    }

    try {
      const catsSnap = await getDocs(query(collection(db, 'categories'), limit(5)));
      if (catsSnap.empty) {
        const batch = writeBatch(db);
        for (const cat of DEFAULT_GLOBAL_CATEGORIES) {
          batch.set(doc(db, 'categories', cat.id), {
            id: cat.id,
            nome: cat.nome,
            slug: cat.slug,
            icone: cat.icone,
            ordem: cat.ordem,
            ativo: cat.ativo,
          });
        }
        await batch.commit();
      }
    } catch (seedErr) {
      console.warn('Seed inicial de categorias ignorado:', seedErr);
    }

    try {
      const settingsRef = doc(db, 'settings', 'platform');
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        await setDoc(settingsRef, {
          platformFeeRate: 0,
          commissionRate: 0,
          supportPhone: '',
          minOrderValue: 0,
          banners: [],
          updatedAt: serverTimestamp(),
        });
      }
    } catch (seedErr) {
      console.warn('Seed inicial de configurações ignorado:', seedErr);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'admins');
  }
}

export async function updateOwnProfile(
  uid: string,
  patch: { nome?: string; telefone?: string; avatar?: string }
): Promise<User> {
  const path = `users/${uid}`;
  try {
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.nome?.trim()) updates.nome = clampStr(patch.nome, 120);
    if (typeof patch.telefone === 'string') updates.telefone = clampStr(patch.telefone, 32);
    if (typeof patch.avatar === 'string' && patch.avatar.trim()) {
      updates.avatar = sanitizeImageUrl(patch.avatar);
    }
    await updateDoc(doc(db, 'users', uid), updates);
    const snap = await getDoc(doc(db, 'users', uid));
    return mapUserDoc(snap.data() || {}, uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserAddresses(uid: string): Promise<Address[]> {
  const path = `users/${uid}/addresses`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'addresses'), limit(50)));
    return snap.docs.map((d) => d.data() as Address);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addUserAddress(
  uid: string,
  input: Omit<Address, 'id' | 'userId'>
): Promise<Address> {
  const id = makeId('addr');
  const path = `users/${uid}/addresses/${id}`;
  try {
    const address: Address = {
      id,
      userId: uid,
      apelido: clampStr(input.apelido, 60, 'Casa'),
      rua: clampStr(input.rua, 160),
      numero: clampStr(input.numero, 24),
      bairro: clampStr(input.bairro, 100),
      cidade: clampStr(input.cidade, 100),
      uf: clampStr(input.uf || 'SP', 2, 'SP').toUpperCase().padEnd(2, 'P'),
      cep: clampStr(input.cep, 16),
      complemento: clampStr(input.complemento || '', 160),
      padrao: Boolean(input.padrao),
    };
    await setDoc(doc(db, 'users', uid, 'addresses', id), address);
    return address;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeUserAddress(uid: string, addressId: string): Promise<void> {
  const path = `users/${uid}/addresses/${addressId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================================
// PUBLIC CATALOG & STORE DETAIL
// ============================================================================

export interface CatalogSnapshotData {
  categories: Category[];
  stores: Store[];
  banners: PromoBanner[];
  minOrderValue: number;
}

export async function fetchPublicCatalog(): Promise<CatalogSnapshotData> {
  try {
    const [catsSnap, storesSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'categories'), orderBy('ordem', 'asc'), limit(50))),
      getDocs(query(collection(db, 'stores'), limit(50))),
      getDoc(doc(db, 'settings', 'platform')),
    ]);

    const rawCats = catsSnap.docs.map((d) => d.data() as Category);
    const categories = (rawCats.length > 0 ? rawCats : DEFAULT_GLOBAL_CATEGORIES)
      .filter((c) => c.ativo)
      .sort((a, b) => a.ordem - b.ordem);

    const stores = storesSnap.docs.map((d) => mapStoreDoc(d.data(), d.id));
    const settingsData = settingsSnap.exists()
      ? (settingsSnap.data() as PlatformSettings)
      : DEFAULT_PLATFORM_SETTINGS;
    const banners = (settingsData.banners || [])
      .filter((b) => b.ativo)
      .sort((a, b) => a.ordem - b.ordem);

    return {
      categories,
      stores,
      banners,
      minOrderValue: Number(settingsData.minOrderValue) || 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'stores');
  }
}

export function subscribePublicCatalog(
  onData: (data: CatalogSnapshotData) => void
): Unsubscribe {
  let latestCats: Category[] = DEFAULT_GLOBAL_CATEGORIES;
  let latestStores: Store[] = [];
  let latestSettings: PlatformSettings = DEFAULT_PLATFORM_SETTINGS;

  const emit = () => {
    onData({
      categories: latestCats.filter((c) => c.ativo).sort((a, b) => a.ordem - b.ordem),
      stores: latestStores,
      banners: (latestSettings.banners || []).filter((b) => b.ativo).sort((a, b) => a.ordem - b.ordem),
      minOrderValue: Number(latestSettings.minOrderValue) || 0,
    });
  };

  const unsubCats = onSnapshot(
    query(collection(db, 'categories'), orderBy('ordem', 'asc'), limit(50)),
    (snap) => {
      const docs = snap.docs.map((d) => d.data() as Category);
      latestCats = docs.length > 0 ? docs : DEFAULT_GLOBAL_CATEGORIES;
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
  );

  const unsubStores = onSnapshot(
    query(collection(db, 'stores'), limit(50)),
    (snap) => {
      latestStores = snap.docs.map((d) => mapStoreDoc(d.data(), d.id));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'stores')
  );

  const unsubSettings = onSnapshot(
    doc(db, 'settings', 'platform'),
    (snap) => {
      latestSettings = snap.exists()
        ? (snap.data() as PlatformSettings)
        : DEFAULT_PLATFORM_SETTINGS;
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'settings/platform')
  );

  return () => {
    unsubCats();
    unsubStores();
    unsubSettings();
  };
}

export interface StoreDetailData {
  store: Store;
  category: Category | null;
  storeCategories: StoreCategory[];
  products: Product[];
  reviews: Review[];
}

export async function fetchStoreBySlugOrId(slugOrId: string): Promise<StoreDetailData | null> {
  try {
    let store: Store | null = null;
    const bySlugSnap = await getDocs(
      query(collection(db, 'stores'), where('slug', '==', slugOrId), limit(1))
    );
    if (!bySlugSnap.empty) {
      const d = bySlugSnap.docs[0];
      store = mapStoreDoc(d.data(), d.id);
    } else {
      const byIdSnap = await getDoc(doc(db, 'stores', slugOrId));
      if (byIdSnap.exists()) {
        store = mapStoreDoc(byIdSnap.data(), byIdSnap.id);
      }
    }

    if (!store) return null;

    const [scSnap, prodSnap, revSnap, catSnap] = await Promise.all([
      getDocs(query(collection(db, 'stores', store.id, 'categories'), orderBy('ordem', 'asc'), limit(100))),
      getDocs(query(collection(db, 'stores', store.id, 'products'), orderBy('ordem', 'asc'), limit(250))),
      getDocs(query(collection(db, 'reviews'), where('storeId', '==', store.id), limit(50))),
      store.categoriaId ? getDoc(doc(db, 'categories', store.categoriaId)) : Promise.resolve(null),
    ]);

    const allStoreCategories = scSnap.docs
      .map((d) => d.data() as StoreCategory)
      .sort((a, b) => a.ordem - b.ordem);
    const pausedCategoryIds = new Set(
      allStoreCategories.filter((c) => !c.ativo).map((c) => c.id)
    );
    const storeCategories = allStoreCategories.filter((c) => c.ativo);
    const products = prodSnap.docs
      .map((d) => mapProductDoc(d.data(), d.id))
      .filter((p) => !p.categoryId || !pausedCategoryIds.has(p.categoryId))
      .sort((a, b) => a.ordem - b.ordem);
    const reviews = revSnap.docs
      .map((d) => mapReviewDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (reviews.length > 0) {
      const avg = reviews.reduce((acc, r) => acc + r.nota, 0) / reviews.length;
      store.avaliacao = Math.round(avg * 10) / 10;
      store.totalAvaliacoes = reviews.length;
    }

    const fallbackCat = DEFAULT_GLOBAL_CATEGORIES.find((c) => c.id === store!.categoriaId) || null;
    const category = catSnap && catSnap.exists() ? (catSnap.data() as Category) : fallbackCat;

    return { store, category, storeCategories, products, reviews };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `stores/${slugOrId}`);
  }
}

export function subscribeStoreById(
  storeId: string,
  onChange: () => void
): Unsubscribe {
  const unsubStore = onSnapshot(
    doc(db, 'stores', storeId),
    () => onChange(),
    (err) => handleFirestoreError(err, OperationType.GET, `stores/${storeId}`)
  );
  const unsubCats = onSnapshot(
    query(collection(db, 'stores', storeId, 'categories'), limit(100)),
    () => onChange(),
    (err) => handleFirestoreError(err, OperationType.LIST, `stores/${storeId}/categories`)
  );
  const unsubProds = onSnapshot(
    query(collection(db, 'stores', storeId, 'products'), limit(250)),
    () => onChange(),
    (err) => handleFirestoreError(err, OperationType.LIST, `stores/${storeId}/products`)
  );

  return () => {
    unsubStore();
    unsubCats();
    unsubProds();
  };
}

// ============================================================================
// MERCHANT & ADMIN STORE + MENU BUILDER
// ============================================================================

export async function fetchMerchantData(user: User): Promise<{
  stores: Store[];
  storeCategories: StoreCategory[];
  products: Product[];
}> {
  try {
    const storesQuery =
      user.role === 'admin'
        ? query(collection(db, 'stores'), limit(50))
        : query(collection(db, 'stores'), where('ownerId', '==', user.id), limit(20));

    const storesSnap = await getDocs(storesQuery);
    const stores = storesSnap.docs.map((d) => mapStoreDoc(d.data(), d.id));

    const catSnaps = await Promise.all(
      stores.map((s) =>
        getDocs(query(collection(db, 'stores', s.id, 'categories'), orderBy('ordem', 'asc'), limit(100)))
      )
    );
    const prodSnaps = await Promise.all(
      stores.map((s) =>
        getDocs(query(collection(db, 'stores', s.id, 'products'), orderBy('ordem', 'asc'), limit(250)))
      )
    );

    const storeCategories = catSnaps.flatMap((s) => s.docs.map((d) => d.data() as StoreCategory));
    const products = prodSnaps.flatMap((s) => s.docs.map((d) => mapProductDoc(d.data(), d.id)));

    return { stores, storeCategories, products };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'stores');
  }
}

export async function createStoreInDb(
  currentUser: User,
  body: Partial<Store>
): Promise<Store> {
  const storeId = makeId('store');
  const catId = makeId('sc');
  const nome = clampStr(body.nome, 120, 'Minha Loja');
  const baseSlug = slugifyText(nome);
  const existingSlugSnap = await getDocs(
    query(collection(db, 'stores'), where('slug', '==', baseSlug), limit(1))
  );
  const slug = existingSlugSnap.empty
    ? baseSlug
    : `${baseSlug.slice(0, 90)}-${Date.now().toString().slice(-4)}`;

  const primaryCategoryId = clampStr(body.categoriaId, 128, 'cat-lanches');
  const mergedCats = Array.from(
    new Set([primaryCategoryId, ...(Array.isArray(body.categoriasIds) ? body.categoriasIds : [])].filter(Boolean))
  ).slice(0, 20);

  const ownerId =
    currentUser.role === 'admin' && body.ownerId !== undefined
      ? clampStr(body.ownerId || '', 128)
      : currentUser.id;

  const status: Store['status'] =
    body.status && ['aberta', 'fechada', 'pausada'].includes(body.status) ? body.status : 'aberta';
  const payments: PaymentMethod[] =
    Array.isArray(body.pagamentosAceitos) && body.pagamentosAceitos.length > 0
      ? body.pagamentosAceitos.filter((m): m is PaymentMethod => ['pix', 'cartao', 'dinheiro'].includes(m)).slice(0, 3)
      : ['pix', 'cartao', 'dinheiro'];

  const storeDocData = {
    id: storeId,
    ownerId,
    nome,
    slug,
    logoUrl: sanitizeImageUrl(body.logoUrl, '/src/assets/images/craft_kitchen_grill_1795729147483.jpg'),
    bannerUrl: sanitizeImageUrl(body.bannerUrl, '/src/assets/images/hero_smash_burger_1795729144202.jpg'),
    descricao: clampStr(body.descricao, 500),
    endereco: clampStr(body.endereco, 240, 'Endereço a configurar'),
    whatsapp: clampStr(body.whatsapp, 32),
    categoriaId: primaryCategoryId,
    categoriasIds: mergedCats,
    taxaEntrega: Math.max(0, Math.min(1000, roundMoney(Number(body.taxaEntrega) || 0))),
    taxasPorBairro: sanitizeNeighborhoodFees(body.taxasPorBairro),
    tempoMedio: Math.max(5, Math.min(300, Math.round(Number(body.tempoMedio) || 35))),
    avaliacao: 5.0,
    totalAvaliacoes: 0,
    aberto: status === 'aberta',
    status,
    pagamentosAceitos: payments,
    horarioJson: {
      abertura: clampStr(body.horarioJson?.abertura, 10, '10:00'),
      fechamento: clampStr(body.horarioJson?.fechamento, 10, '23:00'),
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'stores', storeId), storeDocData);
    batch.set(doc(db, 'stores', storeId, 'categories', catId), {
      id: catId,
      storeId,
      nome: 'Principais',
      ordem: 1,
      ativo: true,
    });
    await batch.commit();

    return mapStoreDoc(storeDocData, storeId);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}`);
  }
}

export async function updateStoreInDb(
  storeId: string,
  currentUser: User,
  body: Partial<Store>
): Promise<Store> {
  const path = `stores/${storeId}`;
  try {
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (body.nome?.trim()) updates.nome = clampStr(body.nome, 120);
    if (typeof body.descricao === 'string') updates.descricao = clampStr(body.descricao, 500);
    if (typeof body.endereco === 'string') updates.endereco = clampStr(body.endereco, 240);
    if (typeof body.whatsapp === 'string') updates.whatsapp = clampStr(body.whatsapp, 32);
    if (body.categoriaId) updates.categoriaId = clampStr(body.categoriaId, 128);
    if (Array.isArray(body.categoriasIds)) {
      const primary = body.categoriaId || body.categoriasIds[0] || 'cat-lanches';
      updates.categoriasIds = Array.from(new Set([primary, ...body.categoriasIds].filter(Boolean))).slice(0, 20);
    }
    if (body.logoUrl !== undefined) updates.logoUrl = sanitizeImageUrl(body.logoUrl);
    if (body.bannerUrl !== undefined) updates.bannerUrl = sanitizeImageUrl(body.bannerUrl);
    if (body.taxaEntrega !== undefined) {
      updates.taxaEntrega = Math.max(0, Math.min(1000, roundMoney(Number(body.taxaEntrega) || 0)));
    }
    if (body.taxasPorBairro !== undefined) {
      updates.taxasPorBairro = sanitizeNeighborhoodFees(body.taxasPorBairro);
    }
    if (body.tempoMedio !== undefined) {
      updates.tempoMedio = Math.max(5, Math.min(300, Math.round(Number(body.tempoMedio) || 30)));
    }
    if (Array.isArray(body.pagamentosAceitos) && body.pagamentosAceitos.length > 0) {
      updates.pagamentosAceitos = body.pagamentosAceitos
        .filter((m): m is PaymentMethod => ['pix', 'cartao', 'dinheiro'].includes(m))
        .slice(0, 3);
    }
    if (body.horarioJson) {
      updates.horarioJson = {
        abertura: clampStr(body.horarioJson.abertura, 10, '10:00'),
        fechamento: clampStr(body.horarioJson.fechamento, 10, '23:00'),
      };
    }
    if (body.status && ['aberta', 'fechada', 'pausada'].includes(body.status)) {
      updates.status = body.status;
      updates.aberto = body.status === 'aberta';
    }
    if (currentUser.role === 'admin' && body.ownerId !== undefined) {
      updates.ownerId = clampStr(body.ownerId || '', 128);
    }

    await updateDoc(doc(db, 'stores', storeId), updates);
    const snap = await getDoc(doc(db, 'stores', storeId));
    return mapStoreDoc(snap.data() || {}, storeId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStoreInDb(storeId: string): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    const [catsSnap, prodsSnap] = await Promise.all([
      getDocs(query(collection(db, 'stores', storeId, 'categories'), limit(200))),
      getDocs(query(collection(db, 'stores', storeId, 'products'), limit(400))),
    ]);
    const batch = writeBatch(db);
    catsSnap.docs.forEach((d) => batch.delete(d.ref));
    prodsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'stores', storeId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================================
// STORE CATEGORIES & PRODUCTS (MENU BUILDER)
// ============================================================================

export async function createStoreCategoryInDb(
  storeId: string,
  nome: string,
  ordem: number
): Promise<StoreCategory> {
  const id = makeId('sc');
  const path = `stores/${storeId}/categories/${id}`;
  try {
    const category: StoreCategory = {
      id,
      storeId,
      nome: clampStr(nome, 80),
      ordem,
      ativo: true,
    };
    await setDoc(doc(db, 'stores', storeId, 'categories', id), category);
    return category;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStoreCategoryInDb(
  storeId: string,
  catId: string,
  patch: Partial<StoreCategory>
): Promise<StoreCategory> {
  const path = `stores/${storeId}/categories/${catId}`;
  try {
    const updates: Record<string, unknown> = {};
    if (patch.nome?.trim()) updates.nome = clampStr(patch.nome, 80);
    if (typeof patch.ordem === 'number') updates.ordem = patch.ordem;
    if (typeof patch.ativo === 'boolean') updates.ativo = patch.ativo;
    await updateDoc(doc(db, 'stores', storeId, 'categories', catId), updates);
    const snap = await getDoc(doc(db, 'stores', storeId, 'categories', catId));
    return snap.data() as StoreCategory;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createStoreCategoriesBatchInDb(
  storeId: string,
  names: string[],
  startOrdem: number
): Promise<StoreCategory[]> {
  const path = `stores/${storeId}/categories`;
  const cleanNames = names.map((n) => clampStr(n, 80)).filter(Boolean);
  if (cleanNames.length === 0) return [];
  try {
    const batch = writeBatch(db);
    const created: StoreCategory[] = cleanNames.map((nome, idx) => {
      const id = makeId('sc');
      const category: StoreCategory = {
        id,
        storeId,
        nome,
        ordem: startOrdem + idx,
        ativo: true,
      };
      batch.set(doc(db, 'stores', storeId, 'categories', id), category);
      return category;
    });
    await batch.commit();
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reorderStoreCategoriesInDb(
  storeId: string,
  orderedIds: string[]
): Promise<void> {
  const path = `stores/${storeId}/categories`;
  if (orderedIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    orderedIds.forEach((catId, idx) => {
      batch.update(doc(db, 'stores', storeId, 'categories', catId), {
        ordem: idx + 1,
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStoreCategoryInDb(storeId: string, catId: string): Promise<void> {
  const path = `stores/${storeId}/categories/${catId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'categories', catId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function sanitizeOptionGroups(groups: unknown): ProductOptionGroup[] {
  if (!Array.isArray(groups)) return [];
  return groups.slice(0, 15).map((g) => {
    const raw = g as Partial<ProductOptionGroup>;
    return {
      id: clampStr(raw.id, 64) || makeId('og'),
      nome: clampStr(raw.nome, 80, 'Opções'),
      obrigatorio: Boolean(raw.obrigatorio),
      maxEscolhas: Math.max(1, Math.min(20, Math.round(Number(raw.maxEscolhas) || 1))),
      itens: Array.isArray(raw.itens)
        ? raw.itens.slice(0, 30).map((it) => ({
            id: clampStr(it.id, 64) || makeId('opt'),
            nome: clampStr(it.nome, 80, 'Item'),
            preco: Math.max(0, Math.min(10000, roundMoney(Number(it.preco) || 0))),
          }))
        : [],
    };
  });
}

const VALID_TAGS: ProductTag[] = [
  'vegetariano',
  'vegano',
  'sem_gluten',
  'picante',
  'novo',
  'promocao',
];

export async function createProductInDb(
  storeId: string,
  body: Partial<Product>,
  ordem: number
): Promise<Product> {
  const id = makeId('prod');
  const path = `stores/${storeId}/products/${id}`;
  const preco = Math.max(0, Math.min(100000, roundMoney(Number(body.preco) || 0)));
  const precoPromo =
    typeof body.precoPromo === 'number' && body.precoPromo >= 0 && body.precoPromo < preco
      ? roundMoney(body.precoPromo)
      : null;

  const docData = {
    id,
    storeId,
    categoryId: clampStr(body.categoryId || '', 128),
    nome: clampStr(body.nome, 120, 'Produto'),
    descricao: clampStr(body.descricao || '', 600),
    fotoUrl: sanitizeImageUrl(body.fotoUrl, '/src/assets/images/burger_classic_smash_1795729144792.jpg'),
    preco,
    precoPromo,
    disponivel: body.disponivel !== false,
    tempoPreparo: Math.max(1, Math.min(300, Math.round(Number(body.tempoPreparo) || 20))),
    tags: Array.isArray(body.tags)
      ? body.tags.filter((t): t is ProductTag => VALID_TAGS.includes(t)).slice(0, 10)
      : [],
    optionGroups: sanitizeOptionGroups(body.optionGroups),
    ordem,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'stores', storeId, 'products', id), docData);
    return mapProductDoc(docData, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProductInDb(
  storeId: string,
  productId: string,
  body: Partial<Product>
): Promise<Product> {
  const path = `stores/${storeId}/products/${productId}`;
  try {
    const existingSnap = await getDoc(doc(db, 'stores', storeId, 'products', productId));
    const existingData = existingSnap.exists() ? mapProductDoc(existingSnap.data(), productId) : null;
    const targetPreco =
      typeof body.preco === 'number' && body.preco >= 0
        ? Math.min(100000, roundMoney(body.preco))
        : existingData?.preco ?? 0;

    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (body.nome?.trim()) updates.nome = clampStr(body.nome, 120);
    if (typeof body.descricao === 'string') updates.descricao = clampStr(body.descricao, 600);
    if (body.categoryId !== undefined) updates.categoryId = clampStr(body.categoryId, 128);
    if (body.fotoUrl !== undefined) updates.fotoUrl = sanitizeImageUrl(body.fotoUrl);
    if (typeof body.preco === 'number' && body.preco >= 0) updates.preco = targetPreco;
    if (body.precoPromo !== undefined) {
      updates.precoPromo =
        typeof body.precoPromo === 'number' && body.precoPromo >= 0 && body.precoPromo < targetPreco
          ? roundMoney(body.precoPromo)
          : null;
    }
    if (typeof body.disponivel === 'boolean') updates.disponivel = body.disponivel;
    if (typeof body.tempoPreparo === 'number') {
      updates.tempoPreparo = Math.max(1, Math.min(300, Math.round(body.tempoPreparo)));
    }
    if (Array.isArray(body.tags)) {
      updates.tags = body.tags.filter((t): t is ProductTag => VALID_TAGS.includes(t)).slice(0, 10);
    }
    if (Array.isArray(body.optionGroups)) {
      updates.optionGroups = sanitizeOptionGroups(body.optionGroups);
    }

    await updateDoc(doc(db, 'stores', storeId, 'products', productId), updates);
    const snap = await getDoc(doc(db, 'stores', storeId, 'products', productId));
    return mapProductDoc(snap.data() || {}, productId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function duplicateProductInDb(
  storeId: string,
  original: Product,
  nextOrdem: number
): Promise<Product> {
  return createProductInDb(
    storeId,
    {
      ...original,
      nome: `${original.nome} (Cópia)`.slice(0, 120),
    },
    nextOrdem
  );
}

export async function deleteProductInDb(storeId: string, productId: string): Promise<void> {
  const path = `stores/${storeId}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function bulkToggleProductsInDb(
  storeId: string,
  productIds: string[],
  disponivel: boolean
): Promise<void> {
  const path = `stores/${storeId}/products`;
  try {
    const batch = writeBatch(db);
    productIds.forEach((pid) => {
      batch.update(doc(db, 'stores', storeId, 'products', pid), {
        disponivel,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function bulkMoveProductsCategoryInDb(
  storeId: string,
  productIds: string[],
  categoryId: string
): Promise<void> {
  const path = `stores/${storeId}/products`;
  if (productIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    const cleanCatId = clampStr(categoryId, 128);
    productIds.forEach((pid) => {
      batch.update(doc(db, 'stores', storeId, 'products', pid), {
        categoryId: cleanCatId,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function reorderProductsInDb(
  storeId: string,
  orderedIds: string[]
): Promise<void> {
  const path = `stores/${storeId}/products`;
  try {
    const batch = writeBatch(db);
    orderedIds.forEach((pid, idx) => {
      batch.update(doc(db, 'stores', storeId, 'products', pid), {
        ordem: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ============================================================================
// ORDERS & REVIEWS
// ============================================================================

export async function createOrderInDb(
  user: User,
  store: Store,
  payload: {
    clienteNome: string;
    clienteTelefone: string;
    endereco: Order['enderecoJson'];
    formaPagamento: PaymentMethod;
    troco: number | null;
    observacoes?: string;
    itens: Array<{
      productId: string;
      quantidade: number;
      optionIds: string[];
      observacao?: string;
    }>;
  }
): Promise<Order> {
  const orderId = makeId('ord');
  const path = `orders/${orderId}`;

  try {
    const prodSnap = await getDocs(query(collection(db, 'stores', store.id, 'products'), limit(250)));
    const products = prodSnap.docs.map((d) => mapProductDoc(d.data(), d.id));

    const orderItems: OrderItem[] = [];
    let subtotal = 0;

    for (const rawItem of payload.itens.slice(0, 50)) {
      const product = products.find((p) => p.id === rawItem.productId);
      if (!product) {
        throw new Error('Um dos produtos do carrinho não foi encontrado nesta loja.');
      }
      if (!product.disponivel) {
        throw new Error(`O item "${product.nome}" está esgotado no momento.`);
      }

      const qty = Math.max(1, Math.min(50, Math.floor(Number(rawItem.quantidade) || 1)));
      const requestedOptIds = new Set(rawItem.optionIds || []);
      const selectedOptions: SelectedOrderOption[] = [];
      let optionsTotal = 0;

      for (const group of product.optionGroups) {
        const pickedInGroup = group.itens.filter((it) => requestedOptIds.has(it.id));
        if (group.obrigatorio && pickedInGroup.length === 0) {
          throw new Error(`Selecione uma opção obrigatória em "${group.nome}" para "${product.nome}".`);
        }
        if (pickedInGroup.length > group.maxEscolhas) {
          throw new Error(`Limite de escolhas excedido em "${group.nome}".`);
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
        id: makeId('oi'),
        productId: product.id,
        nomeSnapshot: product.nome,
        fotoSnapshot: product.fotoUrl,
        quantidade: qty,
        precoUnitario: unitPrice,
        opcionais: selectedOptions,
        observacao: clampStr(rawItem.observacao || '', 200),
      });
    }

    const { fee: resolvedFee } = resolveStoreDeliveryFee(store, payload.endereco.bairro);
    const taxaEntrega = roundMoney(resolvedFee);
    const total = roundMoney(subtotal + taxaEntrega);
    const codigo = `RF-${Math.floor(1000 + Math.random() * 9000)}`;

    const orderDoc: Record<string, unknown> = {
      id: orderId,
      codigo,
      userId: user.id,
      storeId: store.id,
      storeOwnerId: store.ownerId || '',
      storeName: clampStr(store.nome, 120),
      clienteNome: clampStr(payload.clienteNome, 120),
      clienteTelefone: clampStr(payload.clienteTelefone, 32),
      enderecoJson: {
        rua: clampStr(payload.endereco.rua, 160),
        numero: clampStr(payload.endereco.numero, 24),
        bairro: clampStr(payload.endereco.bairro, 100),
        cidade: clampStr(payload.endereco.cidade, 100),
        uf: clampStr(payload.endereco.uf || 'SP', 2, 'SP').toUpperCase().padEnd(2, 'P'),
        cep: clampStr(payload.endereco.cep, 16),
        complemento: clampStr(payload.endereco.complemento || '', 160),
      },
      status: 'recebido',
      subtotal,
      taxaEntrega,
      total,
      formaPagamento: payload.formaPagamento,
      troco:
        payload.formaPagamento === 'dinheiro' && payload.troco && payload.troco > 0
          ? roundMoney(payload.troco)
          : null,
      observacoes: clampStr(payload.observacoes || '', 500),
      itens: orderItems,
      reviewed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'orders', orderId), orderDoc);
    return mapOrderDoc(orderDoc, orderId);
  } catch (err) {
    if (err instanceof Error && (err.message.includes('esgotado') || err.message.includes('obrigatória') || err.message.includes('encontrado'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeUserOrders(
  user: User,
  onOrders: (orders: Order[]) => void
): Unsubscribe {
  if (user.role === 'admin') {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => mapOrderDoc(d.data(), d.id));
        onOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );
  }

  if (user.role === 'lojista') {
    let ownedOrders: Order[] = [];
    let customerOrders: Order[] = [];
    const emitMerged = () => {
      const map = new Map<string, Order>();
      [...ownedOrders, ...customerOrders].forEach((o) => map.set(o.id, o));
      const merged = Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      onOrders(merged);
    };

    const unsubStore = onSnapshot(
      query(collection(db, 'orders'), where('storeOwnerId', '==', user.id), limit(100)),
      (snap) => {
        ownedOrders = snap.docs.map((d) => mapOrderDoc(d.data(), d.id));
        emitMerged();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubOwn = onSnapshot(
      query(collection(db, 'orders'), where('userId', '==', user.id), limit(50)),
      (snap) => {
        customerOrders = snap.docs.map((d) => mapOrderDoc(d.data(), d.id));
        emitMerged();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    return () => {
      unsubStore();
      unsubOwn();
    };
  }

  const q = query(collection(db, 'orders'), where('userId', '==', user.id), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapOrderDoc(d.data(), d.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onOrders(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
  );
}

export async function fetchOrdersOnce(user: User): Promise<Order[]> {
  try {
    if (user.role === 'admin') {
      const snap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200)));
      return snap.docs.map((d) => mapOrderDoc(d.data(), d.id));
    }
    if (user.role === 'lojista') {
      const snap = await getDocs(query(collection(db, 'orders'), where('storeOwnerId', '==', user.id), limit(200)));
      return snap.docs
        .map((d) => mapOrderDoc(d.data(), d.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    const snap = await getDocs(query(collection(db, 'orders'), where('userId', '==', user.id), limit(50)));
    return snap.docs
      .map((d) => mapOrderDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function fetchOrderByIdOrCode(idOrCode: string, user: User): Promise<Order | null> {
  try {
    const direct = await getDoc(doc(db, 'orders', idOrCode));
    if (direct.exists()) return mapOrderDoc(direct.data(), direct.id);

    // Search by order code within authorized scope
    if (user.role === 'admin') {
      const snap = await getDocs(
        query(collection(db, 'orders'), where('codigo', '==', idOrCode.toUpperCase()), limit(1))
      );
      if (!snap.empty) return mapOrderDoc(snap.docs[0].data(), snap.docs[0].id);
    } else {
      const snap = await getDocs(
        query(
          collection(db, 'orders'),
          where('userId', '==', user.id),
          where('codigo', '==', idOrCode.toUpperCase()),
          limit(1)
        )
      );
      if (!snap.empty) return mapOrderDoc(snap.docs[0].data(), snap.docs[0].id);
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `orders/${idOrCode}`);
  }
}

export function subscribeOrderById(
  orderId: string,
  onOrder: (order: Order | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'orders', orderId),
    (snap) => {
      onOrder(snap.exists() ? mapOrderDoc(snap.data(), snap.id) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, `orders/${orderId}`)
  );
}

export async function updateOrderStatusInDb(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitOrderReviewInDb(
  order: Order,
  user: User,
  nota: number,
  comentario: string
): Promise<void> {
  const path = `reviews/${order.id}`;
  try {
    const score = Math.max(1, Math.min(5, Math.round(nota)));
    const batch = writeBatch(db);
    batch.set(doc(db, 'reviews', order.id), {
      id: order.id,
      orderId: order.id,
      userId: user.id,
      storeId: order.storeId,
      clienteNome: clampStr(user.nome || order.clienteNome, 120),
      nota: score,
      comentario: clampStr(comentario, 500),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orders', order.id), {
      reviewed: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ============================================================================
// ADMIN: CATEGORIES, USERS, SETTINGS & DASHBOARD KPI COMPUTATION
// ============================================================================

export async function fetchAllGlobalCategories(): Promise<Category[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), orderBy('ordem', 'asc'), limit(100)));
    return snap.docs.map((d) => d.data() as Category);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function createGlobalCategoryInDb(
  nome: string,
  icone: string,
  ordem: number
): Promise<Category> {
  const id = makeId('cat');
  const category: Category = {
    id,
    nome: clampStr(nome, 80),
    slug: slugifyText(nome).slice(0, 80),
    icone: clampStr(icone, 60, 'utensils'),
    ordem,
    ativo: true,
  };
  try {
    await setDoc(doc(db, 'categories', id), category);
    return category;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `categories/${id}`);
  }
}

export async function updateGlobalCategoryInDb(
  id: string,
  patch: Partial<Category>
): Promise<Category> {
  const path = `categories/${id}`;
  try {
    const updates: Record<string, unknown> = {};
    if (patch.nome?.trim()) {
      updates.nome = clampStr(patch.nome, 80);
      updates.slug = slugifyText(patch.nome).slice(0, 80);
    }
    if (patch.icone) updates.icone = clampStr(patch.icone, 60);
    if (typeof patch.ordem === 'number') updates.ordem = patch.ordem;
    if (typeof patch.ativo === 'boolean') updates.ativo = patch.ativo;
    await updateDoc(doc(db, 'categories', id), updates);
    const snap = await getDoc(doc(db, 'categories', id));
    return snap.data() as Category;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGlobalCategoryInDb(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

export async function fetchAllUsersInDb(): Promise<User[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs
      .map((d) => mapUserDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function updateUserAdminInDb(
  userId: string,
  email: string,
  patch: { role?: UserRole; bloqueado?: boolean }
): Promise<User> {
  const path = `users/${userId}`;
  try {
    const batch = writeBatch(db);
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.role) {
      updates.role = patch.role;
      if (patch.role === 'admin') {
        batch.set(doc(db, 'admins', userId), {
          uid: userId,
          email: clampStr(email, 160),
          createdAt: serverTimestamp(),
        });
      } else if (email.toLowerCase() !== ADMIN_EMAIL) {
        batch.delete(doc(db, 'admins', userId));
      }
    }
    if (typeof patch.bloqueado === 'boolean') {
      updates.bloqueado = patch.bloqueado;
    }
    batch.update(doc(db, 'users', userId), updates);
    await batch.commit();

    const snap = await getDoc(doc(db, 'users', userId));
    return mapUserDoc(snap.data() || {}, userId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchPlatformSettingsInDb(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    const d = snap.data() as PlatformSettings;
    return {
      platformFeeRate: Number(d.platformFeeRate) || 0,
      commissionRate: Number(d.commissionRate) || 0,
      supportPhone: clampStr(d.supportPhone, 32),
      minOrderValue: Number(d.minOrderValue) || 0,
      banners: Array.isArray(d.banners) ? d.banners : [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/platform');
  }
}

export async function savePlatformSettingsInDb(
  settings: PlatformSettings
): Promise<PlatformSettings> {
  const path = 'settings/platform';
  const payload = {
    platformFeeRate: Math.max(0, Math.min(1000, roundMoney(Number(settings.platformFeeRate) || 0))),
    commissionRate: Math.max(0, Math.min(100, roundMoney(Number(settings.commissionRate) || 0))),
    supportPhone: clampStr(settings.supportPhone, 32),
    minOrderValue: Math.max(0, Math.min(10000, roundMoney(Number(settings.minOrderValue) || 0))),
    banners: (settings.banners || []).slice(0, 10).map((b, idx) => ({
      id: clampStr(b.id, 64) || makeId('ban'),
      titulo: clampStr(b.titulo, 120),
      subtitulo: clampStr(b.subtitulo, 240),
      badge: clampStr(b.badge, 40),
      ctaTexto: clampStr(b.ctaTexto, 40),
      ctaLink: clampStr(b.ctaLink, 240, '/'),
      imagemUrl: sanitizeImageUrl(b.imagemUrl),
      corFundo: clampStr(b.corFundo, 20, '#18181B'),
      ativo: Boolean(b.ativo),
      ordem: Number(b.ordem) || idx + 1,
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'settings', 'platform'), payload);
    return {
      platformFeeRate: payload.platformFeeRate,
      commissionRate: payload.commissionRate,
      supportPhone: payload.supportPhone,
      minOrderValue: payload.minOrderValue,
      banners: payload.banners,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function computeDashboardOverview(
  orders: Order[],
  stores: Store[],
  categories: Category[],
  customerCount: number
) {
  const validOrders = orders.filter((o) => o.status !== 'cancelado');
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayOrders = validOrders.filter((o) => o.createdAt.startsWith(todayStr));

  const faturamentoTotal = roundMoney(validOrders.reduce((acc, o) => acc + o.total, 0));
  const faturamentoHoje = roundMoney(todayOrders.reduce((acc, o) => acc + o.total, 0));
  const ticketMedio = validOrders.length > 0 ? roundMoney(faturamentoTotal / validOrders.length) : 0;

  const salesByDay: Array<{ dia: string; faturamento: number; pedidos: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const dayOrders = validOrders.filter((o) => o.createdAt.startsWith(key));
    salesByDay.push({
      dia: label,
      faturamento: roundMoney(dayOrders.reduce((acc, o) => acc + o.total, 0)),
      pedidos: dayOrders.length,
    });
  }

  const prodStats = new Map<string, { nome: string; quantidade: number; receita: number }>();
  for (const order of validOrders) {
    for (const item of order.itens) {
      const prev = prodStats.get(item.nomeSnapshot) || {
        nome: item.nomeSnapshot,
        quantidade: 0,
        receita: 0,
      };
      prev.quantidade += item.quantidade;
      prev.receita = roundMoney(prev.receita + item.precoUnitario * item.quantidade);
      prodStats.set(item.nomeSnapshot, prev);
    }
  }
  const topProducts = Array.from(prodStats.values())
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, 6);

  const catRev = new Map<string, number>();
  for (const order of validOrders) {
    const st = stores.find((s) => s.id === order.storeId);
    const cat = categories.find((c) => c.id === st?.categoriaId);
    const label = cat ? cat.nome.split('/')[0].trim() : 'Outros';
    catRev.set(label, roundMoney((catRev.get(label) || 0) + order.total));
  }
  const salesByCategory = Array.from(catRev.entries()).map(([categoria, receita]) => ({
    categoria,
    receita,
  }));

  return {
    kpis: {
      pedidosHoje: todayOrders.length,
      totalPedidos: validOrders.length,
      faturamentoTotal,
      faturamentoHoje,
      ticketMedio,
      novosClientes: customerCount,
    },
    salesByDay,
    topProducts,
    salesByCategory,
  };
}
