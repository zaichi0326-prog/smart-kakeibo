import { createClient } from '@/utils/supabase/client';

export async function applyRecurringExpensesForMonth(targetMonth: string) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { addedCount: 0 };

  const { data: recurrings, error: fetchError } = await supabase
    .from('recurring_expenses')
    .select('*')
    .eq('user_id', user.id)
    .eq('is_active', true);

  if (fetchError || !recurrings || recurrings.length === 0) {
    return { addedCount: 0 };
  }

  const [year, month] = targetMonth.split('-').map(Number);
  const lastDayOfMonth = new Date(year, month, 0).getDate();

  const rows = recurrings.map((rec) => {
    const safeDay = Math.min(rec.day_of_month, lastDayOfMonth);
    const dateStr = `${targetMonth}-${String(safeDay).padStart(2, '0')}`;
    const rawHash = `recurring_${rec.id}_${targetMonth}`;

    return {
      user_id: user.id,
      receipt_id: null,
      date: dateStr,
      store_name: rec.store_name || '固定費',
      item_name: rec.title,
      category: rec.category,
      raw_price: rec.amount,
      tax_rate: 'included',
      final_amount: rec.amount,
      source: 'manual' as const,
      raw_hash: rawHash,
    };
  });

  const { data: inserted, error: insertError } = await supabase
    .from('transactions')
    .upsert(rows, { onConflict: 'user_id,raw_hash', ignoreDuplicates: true })
    .select('id');

  if (insertError) {
    console.error('Recurring apply error:', insertError);
    return { addedCount: 0 };
  }

  return { addedCount: inserted?.length ?? 0 };
}
