/**
 * Verificação estática das invariantes "Dirty Dozen" contra firestore.rules.
 * Pode ser executado com @firebase/rules-unit-testing em emulador local.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    id: '01-role-escalation-create',
    path: 'users/attackerUid',
    operation: 'create',
    payload: { id: 'attackerUid', nome: 'Attacker', email: 'a@b.com', role: 'admin', telefone: '', bloqueado: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '02-role-escalation-update',
    path: 'users/attackerUid',
    operation: 'update',
    payload: { role: 'lojista' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '03-pii-read-other-user',
    path: 'users/victimUid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '04-orders-unfiltered-list',
    path: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '05-order-spoofed-userid',
    path: 'orders/ord-123',
    operation: 'create',
    payload: { id: 'ord-123', userId: 'victimUid', status: 'recebido' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '06-order-shortcut-status',
    path: 'orders/ord-124',
    operation: 'create',
    payload: { id: 'ord-124', userId: 'attackerUid', status: 'entregue' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '07-order-fake-store-owner',
    path: 'orders/ord-125',
    operation: 'create',
    payload: { id: 'ord-125', storeId: 'non-existent', storeOwnerId: 'attackerUid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '08-order-terminal-state-reopen',
    path: 'orders/ord-delivered',
    operation: 'update',
    payload: { status: 'recebido' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '09-product-cross-store-write',
    path: 'stores/victimStore/products/prod-1',
    operation: 'create',
    payload: { id: 'prod-1', storeId: 'victimStore', nome: 'Hack' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '10-id-poisoning-oversized',
    path: `orders/${'a'.repeat(300)}`,
    operation: 'create',
    payload: { id: 'a'.repeat(300) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '11-shadow-ghost-field',
    path: 'stores/myStore/products/prod-1',
    operation: 'update',
    payload: { ghostAdminFlag: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '12-unverified-email-admin-spoof',
    path: 'categories/cat-1',
    operation: 'create',
    auth: { uid: 'spoof', token: { email: 'rotafood32@gmail.com', email_verified: false } },
    expected: 'PERMISSION_DENIED',
  },
] as const;
