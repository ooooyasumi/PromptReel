import { NextRequest, NextResponse } from 'next/server';
import { Agent, CreateAgentRequest } from '@/types/agent';
import { getAgents, createAgent } from '@/storage/database/client';

export async function GET() {
  try {
    const rows = getAgents();
    const agents: Agent[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
    return NextResponse.json({ agents, total: agents.length });
  } catch (error) {
    console.error('获取智能体列表失败:', error);
    return NextResponse.json({ error: '获取智能体列表失败' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: CreateAgentRequest = await req.json();
    const { name, prompt } = body;
    if (!name || !prompt) {
      return NextResponse.json({ error: '智能体名称和提示词不能为空' }, { status: 400 });
    }
    const row = createAgent(name, prompt);
    const agent: Agent = {
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    return NextResponse.json(agent, { status: 201 });
  } catch (error) {
    console.error('创建智能体失败:', error);
    return NextResponse.json({ error: '创建智能体失败' }, { status: 500 });
  }
}
