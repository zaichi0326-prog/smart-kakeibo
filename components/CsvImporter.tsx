'use client';

import React, { useState, useMemo } from 'react';
import { importCsvTransactions, CsvRowInput } from '@/app/actions/importCsv';

const CATEGORIES = [
  '食費',
  '日用品',
  '交通費',
  '趣味・娯楽',
  '衣服・美容',
  '医療・健康',
  'その他',
] as const;

function guessCategory(storeName: string): string {
  const s = storeName.toLowerCase();
  if (/スーパー|イオン|ライフ|西友|業務スーパー|セブン|ローソン|ファミマ|マック|カフェ|食/.test(s)) return '食費';
  if (/ドラッグ|マツキヨ|ウエルシア|スギ薬局|ダイソー|セリア|ニトリ|無印/.test(s)) return '日用品';
  if (/jr|鉄道|suica|pasmo|icoca|タクシー|etc|エネオス|出光|ガソリン/.test(s)) return '交通費';
  if (/amazon|楽天|netflix|spotify|映画|書店|ゲーム/.test(s)) return '趣味・娯楽';
  if (/ユニクロ|gu|zara|美容|コスメ/.test(s)) return '衣服・美容';
  if (/病院|クリニック|薬局|歯科/.test(s)) return '医療・健康';
  return 'その他';
}

