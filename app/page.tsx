// import Image from "next/image";

// export default function Home() {
//   return (
//     <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
//       <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
//         <Image
//           className="dark:invert h-5 w-[100px]"
//           src="/next.svg"
//           alt="Next.js logo"
//           width={100}
//           height={20}
//           priority
//         />
//         <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
//           <h1 className="max-w-xs text-3xl font-semibold leading-10 tracking-tight text-black dark:text-zinc-50">
//             To get started, edit the{" "}
//             <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-white/[.08]">
//               page.tsx
//             </code>{" "}
//             file.
//           </h1>
//           <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
//             Looking for a starting point or more instructions? Head over to{" "}
//             <a
//               href="https://vercel.com/templates?framework=next.js&utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//               className="font-medium text-zinc-950 dark:text-zinc-50"
//             >
//               Templates
//             </a>{" "}
//             or the{" "}
//             <a
//               href="https://nextjs.org/learn?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//               className="font-medium text-zinc-950 dark:text-zinc-50"
//             >
//               Learning
//             </a>{" "}
//             center.
//           </p>
//         </div>
//         <div className="flex flex-col gap-4 text-base font-medium sm:flex-row">
//           <a
//             className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] md:w-[158px]"
//             href="https://vercel.com/new?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//             target="_blank"
//             rel="noopener noreferrer"
//           >
//             <Image
//               className="dark:invert h-[14px] w-4"
//               src="/vercel.svg"
//               alt="Vercel logomark"
//               width={16}
//               height={14}
//             />
//             Deploy Now
//           </a>
//           <a
//             className="flex h-12 w-full items-center justify-center rounded-full border border-solid border-black/[.08] px-5 transition-colors hover:border-transparent hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-[#1a1a1a] md:w-[158px]"
//             href="https://nextjs.org/docs?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//             target="_blank"
//             rel="noopener noreferrer"
//           >
//             Documentation
//           </a>
//         </div>
//       </main>
//     </div>
//   );
// }

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import { applyRecurringExpensesForMonth } from '@/lib/applyRecurring';
import { downloadTransactionsCsv } from '@/lib/exportCsv';
import AuthForm from '@/components/AuthForm';
import ReceiptScannerEditor from '@/components/ReceiptScannerEditor';
import CsvImporter from '@/components/CsvImporter';
import ManualEntryModal from '@/components/ManualEntryModal';
import RecurringManagerModal from '@/components/RecurringManagerModal';
import TransactionEditModal, { EditableTransaction } from '@/components/TransactionEditModal';

type TabType = 'home' | 'receipt' | 'csv';

const CATEGORY_COLORS: Record<string, string> = {
  '食費': 'bg-orange-500',
  '日用品': 'bg-emerald-500',
  '交通費': 'bg-blue-500',
  '趣味・娯楽': 'bg-purple-500',
  '衣服・美容': 'bg-pink-500',
  '医療・健康': 'bg-teal-500',
  'その他': 'bg-gray-400',
};

