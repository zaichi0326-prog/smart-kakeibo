import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, Schema } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const CATEGORIES = [
  '食費',
  '日用品',
  '交通費',
  '趣味・娯楽',
  '衣服・美容',
  '医療・健康',
  'その他',
] as const;

const classifySchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      store_name: { type: Type.STRING },
      category: { type: Type.STRING, enum: [...CATEGORIES] },
    },
    required: ['store_name', 'category'],
  },
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const storeNames: string[] = Array.isArray(body.storeNames) ? body.storeNames : [];

    if (storeNames.length === 0) {
      return NextResponse.json({ results: [] });
    }

    const uniqueNames = Array.from(
      new Set(storeNames.map((s) => s.trim()).filter(Boolean))
    ).slice(0, 100);

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite', // ← 'gemini-2.5-flash' から変更
      contents: [
        '以下の日本のクレジットカード・銀行明細の「利用店名・摘要」リストを、それぞれ最も適切な家計簿カテゴリに分類してください。判定が難しいものは「その他」にしてください。',
        JSON.stringify(uniqueNames),
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: classifySchema,
        temperature: 0.1,
      },
    });

    const results = JSON.parse(response.text || '[]');
    return NextResponse.json({ results });
  } catch (error) {
    console.error('CSV classify error:', error);
    return NextResponse.json({ error: 'AIによる費目分類に失敗しました' }, { status: 500 });
  }
}
