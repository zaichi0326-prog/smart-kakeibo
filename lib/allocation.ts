export type TaxRateType = '8' | '10' | 'included';

export interface ReceiptItemInput {
  id: string;
  item_name: string;
  category: string;
  raw_price: number;
  tax_rate: TaxRateType;
}

export interface AllocatedItem extends ReceiptItemInput {
  final_amount: number;
}

export function calculateAllocatedItems(
  items: ReceiptItemInput[],
  discountAmount: number
): { allocatedItems: AllocatedItem[]; totalAmount: number } {
  if (items.length === 0) {
    return { allocatedItems: [], totalAmount: 0 };
  }

  const taxedPrices = items.map((item) => {
    if (item.tax_rate === '8') return Math.floor(item.raw_price * 1.08);
    if (item.tax_rate === '10') return Math.floor(item.raw_price * 1.1);
    return item.raw_price;
  });

  const subtotalTaxed = taxedPrices.reduce((sum, price) => sum + price, 0);
  const validDiscount = Math.min(Math.max(0, discountAmount), subtotalTaxed);
  const targetTotal = subtotalTaxed - validDiscount;

  if (subtotalTaxed === 0) {
    return {
      allocatedItems: items.map((item) => ({ ...item, final_amount: 0 })),
      totalAmount: 0,
    };
  }

  let currentSum = 0;
  const preliminary = taxedPrices.map((taxedPrice) => {
    const ratio = taxedPrice / subtotalTaxed;
    const allocated = Math.floor(targetTotal * ratio);
    currentSum += allocated;
    return allocated;
  });

  const remainder = targetTotal - currentSum;
  if (remainder !== 0) {
    let maxIdx = 0;
    for (let i = 1; i < taxedPrices.length; i++) {
      if (taxedPrices[i] > taxedPrices[maxIdx]) maxIdx = i;
    }
    preliminary[maxIdx] += remainder;
  }

  const allocatedItems = items.map((item, idx) => ({
    ...item,
    final_amount: preliminary[idx],
  }));

  return { allocatedItems, totalAmount: targetTotal };
}
