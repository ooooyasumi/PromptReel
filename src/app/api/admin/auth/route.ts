import { NextRequest, NextResponse } from 'next/server';

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    if (password === ADMIN_PASSWORD) {
      return NextResponse.json({ success: true, token: 'admin-session' });
    }
    return NextResponse.json({ error: '密码错误' }, { status: 401 });
  } catch {
    return NextResponse.json({ error: '请求无效' }, { status: 400 });
  }
}
