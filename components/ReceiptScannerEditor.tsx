'use client';

import React, { useState, useMemo, useRef } from 'react';
import { calculateAllocatedItems, ReceiptItemInput, TaxRateType } from '@/lib/allocation';
import { saveReceiptWithItems } from '@/app/actions/saveReceipt';

const CATEGORIES = [
  '食費',
  '日用品',
  '交通費',
  '趣味・娯楽',
  '衣服・美容',
  '医療・健康',
  'その他',
] as const;

async function compressImage(file: File, maxDimension = 1280): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas初期化エラー'));

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('画像圧縮エラー'));
        },
        'image/jpeg',
        0.82
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('画像の読み込みに失敗しました'));
    };

    img.src = url;
  });
}

export default function ReceiptScannerEditor({ onSaved }: { onSaved?: () => void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<'capture' | 'analyzing' | 'edit'>('capture');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [storeName, setStoreName] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [items, setItems] = useState<ReceiptItemInput[]>([]);

  const { allocatedItems, totalAmount } = useMemo(
    () => calculateAllocatedItems(items, discountAmount),
    [items, discountAmount]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setStep('analyzing');

    try {
      const compressedBlob = await compressImage(file, 1280);
      const formData = new FormData();
      formData.append('image', compressedBlob, 'receipt.jpg');

      const res = await fetch('/api/parse-receipt', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || '解析APIエラー');
      }

      const data = await res.json();
      setStoreName(data.store_name || '');
      setReceiptDate(data.receipt_date || new Date().toISOString().slice(0, 10));
      setDiscountAmount(Number(data.discount_amount) || 0);
      setItems(
        (data.items || []).map((item: Record<string, unknown>, index: number) => ({
          id: `item-${Date.now()}-${index}`,
          item_name: String(item.item_name || ''),
          category: CATEGORIES.includes(item.category as (typeof CATEGORIES)[number])
            ? String(item.category)
            : 'その他',
          raw_price: Number(item.raw_price) || 0,
          tax_rate: ['8', '10', 'included'].includes(String(item.tax_rate))
            ? (String(item.tax_rate) as TaxRateType)
            : 'included',
        }))
      );

      setStep('edit');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'レシートの読み取りに失敗しました');
      setStep('capture');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updateItem = (id: string, field: keyof ReceiptItemInput, value: string | number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      { id: `item-${Date.now()}`, item_name: '', category: '食費', raw_price: 0, tax_rate: '8' },
    ]);
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSave = async () => {
    if (items.length === 0) {
      setErrorMsg('品目を1つ以上追加してください');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      await saveReceiptWithItems({
        store_name: storeName,
        receipt_date: receiptDate,
        discount_amount: discountAmount,
        items,
      });

      setItems([]);
      setStoreName('');
      setDiscountAmount(0);
      setStep('capture');
      onSaved?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '保存中にエラーが発生しました');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-md bg-gray-50 min-h-screen pb-28">
      {errorMsg && (
        <div className="m-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {step === 'capture' && (
        <div className="p-6 flex flex-col items-center justify-center min-h-[70vh] text-center">
          <div className="w-16 h-16 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-2xl mb-4">
            📷
          </div>
          <h2 className="text-lg font-bold text-gray-800 mb-2">レシートを撮影して読み取り</h2>
          <p className="text-sm text-gray-500 mb-6">
            品目ごとのカテゴリや税率（8%・10%）、割引の按分を自動で計算します。
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-4 rounded-2xl bg-blue-600 text-white font-bold text-base shadow-md active:scale-[0.99] transition"
          >
            カメラを起動 / 写真を選択
          </button>

          <button
            type="button"
            onClick={() => {
              setStoreName('');
              setDiscountAmount(0);
              addItem();
              setStep('edit');
            }}
            className="mt-4 text-sm text-gray-500 underline"
          >
            撮影せずに手入力で品目を追加する
          </button>
        </div>
      )}

      {step === 'analyzing' && (
        <div className="p-6 flex flex-col items-center justify-center min-h-[70vh] text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="font-bold text-gray-800">Geminiがレシートを解析中...</p>
          <p className="text-xs text-gray-500 mt-1">品目・税区分・割引額を自動抽出しています</p>
        </div>
      )}

      {step === 'edit' && (
        <div className="p-4 space-y-4">
          <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-bold text-gray-700">レシート情報</h2>
              <button
                type="button"
                onClick={() => setStep('capture')}
                className="text-xs text-blue-600 font-medium"
              >
                撮り直す
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">日付</label>
                <input
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">全体割引・ポイント利用</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-sm text-gray-400">-¥</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={discountAmount || ''}
                    placeholder="0"
                    onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-xl border border-gray-200 pl-8 pr-3 py-2 text-sm text-right font-medium text-rose-600"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">店舗名</label>
              <input
                type="text"
                value={storeName}
                placeholder="例：スーパー〇〇"
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex justify-between items-center px-1">
              <h3 className="text-sm font-bold text-gray-700">購入品目（{allocatedItems.length}点）</h3>
              <span className="text-[11px] text-gray-400">右端の太字が税・割引按分後の実質額</span>
            </div>
            {allocatedItems.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-3.5 shadow-sm border border-gray-100 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item.item_name}
                    placeholder="品目名"
                    onChange={(e) => updateItem(item.id, 'item_name', e.target.value)}
                    className="flex-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="p-1.5 text-gray-400 hover:text-red-500 text-sm"
                  >
                    ✕
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    value={item.category}
                    onChange={(e) => updateItem(item.id, 'category', e.target.value)}
                    className="col-span-4 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-xs font-medium text-gray-700"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <select
                    value={item.tax_rate}
                    onChange={(e) => updateItem(item.id, 'tax_rate', e.target.value as TaxRateType)}
                    className="col-span-3 rounded-lg border border-gray-200 bg-gray-50 px-1.5 py-1.5 text-xs text-gray-600"
                  >
                    <option value="8">外税8%</option>
                    <option value="10">外税10%</option>
                    <option value="included">税込</option>
                  </select>

                  <div className="col-span-3">
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={item.raw_price || ''}
                      placeholder="金額"
                      onChange={(e) => updateItem(item.id, 'raw_price', Math.max(0, Number(e.target.value)))}
                      className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs text-right"
                    />
                  </div>

                  <div className="col-span-2 text-right font-bold text-sm text-gray-900">
                    ¥{item.final_amount.toLocaleString()}
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addItem}
              className="w-full py-2.5 rounded-xl border-2 border-dashed border-gray-300 text-gray-500 text-sm font-medium"
            >
              ＋ 品目を追加する
            </button>
          </section>
        </div>
      )}

      {step === 'edit' && (
        <div className="fixed bottom-16 left-0 right-0 z-30 bg-white border-t border-gray-200 p-4 shadow-lg">
          <div className="mx-auto max-w-md flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-gray-500">支払総額（按分後合計）</p>
              <p className="text-xl font-extrabold text-gray-900">¥{totalAmount.toLocaleString()}</p>
            </div>
            <button
              type="button"
              disabled={isSaving || items.length === 0}
              onClick={handleSave}
              className="px-6 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm shadow disabled:opacity-50"
            >
              {isSaving ? '保存中...' : '家計簿に登録する'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
