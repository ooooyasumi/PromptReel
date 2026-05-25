import { NextRequest, NextResponse } from 'next/server';
import { getSkills, createSkill } from '@/storage/database/client';

export async function GET() {
  try {
    const skills = getSkills();
    return NextResponse.json({ success: true, skills });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { name, systemPrompt, description, tools } = await request.json();
    if (!name || !systemPrompt) {
      return NextResponse.json({ success: false, error: 'name 和 systemPrompt 不能为空' }, { status: 400 });
    }
    const skill = createSkill(name, systemPrompt, description || '', tools || '[]');
    return NextResponse.json({ success: true, skill });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