export default function HouseholdAppPage() {
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [transactions, setTransactions] = useState<EditableTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null);

  useEffect(() => {
    const checkUser = async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      setIsLoggedIn(!!session);
      setIsAuthChecking(false);
    };
    checkUser();
  }, []);

  const fetchTransactions = useCallback(async () => {
    setIsLoading(true);
    try {
      await applyRecurringExpensesForMonth(selectedMonth);
    } catch (e) {
      console.error('固定費反映エラー:', e);
    }

    const supabase = createClient();
    const startDate = `${selectedMonth}-01`;
    const [year, month] = selectedMonth.split('-').map(Number);
    // タイムゾーンずれを防ぐため、文字列計算で確実に「翌月1日」を作る
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextMonthDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

    const { data, error } = await supabase
      .from('transactions')
      .select('id, date, store_name, item_name, category, final_amount, source')
      .gte('date', startDate)
      .lt('date', nextMonthDate)
      .order('date', { ascending: false });

    if (error) {
      console.error('明細取得エラー:', error.message);
    } else if (data) {
      setTransactions(data as EditableTransaction[]);
    }
    setIsLoading(false);
  }, [selectedMonth]);

  // const fetchTransactions = useCallback(async () => {
  //   setIsLoading(true);
  //   await applyRecurringExpensesForMonth(selectedMonth);

  //   const supabase = createClient();
  //   const startDate = `${selectedMonth}-01`;
  //   const [year, month] = selectedMonth.split('-').map(Number);
  //   const nextMonthDate = new Date(year, month, 1).toISOString().slice(0, 10);

  //   const { data, error } = await supabase
  //     .from('transactions')
  //     .select('id, date, store_name, item_name, category, final_amount, source')
  //     .gte('date', startDate)
  //     .lt('date', nextMonthDate)
  //     .order('date', { ascending: false })
  //     .order('created_at', { ascending: false });

  //   if (!error && data) {
  //     setTransactions(data as EditableTransaction[]);
  //   }
  //   setIsLoading(false);
  // }, [selectedMonth]);

  useEffect(() => {
    if (isLoggedIn && activeTab === 'home') {
      fetchTransactions();
    }
  }, [isLoggedIn, activeTab, fetchTransactions]);

  const handleExportCsv = async (exportAll = false) => {
    setIsExporting(true);
    try {
      await downloadTransactionsCsv(exportAll ? undefined : selectedMonth);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'CSV出力に失敗しました');
    } finally {
      setIsExporting(false);
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setIsLoggedIn(false);
    setTransactions([]);
  };

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-sm text-gray-400">
        読み込み中...
      </div>
    );
  }

  if (!isLoggedIn) {
    return <AuthForm onAuthenticated={() => setIsLoggedIn(true)} />;
  }

  const totalExpense = transactions.reduce((sum, t) => sum + t.final_amount, 0);
  const categorySummary = Object.entries(
    transactions.reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + t.final_amount;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  const handleCompleted = () => {
    setActiveTab('home');
    fetchTransactions();
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 pb-24">
      {activeTab === 'home' && (
        <main className="mx-auto max-w-md p-4 space-y-4">
          <header className="flex items-center justify-between pt-2 gap-2">
            <h1 className="text-lg font-extrabold text-gray-800">スマート家計簿</h1>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsRecurringModalOpen(true)}
                className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-700 shadow-sm"
              >
                🔄 固定費
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs font-medium shadow-sm"
              />
              <button
                type="button"
                onClick={handleLogout}
                title="ログアウト"
                className="rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-400"
              >
                退出
              </button>
            </div>
          </header>

          <section className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 p-5 text-white shadow-md">
            <p className="text-xs opacity-85">{selectedMonth} の支出合計</p>
            <p className="text-3xl font-extrabold mt-1">¥{totalExpense.toLocaleString()}</p>
            <p className="text-xs opacity-80 mt-2">登録明細数: {transactions.length}件</p>
          </section>

          <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
            <h2 className="text-sm font-bold text-gray-700">費目別の割合</h2>
            {isLoading ? (
              <p className="text-xs text-gray-400 py-4 text-center">読み込み中...</p>
            ) : categorySummary.length === 0 ? (
              <p className="text-xs text-gray-400 py-4 text-center">この月のデータはまだありません</p>
            ) : (
              <div className="space-y-2.5">
                {categorySummary.map(([cat, amount]) => {
                  const percent = totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-gray-700">{cat}</span>
                        <span className="font-bold text-gray-900">
                          ¥{amount.toLocaleString()} ({percent}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${CATEGORY_COLORS[cat] || 'bg-gray-400'}`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-gray-700">明細履歴</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isExporting || transactions.length === 0}
                  onClick={() => handleExportCsv(false)}
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-600 shadow-sm disabled:opacity-40"
                >
                  📥 当月CSV
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportCsv(true)}
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-600 shadow-sm disabled:opacity-40"
                >
                  全期間CSV
                </button>
              </div>
            </div>

            {transactions.map((t) => (
              <div
                key={t.id}
                onClick={() => setEditingTx(t)}
                className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 flex items-center justify-between gap-2 cursor-pointer active:bg-gray-50 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                    <span>{t.date}</span>
                    <span>•</span>
                    <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-medium">
                      {t.category}
                    </span>
                    {t.source === 'receipt' && <span className="text-blue-500">📷</span>}
                    {t.source === 'csv' && <span className="text-emerald-600">📄</span>}
                  </div>
                  <p className="text-sm font-bold text-gray-800 truncate mt-0.5">{t.item_name}</p>
                  {t.item_name !== t.store_name && (
                    <p className="text-[11px] text-gray-400 truncate">{t.store_name}</p>
                  )}
                </div>
                <p className="text-sm font-extrabold text-gray-900 shrink-0">
                  ¥{t.final_amount.toLocaleString()}
                </p>
              </div>
            ))}
          </section>

          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="fixed bottom-20 right-4 z-30 flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-3 text-white font-bold text-sm shadow-lg active:scale-95 transition"
          >
            <span className="text-lg leading-none">＋</span>
            <span>手入力</span>
          </button>
        </main>
      )}

      {activeTab === 'receipt' && <ReceiptScannerEditor onSaved={handleCompleted} />}
      {activeTab === 'csv' && <CsvImporter onImported={handleCompleted} />}

      {isManualModalOpen && (
        <ManualEntryModal onClose={() => setIsManualModalOpen(false)} onAdded={fetchTransactions} />
      )}
      {isRecurringModalOpen && (
        <RecurringManagerModal onClose={() => setIsRecurringModalOpen(false)} onUpdated={fetchTransactions} />
      )}
      {editingTx && (
        <TransactionEditModal transaction={editingTx} onClose={() => setEditingTx(null)} onUpdated={fetchTransactions} />
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 pb-safe">
        <div className="mx-auto max-w-md grid grid-cols-3 h-16">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold ${
              activeTab === 'home' ? 'text-blue-600' : 'text-gray-400'
            }`}
          >
            <span className="text-lg">📊</span>
            <span>ホーム</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('receipt')}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold ${
              activeTab === 'receipt' ? 'text-blue-600' : 'text-gray-400'
            }`}
          >
            <span className="text-lg">📷</span>
            <span>レシート</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('csv')}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold ${
              activeTab === 'csv' ? 'text-blue-600' : 'text-gray-400'
            }`}
          >
            <span className="text-lg">📄</span>
            <span>CSV取込</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
