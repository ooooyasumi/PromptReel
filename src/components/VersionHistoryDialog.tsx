'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';

interface VersionHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const versions = [
  {
    version: 'v0.6.0',
    date: '2026-03-09',
    description: '实现了基础功能，确定项目名等',
    features: [
      '实现AI智能生成短视频脚本功能',
      '添加多风格智能体系统',
      '实现AI创作助手对话功能',
      '支持拟人化角色设定',
      '自动分镜头脚本生成',
      '中英文视频生成提示词自动生成',
      '历史记录管理功能',
      '9:16竖屏格式支持',
      '确定项目中文名为"灵感卷轴"',
      '确定项目英文名为"Prompt Reel"',
    ],
  },
];

export function VersionHistoryDialog({ open, onOpenChange }: VersionHistoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>版本历史</DialogTitle>
          <DialogDescription>
            查看项目的更新历史
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-[60vh] pr-4">
          <div className="space-y-4 pt-4">
            {versions.map((v, index) => (
              <Card key={v.version} className="border-l-4 border-l-primary">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{v.version}</CardTitle>
                    <Badge variant="outline">{format(new Date(v.date), 'yyyy-MM-dd', { locale: zhCN })}</Badge>
                  </div>
                  <CardDescription>{v.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {v.features.map((feature, fIndex) => (
                      <li key={fIndex} className="flex items-start">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary mt-2 mr-3 flex-shrink-0" />
                        <span className="text-sm text-gray-700 dark:text-gray-300">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
