'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';

const CATEGORIES = [
  '食費',
  '日用品',
  '交通費',
  '趣味・娯楽',
  '衣服・美容',
  '医療・健康',
  'その他',
] as const;

interface RecurringItem {
  id: string;
  title: string;
  store_name: string;
  category: string;
  amount: number;
  day_of_month: number;
  is_active: boolean;
}

interface Props {
  onClose: () => void;
  onUpdated: () => void;
}

export default function RecurringManagerModal({ onClose, onUpdated }: Props) {
  const [list, setList] = useState<RecurringItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('その他');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState<number>(27);
  const [isSaving, setIsSaving] = useState(false);

  const fetchList = useCallback(async () => {
    setIsLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('recurring_expenses')
      .select('*')
      .order('day_of_month', { ascending: true });
    if (data) setList(data as RecurringItem[]);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Math.max(1, parseInt(amount, 10) || 0);
    if (!title.trim() || numAmount <= 0) return;

    setIsSaving(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (user) {
      await supabase.from('recurring_expenses').insert({
        user_id: user.id,
        title: title.trim(),
        store_name: '固定費',
        category,
        amount: numAmount,
        day_of_month: dayOfMonth,
        is_active: true,
      });

      setTitle('');
      setAmount('');
      await fetchList();
      onUpdated();
    }
    setIsSaving(false);
  };

  const toggleActive = async (item: RecurringItem) => {
    const supabase = createClient();
    await supabase
      .from('recurring_expenses')
      .update({ is_active: !item.is_active })
      .eq('id', item.id);
    await fetchList();
    onUpdated();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('この固定費設定を削除しますか？（過去の明細は残ります）')) return;
    const supabase = createClient();
    await supabase.from('recurring_expenses').delete().eq('id', id);
    await fetchList();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-xl space-y-5">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-gray-800">毎月の固定費設定</h3>
            <p className="text-[11px] text-gray-400">登録した項目は毎月自動で家計簿に反映されます</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center text-sm"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleAdd} className="bg-gray-50 rounded-2xl p-3.5 space-y-2.5 border border-gray-100">
          <p className="text-xs font-bold text-gray-700">＋ 新しい固定費を追加</p>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="項目名（例：家賃）"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="col-span-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              min={1}
              inputMode="numeric"
              placeholder="金額"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="col-span-1 rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-sm text-right font-bold"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 bg-white rounded-xl border border-gray-200 px-2.5 py-1.5 text-xs">
              <span className="text-gray-500 shrink-0">毎月</span>
              <select
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(Number(e.target.value))}
                className="flex-1 font-bold text-gray-800 bg-transparent focus:outline-none"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}日
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs shadow disabled:opacity-50"
          >
            {isSaving ? '追加中...' : '固定費リストに登録'}
          </button>
        </form>

        <div className="space-y-2">
          <h4 className="text-xs font-bold text-gray-600 px-1">登録済み一覧（{list.length}件）</h4>
          {isLoading ? (
            <p className="text-xs text-gray-400 text-center py-4">読み込み中...</p>
          ) : list.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-4">固定費はまだ登録されていません</p>
          ) : (
            list.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition ${
                  item.is_active ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-100 opacity-55'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                    <span className="font-bold text-blue-600">毎月{item.day_of_month}日</span>
                    <span>•</span>
                    <span>{item.category}</span>
                  </div>
                  <p className="text-sm font-bold text-gray-800 truncate">{item.title}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-extrabold text-gray-900">
                    ¥{item.amount.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleActive(item)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                      item.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {item.is_active ? '有効' : '停止中'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="p-1 text-gray-400 hover:text-red-500 text-xs"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
