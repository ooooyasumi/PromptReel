import { NextRequest, NextResponse } from 'next/server';
import { getSkillById, updateSkill, deleteSkill } from '@/storage/database/client';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const skill = getSkillById(id);
    if (!skill) return NextResponse.json({ success: false, error: 'Skill 不存在' }, { status: 404 });
    return NextResponse.json({ success: true, skill });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const skill = updateSkill(id, body);
    if (!skill) return NextResponse.json({ success: false, error: 'Skill 不存在' }, { status: 404 });
    return NextResponse.json({ success: true, skill });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ok = deleteSkill(id);
    if (!ok) return NextResponse.json({ success: false, error: 'Skill 不存在' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
