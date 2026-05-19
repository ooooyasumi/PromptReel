import { NextRequest, NextResponse } from 'next/server';
import { Agent, UpdateAgentRequest } from '@/types/agent';
import { getAgentById, updateAgent, deleteAgent } from '@/storage/database/client';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const row = getAgentById(id);
    if (!row) {
      return NextResponse.json({ error: '智能体不存在' }, { status: 404 });
    }
    const agent: Agent = {
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    return NextResponse.json(agent);
  } catch (error) {
    console.error('获取智能体失败:', error);
    return NextResponse.json({ error: '获取智能体失败' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body: UpdateAgentRequest = await req.json();
    const { name, prompt } = body;
    if (!name && !prompt) {
      return NextResponse.json({ error: '至少需要提供名称或提示词' }, { status: 400 });
    }
    const row = updateAgent(id, { name, prompt });
    if (!row) {
      return NextResponse.json({ error: '智能体不存在' }, { status: 404 });
    }
    const agent: Agent = {
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    return NextResponse.json(agent);
  } catch (error) {
    console.error('更新智能体失败:', error);
    return NextResponse.json({ error: '更新智能体失败' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const success = deleteAgent(id);
    if (!success) {
      return NextResponse.json({ error: '智能体不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除智能体失败:', error);
    return NextResponse.json({ error: '删除智能体失败' }, { status: 500 });
  }
}
