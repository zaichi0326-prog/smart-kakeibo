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

export interface EditableTransaction {
  id: string;
  date: string;
  store_name: string;
  item_name: string;
  category: string;
  final_amount: number;
  source: 'receipt' | 'csv' | 'manual';
}

interface Props {
  transaction: EditableTransaction;
  onClose: () => void;
  onUpdated: () => void;
}

export default function TransactionEditModal({ transaction, onClose, onUpdated }: Props) {
  const [date, setDate] = useState(transaction.date);
  const [storeName, setStoreName] = useState(transaction.store_name);
  const [itemName, setItemName] = useState(transaction.item_name);
  const [category, setCategory] = useState(transaction.category);
  const [finalAmount, setFinalAmount] = useState<number>(transaction.final_amount);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('transactions')
        .update({
          date,
          store_name: storeName.trim() || '不明な店舗',
          item_name: itemName.trim() || '品目名なし',
          category,
          final_amount: Math.max(0, Number(finalAmount) || 0),
        })
        .eq('id', transaction.id);

      if (error) throw error;
      onUpdated();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '更新に失敗しました');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('この明細を削除してもよろしいですか？')) return;
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.from('transactions').delete().eq('id', transaction.id);
      if (error) throw error;
      onUpdated();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '削除に失敗しました');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h3 className="text-base font-bold text-gray-800">明細の編集</h3>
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

        <form onSubmit={handleUpdate} className="space-y-3">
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
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">品目名・内容</label>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">店舗名</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">金額（税込・按分後）</label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm text-gray-400">¥</span>
              <input
                type="number"
                min={0}
                required
                inputMode="numeric"
                value={finalAmount}
                onChange={(e) => setFinalAmount(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-xl border border-gray-200 pl-8 pr-3.5 py-2 text-base font-bold text-right"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleDelete}
              className="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-600 font-bold text-xs active:bg-red-100 disabled:opacity-50"
            >
              削除
            </button>
            <button
              type="submit"
              disabled={isProcessing}
              className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm shadow disabled:opacity-50"
            >
              {isProcessing ? '保存中...' : '変更を保存する'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
