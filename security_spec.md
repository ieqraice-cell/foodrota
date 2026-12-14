# Especificação de Segurança Firestore — RotaFood

## 1. Invariantes de Dados
1. **Identidade e Privilégios (RBAC)**:
   - Um usuário comum não pode criar ou editar seu próprio documento em `/users/{userId}` com `role != 'cliente'`.
   - Somente administradores (`isAdmin()`, verificado via e-mail verificado `ieq.raice@gmail.com` ou presença em `/admins/{uid}`) podem alterar papéis (`role`), bloquear contas (`bloqueado`) ou gerenciar `/categories`, `/admins` e `/settings`.
2. **Isolamento de PII**:
   - Dados pessoais (`/users/{userId}`, `/users/{userId}/addresses/{addressId}`, `/orders/{orderId}`) nunca permitem leitura pública ou listagem aberta (`allow list: if isSignedIn()` é proibido).
   - Listagem de `/orders` exige que `resource.data.userId == request.auth.uid` (cliente) ou `resource.data.storeOwnerId == request.auth.uid` (lojista) ou `isAdmin()`.
3. **Hierarquia Pai-Filho (Master Gate)**:
   - `/stores/{storeId}/categories/{categoryId}` e `/stores/{storeId}/products/{productId}` exigem que o usuário autenticado seja `isAdmin()` ou o `ownerId` da loja pai `/stores/{storeId}`.
4. **Integridade Temporal e Estados Terminais**:
   - `createdAt` e `updatedAt` devem ser obrigatoriamente `request.time` (`serverTimestamp()`), sendo `createdAt` imutável após criação.
   - Pedidos só iniciam com `status == 'recebido'` e `reviewed == false`, e não podem voltar de estados terminais (`entregue` / `cancelado`) por ação do lojista.

## 2. "Dirty Dozen" Payloads Maliciosos (Bloqueados pelas Regras)
1. **Escalação de Privilégio na Criação**: `POST /users/{uid}` com `{ role: 'admin', ... }`.
2. **Escalação de Privilégio em Update (Shadow Field)**: `PATCH /users/{uid}` alterando `{ role: 'lojista' }` ou adicionando `{ isAdmin: true }`.
3. **Bloqueio de PII por Non-Owner**: `GET /users/{outroUid}` ou `LIST /users` como cliente comum.
4. **Listagem Aberta de Pedidos**: `LIST /orders` sem filtro de `userId == uid` ou `storeOwnerId == uid`.
5. **Falsificação de Dono no Pedido**: `POST /orders/{id}` com `{ userId: 'outro-uid' }`.
6. **Pedido com Status Adiantado**: `POST /orders/{id}` com `{ status: 'entregue' }` na criação.
7. **Pedido para Loja Inexistente / `storeOwnerId` Falso**: `POST /orders/{id}` com `{ storeId: 'fake', storeOwnerId: 'meu-uid' }`.
8. **Alteração de Pedido Finalizado pelo Lojista**: `PATCH /orders/{id}` mudando `status: 'entregue'` -> `'recebido'`.
9. **Produto em Loja Alheia**: `POST /stores/{outraLoja}/products/{id}` por usuário que não é dono da loja nem admin.
10. **ID Poisoning (Resource Exhaustion)**: `POST /orders/{id_1500_chars}` com ID fora do padrão `^[a-zA-Z0-9_-]+$` ou > 128 chars.
11. **Value Poisoning / Ghost Field**: `PATCH /stores/{id}/products/{pid}` enviando campo não permitido `{ hackerField: true }` ou string > limite.
12. **E-mail Não Verificado / Spoofing**: Escrita com `request.auth.token.email == 'ieq.raice@gmail.com'` e `email_verified == false`.
