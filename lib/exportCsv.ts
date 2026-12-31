import { createClient } from '@/utils/supabase/client';

const SOURCE_LABELS: Record<string, string> = {
  receipt: 'レシート読取',
  csv: 'CSV取込',
  manual: '手入力・固定費',
};

const TAX_LABELS: Record<string, string> = {
  '8': '外税8%',
  '10': '外税10%',
  included: '税込',
};

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function downloadTransactionsCsv(targetMonth?: string) {
  const supabase = createClient();

  let query = supabase
    .from('transactions')
    .select('date, category, store_name, item_name, raw_price, tax_rate, final_amount, source')
    .order('date', { ascending: true })
    .order('created_at', { ascending: true });

  if (targetMonth) {
    const startDate = `${targetMonth}-01`;
    const [year, month] = targetMonth.split('-').map(Number);
    const nextMonthDate = new Date(year, month, 1).toISOString().slice(0, 10);
    query = query.gte('date', startDate).lt('date', nextMonthDate);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error('データの取得に失敗しました');
  }

  if (!data || data.length === 0) {
    throw new Error('エクスポート対象の明細がありません');
  }

  const headers = [
    '日付',
    '費目',
    '店舗名・支払先',
    '品目名・内容',
    '元価格',
    '税区分',
    '支払確定額(按分後)',
    '登録方法',
  ];

  const rows = data.map((row) => [
    escapeCsvCell(row.date),
    escapeCsvCell(row.category),
    escapeCsvCell(row.store_name),
    escapeCsvCell(row.item_name),
    escapeCsvCell(row.raw_price),
    escapeCsvCell(TAX_LABELS[row.tax_rate] || row.tax_rate),
    escapeCsvCell(row.final_amount),
    escapeCsvCell(SOURCE_LABELS[row.source] || row.source),
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map((r) => r.join(',')),
  ].join('\r\n');

  const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
  const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileName = targetMonth
    ? `kakeibo_${targetMonth}.csv`
    : `kakeibo_all_${new Date().toISOString().slice(0, 10)}.csv`;

  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { count: data.length, fileName };
}
