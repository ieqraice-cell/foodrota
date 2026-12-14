import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Address,
  Category,
  Order,
  PlatformSettings,
  Product,
  Review,
  Store,
  StoreCategory,
  User,
} from '../src/types/domain';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface AppDatabase {
  users: StoredUser[];
  addresses: Address[];
  categories: Category[];
  stores: Store[];
  storeCategories: StoreCategory[];
  products: Product[];
  orders: Order[];
  reviews: Review[];
  settings: PlatformSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'app-db.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function sanitizeUser(user: StoredUser): User {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

function createInitialDatabase(): AppDatabase {
  const categories: Category[] = [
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

  const settings: PlatformSettings = {
    platformFeeRate: 0,
    commissionRate: 0,
    supportPhone: '',
    minOrderValue: 0,
    banners: [],
  };

  return {
    users: [],
    addresses: [],
    categories,
    stores: [],
    storeCategories: [],
    products: [],
    orders: [],
    reviews: [],
    settings,
  };
}

let cachedDb: AppDatabase | null = null;

export function loadDb(): AppDatabase {
  if (cachedDb) return cachedDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as AppDatabase;
      if (parsed && Array.isArray(parsed.stores) && Array.isArray(parsed.categories)) {
        cachedDb = parsed;
        return cachedDb;
      }
    } catch {
      // Fallback to initial seed if corrupted
    }
  }
  cachedDb = createInitialDatabase();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: AppDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DB_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
  cachedDb = db;
}
