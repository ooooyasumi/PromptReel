import { NextRequest, NextResponse } from 'next/server';
import { getMemories, searchMemories, createMemory, upsertMemory } from '@/storage/database/client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('search');
    const category = searchParams.get('category');

    if (query) {
      const results = searchMemories(query);
      return NextResponse.json({ success: true, memories: results });
    }

    const memories = getMemories(category || undefined);
    return NextResponse.json({ success: true, memories });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { key, value, category, importance, upsert } = await request.json();
    if (!key || !value) {
      return NextResponse.json({ success: false, error: 'key 和 value 不能为空' }, { status: 400 });
    }

    if (upsert) {
      const memory = upsertMemory(key, value, category || 'general', importance || 5);
      return NextResponse.json({ success: true, memory });
    }

    const memory = createMemory(key, value, category || 'general', importance || 5);
    return NextResponse.json({ success: true, memory });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
