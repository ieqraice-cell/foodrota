import { formatBRL, PAYMENT_LABELS } from '@/src/lib/format';
import type { CartItem, Order, PaymentMethod } from '@/src/types/domain';

export function normalizeBrazilWhatsApp(rawPhone?: string | null): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 10) return '';
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `55${digits}`;
  }
  return digits;
}

export function buildWhatsAppOrderUrl(rawPhone: string | undefined | null, message: string): string | null {
  const digits = normalizeBrazilWhatsApp(rawPhone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export interface WhatsAppCheckoutDraft {
  storeName: string;
  items: CartItem[];
  subtotal: number;
  taxaEntrega: number;
  matchedNeighborhood?: string | null;
  total: number;
  clienteNome?: string;
  clienteTelefone?: string;
  cep?: string;
  rua?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  complemento?: string;
  formaPagamento?: PaymentMethod;
  troco?: string;
  observacoes?: string;
}

export function formatWhatsAppCartMessage(draft: WhatsAppCheckoutDraft): string {
  const lines: string[] = [];
  lines.push(`*Novo Pedido — ${draft.storeName}*`);
  lines.push('');

  if (draft.clienteNome?.trim()) {
    lines.push(`*Cliente:* ${draft.clienteNome.trim()}`);
  }
  if (draft.clienteTelefone?.trim()) {
    lines.push(`*Telefone:* ${draft.clienteTelefone.trim()}`);
  }

  lines.push('*Itens do pedido:*');
  for (const item of draft.items) {
    lines.push(
      `• ${item.quantidade}x ${item.nome} — ${formatBRL(item.baseUnitPrice * item.quantidade)}`
    );
    if (item.opcionais.length > 0) {
      lines.push(`  _Opcionais: ${item.opcionais.map((o) => o.nome).join(', ')}_`);
    }
    if (item.observacao?.trim()) {
      lines.push(`  _Obs: ${item.observacao.trim()}_`);
    }
  }

  lines.push('');
  lines.push(`*Subtotal:* ${formatBRL(draft.subtotal)}`);
  const feeLabel = draft.matchedNeighborhood
    ? `Taxa de entrega (${draft.matchedNeighborhood})`
    : 'Taxa de entrega';
  lines.push(
    `*${feeLabel}:* ${draft.taxaEntrega === 0 ? 'Grátis' : formatBRL(draft.taxaEntrega)}`
  );
  lines.push(`*Total:* ${formatBRL(draft.total)}`);

  if (draft.rua?.trim() || draft.bairro?.trim()) {
    lines.push('');
    lines.push('*Endereço de entrega:*');
    const streetPart = [draft.rua?.trim(), draft.numero?.trim()].filter(Boolean).join(', ');
    const cityPart = [draft.bairro?.trim(), draft.cidade?.trim(), draft.uf?.trim()]
      .filter(Boolean)
      .join(' - ');
    if (streetPart) lines.push(streetPart);
    if (cityPart) lines.push(cityPart);
    if (draft.cep?.trim()) lines.push(`CEP: ${draft.cep.trim()}`);
    if (draft.complemento?.trim()) lines.push(`Complemento: ${draft.complemento.trim()}`);
  }

  if (draft.formaPagamento) {
    lines.push('');
    lines.push(`*Pagamento:* ${PAYMENT_LABELS[draft.formaPagamento]}`);
    const trocoVal = draft.troco ? Number(draft.troco.replace(',', '.')) : 0;
    if (draft.formaPagamento === 'dinheiro' && Number.isFinite(trocoVal) && trocoVal > 0) {
      lines.push(`*Troco para:* ${formatBRL(trocoVal)}`);
    }
  }

  if (draft.observacoes?.trim()) {
    lines.push(`*Observações:* ${draft.observacoes.trim()}`);
  }

  return lines.join('\n');
}

export function formatWhatsAppPlacedOrderMessage(order: Order): string {
  const lines: string[] = [];
  lines.push(`*Pedido ${order.codigo} — ${order.storeName}*`);
  lines.push('');
  lines.push(`*Cliente:* ${order.clienteNome} (${order.clienteTelefone})`);
  lines.push('*Itens:*');
  for (const item of order.itens) {
    lines.push(
      `• ${item.quantidade}x ${item.nomeSnapshot} — ${formatBRL(item.precoUnitario * item.quantidade)}`
    );
    if (item.opcionais.length > 0) {
      lines.push(`  _Opcionais: ${item.opcionais.map((o) => o.nome).join(', ')}_`);
    }
    if (item.observacao?.trim()) {
      lines.push(`  _Obs: ${item.observacao.trim()}_`);
    }
  }
  lines.push('');
  lines.push(`*Subtotal:* ${formatBRL(order.subtotal)}`);
  lines.push(
    `*Taxa de entrega:* ${order.taxaEntrega === 0 ? 'Grátis' : formatBRL(order.taxaEntrega)}`
  );
  lines.push(`*Total:* ${formatBRL(order.total)}`);
  lines.push('');
  lines.push(
    `*Endereço:* ${order.enderecoJson.rua}, ${order.enderecoJson.numero} — ${order.enderecoJson.bairro}, ${order.enderecoJson.cidade}/${order.enderecoJson.uf} (CEP ${order.enderecoJson.cep})`
  );
  if (order.enderecoJson.complemento) {
    lines.push(`Complemento: ${order.enderecoJson.complemento}`);
  }
  lines.push(
    `*Pagamento:* ${PAYMENT_LABELS[order.formaPagamento]}${
      order.troco ? ` (Troco p/ ${formatBRL(order.troco)})` : ''
    }`
  );
  if (order.observacoes) {
    lines.push(`*Obs:* ${order.observacoes}`);
  }
  return lines.join('\n');
}