function normalizeDate(raw: string): string | null {
  const cleaned = raw.trim().replace(/[年月]/g, '-').replace(/日/g, '').replace(/\//g, '-');
  const match = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const [, y, m, d] = match;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function normalizeAmount(raw: string): number | null {
  const cleaned = raw.replace(/[,¥￥円\s"]/g, '');
  if (!cleaned || !/^-?\d+$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 10);
  return num > 0 ? num : null;
}

function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  for (const line of lines) {
    if (!line.trim()) continue;
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    cols.push(current.trim());
    rows.push(cols);
  }
  return rows;
}

interface PreviewRow extends CsvRowInput {
  id: string;
  selected: boolean;
}

export default function CsvImporter({ onImported }: { onImported?: () => void }) {
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [dateCol, setDateCol] = useState<number>(0);
  const [storeCol, setStoreCol] = useState<number>(1);
  const [amountCol, setAmountCol] = useState<number>(2);

  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isClassifying, setIsClassifying] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);

    try {
      const buffer = await file.arrayBuffer();
      let text = '';
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      } catch {
        text = new TextDecoder('shift-jis').decode(buffer);
      }

      const parsed = parseCsvText(text);
      if (parsed.length === 0) {
        setStatusMsg({ type: 'error', text: 'CSVデータが空です。' });
        return;
      }

      setRawRows(parsed);
      const header = parsed[0];
      let dIdx = header.findIndex((h) => /日|date/i.test(h));
      let sIdx = header.findIndex((h) => /店|摘要|内容|利用先|加盟店|merchant/i.test(h));
      let aIdx = header.findIndex((h) => /金額|支払|利用額|出金|amount/i.test(h));

      dIdx = dIdx >= 0 ? dIdx : 0;
      sIdx = sIdx >= 0 ? sIdx : Math.min(1, header.length - 1);
      aIdx = aIdx >= 0 ? aIdx : Math.min(2, header.length - 1);

      setDateCol(dIdx);
      setStoreCol(sIdx);
      setAmountCol(aIdx);
      buildPreview(parsed, true, dIdx, sIdx, aIdx);
    } catch {
      setStatusMsg({ type: 'error', text: 'CSVファイルの読み込みに失敗しました。' });
    } finally {
      e.target.value = '';
    }
  };

  const buildPreview = (
    rows: string[][],
    skipHeader: boolean,
    dCol: number,
    sCol: number,
    aCol: number
  ) => {
    const dataRows = skipHeader ? rows.slice(1) : rows;
    const mapped = dataRows
      .map((cols, idx) => {
        const date = normalizeDate(cols[dCol] || '');
        const store_name = (cols[sCol] || '').trim();
        const amount = normalizeAmount(cols[aCol] || '');
        if (!date || !store_name || amount === null) return null;

        return {
          id: `csv-${idx}`,
          date,
          store_name,
          amount,
          category: guessCategory(store_name),
          selected: true,
        };
      })
      .filter((item): item is PreviewRow => item !== null);

    setPreviewRows(mapped);
  };

  const handleMappingChange = (
    nextHeader: boolean,
    nextDate: number,
    nextStore: number,
    nextAmount: number
  ) => {
    setHasHeader(nextHeader);
    setDateCol(nextDate);
    setStoreCol(nextStore);
    setAmountCol(nextAmount);
    buildPreview(rawRows, nextHeader, nextDate, nextStore, nextAmount);
  };

  const handleAiClassify = async () => {
    const targetNames = Array.from(
      new Set(
        previewRows
          .filter((row) => row.selected && row.category === 'その他')
          .map((row) => row.store_name)
      )
    );

    if (targetNames.length === 0) {
      setStatusMsg({ type: 'success', text: '「その他」に分類されている明細はありません。' });
      return;
    }

    setIsClassifying(true);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/classify-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeNames: targetNames }),
      });

      if (!res.ok) throw new Error('AI分類エラー');

      const data = await res.json();
      const categoryMap = new Map<string, string>();
      for (const item of data.results || []) {
        if (item.store_name && item.category) {
          categoryMap.set(item.store_name.trim(), item.category);
        }
      }

      let updatedCount = 0;
      setPreviewRows((prev) =>
        prev.map((row) => {
          if (row.category !== 'その他') return row;
          const matched = categoryMap.get(row.store_name.trim());
          if (matched && matched !== 'その他') {
            updatedCount++;
            return { ...row, category: matched };
          }
          return row;
        })
      );

      setStatusMsg({
        type: 'success',
        text: `AIが${updatedCount}件の明細カテゴリを自動判定しました。`,
      });
    } catch (err: unknown) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'AI分類中にエラーが発生しました。',
      });
    } finally {
      setIsClassifying(false);
    }
  };

  const selectedCount = useMemo(() => previewRows.filter((r) => r.selected).length, [previewRows]);

  const handleImport = async () => {
    const targets = previewRows
      .filter((r) => r.selected)
      .map(({ date, store_name, amount, category }) => ({ date, store_name, amount, category }));

    if (targets.length === 0) return;

    setIsImporting(true);
    setStatusMsg(null);

    try {
      const result = await importCsvTransactions(targets);
      setStatusMsg({
        type: 'success',
        text: `${targets.length}件中、新規の${result.insertedCount}件を登録しました（重複明細は自動スキップ）。`,
      });
      setRawRows([]);
      setPreviewRows([]);
      onImported?.();
    } catch (err: unknown) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : '取り込み処理中にエラーが発生しました。',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const columnOptions =
    rawRows[0]?.map((col, idx) => ({
      index: idx,
      label: hasHeader ? `${idx + 1}列目: ${col}` : `${idx + 1}列目 (${col})`,
    })) || [];

  return (
    <div className="mx-auto max-w-md bg-gray-50 min-h-screen p-4 pb-32 space-y-4">
      <h2 className="text-lg font-bold text-gray-800">明細CSVの取り込み</h2>

      {statusMsg && (
        <div
          className={`rounded-xl p-3 text-sm border ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <label className="block w-full rounded-2xl border-2 border-dashed border-blue-300 bg-white p-6 text-center cursor-pointer active:bg-blue-50 transition">
        <span className="block text-2xl mb-1">📄</span>
        <span className="block text-sm font-bold text-blue-600">CSVファイルを選択する</span>
        <span className="block text-xs text-gray-400 mt-1">UTF-8 / Shift-JIS 自動対応</span>
        <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
      </label>

      {rawRows.length > 0 && (
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-700">列の割り当て設定</h3>
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <input
                type="checkbox"
                checked={hasHeader}
                onChange={(e) => handleMappingChange(e.target.checked, dateCol, storeCol, amountCol)}
                className="rounded"
              />
              1行目をヘッダーとして除外
            </label>
          </div>
          <div className="grid grid-cols-1 gap-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500 w-20 shrink-0">利用日</span>
              <select
                value={dateCol}
                onChange={(e) => handleMappingChange(hasHeader, Number(e.target.value), storeCol, amountCol)}
                className="flex-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5"
              >
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500 w-20 shrink-0">店名・摘要</span>
              <select
                value={storeCol}
                onChange={(e) => handleMappingChange(hasHeader, dateCol, Number(e.target.value), amountCol)}
                className="flex-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5"
              >
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500 w-20 shrink-0">支払金額</span>
              <select
                value={amountCol}
                onChange={(e) => handleMappingChange(hasHeader, dateCol, storeCol, Number(e.target.value))}
                className="flex-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5"
              >
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      )}

      {previewRows.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1 gap-2">
            <h3 className="text-sm font-bold text-gray-700">
              抽出された明細（{selectedCount} / {previewRows.length}件）
            </h3>
            <button
              type="button"
              disabled={isClassifying}
              onClick={handleAiClassify}
              className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-bold text-indigo-700 active:bg-indigo-100 disabled:opacity-50"
            >
              {isClassifying ? 'AI判定中...' : '✨ 「その他」をAI分類'}
            </button>
          </div>

          {previewRows.map((row) => (
            <div
              key={row.id}
              className={`bg-white rounded-xl p-3 border transition flex items-start gap-2.5 ${
                row.selected ? 'border-gray-200' : 'border-gray-100 opacity-50'
              }`}
            >
              <input
                type="checkbox"
                checked={row.selected}
                onChange={(e) =>
                  setPreviewRows((prev) =>
                    prev.map((item) => (item.id === row.id ? { ...item, selected: e.target.checked } : item))
                  )
                }
                className="mt-1 rounded"
              />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between text-xs text-gray-400">
                  <span>{row.date}</span>
                  <span className="font-bold text-gray-800 text-sm">¥{row.amount.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p className="text-xs font-medium text-gray-700 truncate">{row.store_name}</p>
                  <select
                    value={row.category}
                    onChange={(e) =>
                      setPreviewRows((prev) =>
                        prev.map((item) => (item.id === row.id ? { ...item, category: e.target.value } : item))
                      )
                    }
                    className="shrink-0 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-700"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {previewRows.length > 0 && (
        <div className="fixed bottom-16 left-0 right-0 z-30 bg-white border-t border-gray-200 p-4 shadow-lg">
          <div className="mx-auto max-w-md flex items-center justify-between">
            <span className="text-sm text-gray-600">
              選択中: <strong className="text-gray-900">{selectedCount}件</strong>
            </span>
            <button
              type="button"
              disabled={isImporting || selectedCount === 0}
              onClick={handleImport}
              className="px-6 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm shadow disabled:opacity-50"
            >
              {isImporting ? '取り込み中...' : '一括登録する'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
