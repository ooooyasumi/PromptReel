import { NextRequest, NextResponse } from 'next/server';
import { Agent, UpdateAgentRequest } from '@/types/agent';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取单个智能体
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('agents')
      .select('*')
      .eq('id', params.id)
      .single();

    if (error) {
      console.error('获取智能体失败:', error);
      return NextResponse.json(
        { error: '智能体不存在' },
        { status: 404 }
      );
    }

    const agent: Agent = {
      id: data.id,
      name: data.name,
      prompt: data.prompt,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };

    return NextResponse.json(agent);
  } catch (error) {
    console.error('获取智能体失败:', error);
    return NextResponse.json(
      { error: '获取智能体失败' },
      { status: 500 }
    );
  }
}

// 更新智能体
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params;
    const body: UpdateAgentRequest = await req.json();
    const { name, prompt } = body;

    if (!name && !prompt) {
      return NextResponse.json(
        { error: '至少需要提供名称或提示词' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const updateData: any = {};
    if (name) updateData.name = name;
    if (prompt) updateData.prompt = prompt;

    const { data, error } = await client
      .from('agents')
      .update(updateData)
      .eq('id', params.id)
      .select()
      .single();

    if (error) {
      console.error('更新智能体失败:', error);
      return NextResponse.json(
        { error: '更新智能体失败' },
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

    return NextResponse.json(agent);
  } catch (error) {
    console.error('更新智能体失败:', error);
    return NextResponse.json(
      { error: '更新智能体失败' },
      { status: 500 }
    );
  }
}

// 删除智能体
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params;
    const client = getSupabaseClient();

    const { error } = await client
      .from('agents')
      .delete()
      .eq('id', params.id);

    if (error) {
      console.error('删除智能体失败:', error);
      return NextResponse.json(
        { error: '删除智能体失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除智能体失败:', error);
    return NextResponse.json(
      { error: '删除智能体失败' },
      { status: 500 }
    );
  }
}
