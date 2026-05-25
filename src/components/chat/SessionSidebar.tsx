'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Plus, MessageSquare, Trash2, Edit3, Check, X } from 'lucide-react';

interface SessionInfo {
  id: string;
  title: string;
  script: string;      // JSON
  history_id: string | null;
  skill_id: string | null;
  created_at: string;
  updated_at: string;
}

interface SessionSidebarProps {
  activeSessionId: string | null;
  onSelectSession: (session: SessionInfo) => void;
  onNewSession: () => void;
  onDeleteSession?: (sessionId: string) => void;
  refreshKey?: number;
  historyId?: string | null;
}

export function SessionSidebar({ activeSessionId, onSelectSession, onNewSession, onDeleteSession, refreshKey, historyId }: SessionSidebarProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const loadSessions = async () => {
    if (!historyId) {
      setSessions([]);
      setLoading(false);
      return;
    }
    try {
      const url = `/api/sessions?historyId=${encodeURIComponent(historyId)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) setSessions(data.sessions);
    } catch (err) {
      console.error('加载 sessions 失败:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSessions(); }, [historyId]);

  // Reload when activeSessionId changes (new session created)
  useEffect(() => {
    if (activeSessionId) {
      const exists = sessions.find(s => s.id === activeSessionId);
      if (!exists) loadSessions();
    }
  }, [activeSessionId]);

  // Reload when refreshKey changes (e.g. title auto-generated)
  useEffect(() => {
    if (refreshKey !== undefined && refreshKey > 0) {
      loadSessions();
    }
  }, [refreshKey]);

  const handleNew = async () => {
    if (!historyId) return;
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '新对话', historyId }),
      });
      const data = await res.json();
      if (data.success) {
        setSessions(prev => [data.session, ...prev]);
        onSelectSession(data.session);
      }
    } catch (err) {
      onNewSession();
    }
  };

  const handleRename = async (id: string) => {
    if (!editTitle.trim()) {
      setEditingId(null);
      return;
    }
    try {
      await fetch(`/api/sessions/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: editTitle }),
      });
      setSessions(prev => prev.map(s => s.id === id ? { ...s, title: editTitle } : s));
    } catch (err) {
      console.error('重命名失败:', err);
    }
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
      const updated = sessions.filter(s => s.id !== id);
      setSessions(updated);
      onDeleteSession?.(id);
      // 如果删的是当前活跃的，自动切换到列表第一个
      if (activeSessionId === id && updated.length > 0) {
        onSelectSession(updated[0]);
      }
    } catch (err) {
      console.error('删除失败:', err);
    }
  };

  return (
    <div className="flex flex-col h-full w-64 border-r bg-gray-50/50 dark:bg-gray-900/50">
      {/* Header */}
      <div className="p-3 border-b">
        <Button
          onClick={handleNew}
          variant="outline"
          className="w-full justify-start gap-2"
          size="sm"
        >
          <Plus className="h-4 w-4" />
          新建对话
        </Button>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-2 space-y-1">
          {loading ? (
            <div className="text-center py-8 text-sm text-gray-400">加载中...</div>
          ) : sessions.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-400">
              暂无对话<br />
              <span className="text-xs">点击上方按钮新建</span>
            </div>
          ) : (
            sessions.map(session => (
              <div
                key={session.id}
                className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                  activeSessionId === session.id
                    ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300'
                    : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300'
                }`}
                onClick={() => onSelectSession(session)}
              >
                <MessageSquare className="h-4 w-4 shrink-0" />

                {editingId === session.id ? (
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    <input
                      value={editTitle}
                      onChange={e => setEditTitle(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleRename(session.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="flex-1 min-w-0 text-xs px-1 py-0.5 rounded border bg-white dark:bg-gray-700"
                      autoFocus
                      onClick={e => e.stopPropagation()}
                    />
                    <Check className="h-3 w-3 text-green-500 cursor-pointer" onClick={e => { e.stopPropagation(); handleRename(session.id); }} />
                    <X className="h-3 w-3 text-gray-400 cursor-pointer" onClick={e => { e.stopPropagation(); setEditingId(null); }} />
                  </div>
                ) : (
                  <>
                    <span className="flex-1 text-sm truncate">{session.title}</span>
                    <div className="hidden group-hover:flex items-center gap-0.5">
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          setEditingId(session.id);
                          setEditTitle(session.title);
                        }}
                        className="p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          if (confirm('确定删除此对话？')) handleDelete(session.id);
                        }}
                        className="p-0.5 text-gray-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer: session count */}
      <div className="p-3 border-t text-xs text-gray-400">
        {sessions.length} 个对话
      </div>
    </div>
  );
}
