import { NextRequest, NextResponse } from 'next/server';
import { Agent, CreateAgentRequest, AgentListResponse } from '@/types/agent';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取所有智能体
export async function GET() {
  try {
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('agents')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('获取智能体列表失败:', error);
      return NextResponse.json(
        { error: '获取智能体列表失败' },
        { status: 500 }
      );
    }

    const agents: Agent[] = data.map((row: any) => ({
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return NextResponse.json({ agents, total: agents.length });
  } catch (error) {
    console.error('获取智能体列表失败:', error);
    return NextResponse.json(
      { error: '获取智能体列表失败' },
      { status: 500 }
    );
  }
}

// 创建智能体
export async function POST(req: NextRequest) {
  try {
    const body: CreateAgentRequest = await req.json();
    const { name, prompt } = body;

    if (!name || !prompt) {
      return NextResponse.json(
        { error: '智能体名称和提示词不能为空' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('agents')
      .insert({
        name,
        prompt,
      })
      .select()
      .single();

    if (error) {
      console.error('创建智能体失败:', error);
      return NextResponse.json(
        { error: '创建智能体失败' },
        { status: 500 }
      );
    }

    const agent: Agent = {
      id: data.id,
      name: data.name,
      prompt: data.prompt,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };

    return NextResponse.json(agent, { status: 201 });
  } catch (error) {
    console.error('创建智能体失败:', error);
    return NextResponse.json(
      { error: '创建智能体失败' },
      { status: 500 }
    );
  }
}
