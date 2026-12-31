'use server';

import crypto from 'crypto';
import { createClient } from '@/utils/supabase/server';

export interface CsvRowInput {
  date: string;
  store_name: string;
  amount: number;
  category?: string;
}

export async function importCsvTransactions(rows: CsvRowInput[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('認証が必要です');

  const records = rows.map((row) => {
    const hashSource = `${user.id}_${row.date}_${row.store_name.trim()}_${row.amount}`;
    const raw_hash = crypto.createHash('sha256').update(hashSource).digest('hex');

    return {
      user_id: user.id,
      date: row.date,
      store_name: row.store_name.trim(),
      item_name: row.store_name.trim(),
      category: row.category || 'その他',
      raw_price: row.amount,
      tax_rate: 'included',
      final_amount: row.amount,
      source: 'csv' as const,
      raw_hash,
    };
  });

  const { data, error } = await supabase
    .from('transactions')
    .upsert(records, { onConflict: 'user_id,raw_hash', ignoreDuplicates: true })
    .select();

  if (error) throw error;
  return { insertedCount: data?.length ?? 0 };
}
