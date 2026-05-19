'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Settings, ChevronRight } from 'lucide-react';
import { VersionHistoryDialog } from './VersionHistoryDialog';

export function SettingsDialog() {
  const [open, setOpen] = useState(false);
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);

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
          <div className="py-4">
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
                v0.7.0
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>

            {/* 其他设置项可以在这里添加 */}
          </div>
        </DialogContent>
      </Dialog>

      <VersionHistoryDialog open={versionDialogOpen} onOpenChange={setVersionDialogOpen} />
    </>
  );
}
