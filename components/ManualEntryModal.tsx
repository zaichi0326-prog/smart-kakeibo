'use client';

import React, { useState } from 'react';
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

interface Props {
  onClose: () => void;
  onAdded: () => void;
}

export default function ManualEntryModal({ onClose, onAdded }: Props) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<string>('食費');
  const [itemName, setItemName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.max(0, parseInt(amount, 10) || 0);
    if (numericAmount <= 0) {
      setErrorMsg('1円以上の金額を入力してください');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('ログインが必要です');

      const { error } = await supabase.from('transactions').insert({
        user_id: user.id,
        receipt_id: null,
        date,
        store_name: storeName.trim() || '現金・手入力',
        item_name: itemName.trim() || category,
        category,
        raw_price: numericAmount,
        tax_rate: 'included',
        final_amount: numericAmount,
        source: 'manual',
      });

      if (error) throw error;
      onAdded();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '登録に失敗しました');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h3 className="text-base font-bold text-gray-800">支出を手入力で登録</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center text-sm"
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs text-gray-500 mb-1">金額（税込）</label>
            <div className="relative">
              <span className="absolute left-4 top-3 text-lg font-bold text-gray-400">¥</span>
              <input
                type="number"
                min={1}
                required
                autoFocus
                inputMode="numeric"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-2xl border border-gray-200 bg-gray-50 pl-9 pr-4 py-2.5 text-2xl font-extrabold text-right text-gray-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">日付</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">費目</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">内容・メモ（空欄なら費目名が自動入力）</label>
            <input
              type="text"
              placeholder="例：自販機ドリンク、ランチ割り勘"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">支払先・店舗名（任意）</label>
            <input
              type="text"
              placeholder="例：現金、〇〇食堂"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3.5 rounded-xl bg-blue-600 text-white font-bold text-sm shadow disabled:opacity-50"
          >
            {isSaving ? '登録中...' : '家計簿に追加する'}
          </button>
        </form>
      </div>
    </div>
  );
}