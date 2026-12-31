import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, Schema } from '@google/genai';

const receiptSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    store_name: { type: Type.STRING, description: '店舗名' },
    receipt_date: { type: Type.STRING, description: 'YYYY-MM-DD形式の日付' },
    discount_amount: { type: Type.INTEGER, description: 'レシート全体の割引合計額（正の整数）' },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item_name: { type: Type.STRING, description: '商品名' },
          raw_price: { type: Type.INTEGER, description: 'レシート印字の単価・小計（整数）' },
          tax_rate: {
            type: Type.STRING,
            enum: ['8', '10', 'included'],
            description: '外税8%なら"8"、外税10%なら"10"、内税・税込表記なら"included"',
          },
          category: {
            type: Type.STRING,
            enum: ['食費', '日用品', '交通費', '趣味・娯楽', '衣服・美容', '医療・健康', 'その他'],
            description: '商品名から推定される家計簿カテゴリ',
          },
        },
        required: ['item_name', 'raw_price', 'tax_rate', 'category'],
      },
    },
  },
  required: ['store_name', 'receipt_date', 'discount_amount', 'items'],
};

export async function POST(req: NextRequest) {
  try {
    // 1. APIキーの存在チェック
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'サーバーに GEMINI_API_KEY が設定されていません' },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const formData = await req.formData();
    const file = formData.get('image') as File | null;
    if (!file) {
      return NextResponse.json({ error: '画像が見つかりません' }, { status: 400 });
    }

    // 2. スマホカメラ対策：MIMEタイプが取れない場合はjpeg扱いにする
    const mimeType = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';

    const bytes = await file.arrayBuffer();
    const base64Image = Buffer.from(bytes).toString('base64');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite', // ← 'gemini-2.5-flash' から変更
      contents: [
        {
          inlineData: {
            mimeType,
            data: base64Image,
          },
        },
        'この日本のレシート画像を解析し、店舗名、日付、全体割引額、および各購入品目をJSONで抽出してください。個別商品の値引き行は対象商品のraw_priceから差し引くか、全体割引に含めてください。',
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: receiptSchema,
        temperature: 0.1,
      },
    });

    const text = response.text;
    if (!text) {
      return NextResponse.json({ error: 'Geminiから空のレスポンスが返りました' }, { status: 500 });
    }

    const parsed = JSON.parse(text);
    return NextResponse.json(parsed);
  } catch (error: unknown) {
    console.error('Receipt parse error:', error);
    // 3. 実際のエラー内容をレスポンスに含めて原因を特定できるようにする
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: 'レシートの解析に失敗しました', detail: message },
      { status: 500 }
    );
  }
}
