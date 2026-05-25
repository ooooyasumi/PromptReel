'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Settings, ChevronRight, Shield } from 'lucide-react';
import { VersionHistoryDialog } from './VersionHistoryDialog';

export function SettingsDialog() {
  const [open, setOpen] = useState(false);
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="icon" className="rounded-full">
            <Settings className="h-5 w-5" />
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>设置</DialogTitle>
            <DialogDescription>
              配置应用选项
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-1">
            {/* 后台管理 */}
            <div className="flex items-center justify-between py-2 border-b">
              <span className="text-sm font-medium flex items-center gap-2">
                <Shield className="h-4 w-4 text-purple-500" />
                API 管理
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2"
                onClick={() => {
                  setOpen(false);
                  router.push('/admin');
                }}
              >
                进入后台
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>

            {/* 版本信息 */}
            <div className="flex items-center justify-between py-2 border-b">
              <span className="text-sm font-medium">版本</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2"
                onClick={() => {
                  setOpen(false);
                  setVersionDialogOpen(true);
                }}
              >
                v0.7.1
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <VersionHistoryDialog open={versionDialogOpen} onOpenChange={setVersionDialogOpen} />
    </>
  );
}
