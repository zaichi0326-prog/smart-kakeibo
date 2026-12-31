'use server';

import { createClient } from '@/utils/supabase/server';
import { calculateAllocatedItems, ReceiptItemInput } from '@/lib/allocation';

export interface SaveReceiptPayload {
  store_name: string;
  receipt_date: string;
  discount_amount: number;
  items: ReceiptItemInput[];
}

export async function saveReceiptWithItems(payload: SaveReceiptPayload) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error('ログインが必要です');
  if (!payload.items || payload.items.length === 0) {
    throw new Error('登録する品目が1件もありません');
  }

  const { allocatedItems, totalAmount } = calculateAllocatedItems(
    payload.items,
    payload.discount_amount
  );

  const { data: receipt, error: receiptError } = await supabase
    .from('receipts')
    .insert({
      user_id: user.id,
      store_name: payload.store_name.trim() || '不明な店舗',
      receipt_date: payload.receipt_date,
      discount_amount: payload.discount_amount,
      total_amount: totalAmount,
    })
    .select('id')
    .single();

  if (receiptError || !receipt) {
    throw new Error('レシート情報の保存に失敗しました');
  }

  const transactionRows = allocatedItems.map((item) => ({
    user_id: user.id,
    receipt_id: receipt.id,
    date: payload.receipt_date,
    store_name: payload.store_name.trim() || '不明な店舗',
    item_name: item.item_name.trim() || '品目名なし',
    category: item.category,
    raw_price: item.raw_price,
    tax_rate: item.tax_rate,
    final_amount: item.final_amount,
    source: 'receipt' as const,
  }));

  const { error: txError } = await supabase
    .from('transactions')
    .insert(transactionRows);

  if (txError) {
    await supabase.from('receipts').delete().eq('id', receipt.id);
    throw new Error('品目明細の保存に失敗しました');
  }

  return { success: true, receiptId: receipt.id, totalAmount };
}
