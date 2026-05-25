'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Loader2, Plus, Trash2, Edit2, Check, X, Shield, Key, Globe, Cpu, Star, Play, CircleCheck, CircleX } from 'lucide-react';

interface ApiConfig {
  id: string;
  name: string;
  api_key: string;
  base_url: string;
  model: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [configs, setConfigs] = useState<ApiConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { success: boolean; latency: number; reply?: string; error?: string }>>({});

  // 新增/编辑表单
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formKey, setFormKey] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formModel, setFormModel] = useState('');
  const [showForm, setShowForm] = useState(false);

  const fetchConfigs = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/configs');
      const data = await res.json();
      setConfigs(data.configs || []);
    } catch (e) {
      console.error('获取配置失败', e);
    }
  }, []);

  useEffect(() => {
    if (authed) fetchConfigs();
  }, [authed, fetchConfigs]);

  const handleLogin = async () => {
    setAuthError('');
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        sessionStorage.setItem('admin_authed', '1');
        setAuthed(true);
      } else {
        setAuthError('密码错误');
      }
    } catch {
      setAuthError('验证失败');
    }
  };

  // 恢复登录状态
  useEffect(() => {
    if (sessionStorage.getItem('admin_authed') === '1') setAuthed(true);
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setFormName('');
    setFormKey('');
    setFormUrl('');
    setFormModel('');
    setShowForm(false);
  };

  const startEdit = (c: ApiConfig) => {
    setEditingId(c.id);
    setFormName(c.name);
    setFormKey(c.api_key);
    setFormUrl(c.base_url);
    setFormModel(c.model);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!formName || !formKey || !formUrl || !formModel) return;
    setLoading(true);
    try {
      if (editingId) {
        await fetch(`/api/admin/configs/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: formName, api_key: formKey, base_url: formUrl, model: formModel }),
        });
      } else {
        await fetch('/api/admin/configs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: formName, apiKey: formKey, baseUrl: formUrl, model: formModel }),
        });
      }
      resetForm();
      fetchConfigs();
    } catch (e) {
      console.error('保存失败', e);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此配置？')) return;
    try {
      await fetch(`/api/admin/configs/${id}`, { method: 'DELETE' });
      fetchConfigs();
    } catch (e) {
      console.error('删除失败', e);
    }
  };

  const handleActivate = async (id: string) => {
    setLoading(true);
    try {
      await fetch(`/api/admin/configs/${id}/activate`, { method: 'PUT' });
      fetchConfigs();
    } catch (e) {
      console.error('切换失败', e);
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    setTestResults((prev) => ({ ...prev, [id]: undefined as any }));
    try {
      const res = await fetch(`/api/admin/configs/${id}/test`, { method: 'POST' });
      const result = await res.json();
      setTestResults((prev) => ({ ...prev, [id]: result }));
    } catch (e: any) {
      setTestResults((prev) => ({ ...prev, [id]: { success: false, latency: 0, error: e.message } }));
    } finally {
      setTestingId(null);
    }
  };

  if (!authed) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800 flex items-center justify-center">
        <Card className="w-96 shadow-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              后台管理
            </CardTitle>
            <CardDescription>请输入管理密码</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>密码</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                placeholder="输入密码"
              />
            </div>
            {authError && <p className="text-sm text-red-500">{authError}</p>}
            <Button onClick={handleLogin} className="w-full">
              登录
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Shield className="h-8 w-8 text-purple-500" />
              API 管理后台
            </h1>
            <p className="text-sm text-gray-500 mt-1">管理大模型 API 配置，点击星标即可切换</p>
          </div>
          <Button onClick={() => { resetForm(); setShowForm(true); }} disabled={showForm && !editingId}>
            <Plus className="mr-2 h-4 w-4" />
            添加配置
          </Button>
        </div>

        {/* 新增/编辑表单 */}
        {showForm && (
          <Card className="mb-6 border-2 border-purple-200 dark:border-purple-800">
            <CardHeader>
              <CardTitle className="text-lg">{editingId ? '编辑配置' : '新增配置'}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>配置名称</Label>
                  <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="如：DeepSeek Pro" />
                </div>
                <div className="space-y-2">
                  <Label>Model</Label>
                  <Input value={formModel} onChange={(e) => setFormModel(e.target.value)} placeholder="如：deepseek-v4-flash" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>API 地址（完整端点）</Label>
                <Input value={formUrl} onChange={(e) => setFormUrl(e.target.value)} placeholder="https://api.deepseek.com/v1/chat/completions" />
              </div>
              <div className="space-y-2">
                <Label>API Key</Label>
                <Input value={formKey} onChange={(e) => setFormKey(e.target.value)} placeholder="sk-..." type="password" />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleSave} disabled={loading}>
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                  保存
                </Button>
                <Button variant="outline" onClick={resetForm}>
                  <X className="mr-2 h-4 w-4" />取消
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* 配置列表 */}
        <div className="space-y-4">
          {configs.length === 0 && (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                <Cpu className="h-12 w-12 mx-auto mb-4 opacity-30" />
                <p>暂无 API 配置</p>
                <p className="text-sm mt-1">点击「添加配置」开始</p>
              </CardContent>
            </Card>
          )}
          {configs.map((c) => (
            <Card key={c.id} className={`transition-all ${c.is_active ? 'border-2 border-purple-500 bg-purple-50/50 dark:bg-purple-900/10' : ''}`}>
              <CardContent className="py-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-lg">{c.name}</span>
                      {c.is_active === 1 && (
                        <Badge className="bg-purple-500">
                          <Star className="mr-1 h-3 w-3" /> 当前使用
                        </Badge>
                      )}
                    </div>
                    <div className="grid gap-1 text-sm text-gray-600 dark:text-gray-400">
                      <div className="flex items-center gap-2">
                        <Globe className="h-3.5 w-3.5" />
                        <span className="font-mono text-xs">{c.base_url}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Cpu className="h-3.5 w-3.5" />
                        <span className="font-mono text-xs">{c.model}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Key className="h-3.5 w-3.5" />
                        <span className="font-mono text-xs">{c.api_key.slice(0, 8)}...{c.api_key.slice(-4)}</span>
                      </div>
                    </div>
                    {/* 测试结果 */}
                    {testResults[c.id] && (
                      <div className={`mt-2 text-xs rounded px-3 py-1.5 ${
                        testResults[c.id].success
                          ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                          : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                      }`}>
                        {testResults[c.id].success ? (
                          <span>连接成功 · {testResults[c.id].latency}ms · 回复: {testResults[c.id].reply}</span>
                        ) : (
                          <span>连接失败 · {testResults[c.id].error}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 ml-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleTest(c.id)}
                      disabled={testingId === c.id}
                    >
                      {testingId === c.id ? (
                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                      ) : testResults[c.id]?.success ? (
                        <CircleCheck className="mr-1 h-3.5 w-3.5 text-green-500" />
                      ) : testResults[c.id] && !testResults[c.id].success ? (
                        <CircleX className="mr-1 h-3.5 w-3.5 text-red-500" />
                      ) : (
                        <Play className="mr-1 h-3.5 w-3.5" />
                      )}
                      测试
                    </Button>
                    {c.is_active !== 1 && (
                      <Button variant="outline" size="sm" onClick={() => handleActivate(c.id)} disabled={loading}>
                        <Star className="mr-1 h-3.5 w-3.5" /> 切换
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => startEdit(c)}>
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(c.id)}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Separator className="my-8" />
        <p className="text-center text-xs text-gray-400">
          切换 API 配置后，新的 LLM 请求将立即使用所选配置
        </p>
      </div>
    </div>
  );
}
