import type { Metadata } from 'next';
import { Inspector } from 'react-dev-inspector';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '灵感卷轴 - Prompt Reel',
    template: '%s | 灵感卷轴',
  },
  description:
    '灵感卷轴是一款AI驱动的短视频脚本生成工具，帮助创作者快速生成专业的短视频分镜头脚本。',
  keywords: [
    '灵感卷轴',
    'Prompt Reel',
    'AI脚本生成',
    '短视频脚本',
    '视频创作',
    '分镜头脚本',
    'AI视频助手',
    '脚本创作',
    '视频AI',
  ],
  authors: [{ name: '灵感卷轴团队' }],
  generator: '灵感卷轴',
  openGraph: {
    title: '灵感卷轴 Prompt Reel - AI驱动的短视频脚本生成工具',
    description:
      '使用灵感卷轴快速生成专业的短视频脚本，让创意瞬间呈现。',
    siteName: '灵感卷轴',
    locale: 'zh_CN',
    type: 'website',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isDev = process.env.NODE_ENV === 'development';

  return (
    <html lang="en">
      <body className={`antialiased`}>
        {isDev && <Inspector />}
        {children}
      </body>
    </html>
  );
}
