import type { NeighborhoodDeliveryFee, Store } from '../types/domain';

export function normalizeNeighborhood(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function resolveStoreDeliveryFee(
  store: Pick<Store, 'taxaEntrega' | 'taxasPorBairro'>,
  bairro?: string | null
): { fee: number; matchedNeighborhood: NeighborhoodDeliveryFee | null } {
  const rules = store.taxasPorBairro || [];
  if (bairro && bairro.trim() && rules.length > 0) {
    const target = normalizeNeighborhood(bairro);
    const exact = rules.find((r) => normalizeNeighborhood(r.bairro) === target);
    if (exact) {
      return { fee: exact.taxa, matchedNeighborhood: exact };
    }
    const partial = rules.find(
      (r) =>
        target.includes(normalizeNeighborhood(r.bairro)) ||
        normalizeNeighborhood(r.bairro).includes(target)
    );
    if (partial) {
      return { fee: partial.taxa, matchedNeighborhood: partial };
    }
  }
  return { fee: store.taxaEntrega, matchedNeighborhood: null };
}
