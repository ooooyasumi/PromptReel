import { redirect } from 'next/navigation';

export default function Home() {
  // 直接重定向到生成脚本页面
  redirect('/generate-script');
}
