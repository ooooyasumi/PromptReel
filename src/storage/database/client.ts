/**
 * SQLite 数据库客户端
 * 使用 better-sqlite3 提供同步数据库访问
 */
import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'promptreel.db');

let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (!db) {
    // 确保目录存在
    const dir = path.dirname(DB_PATH);
    const fs = require('fs');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
    // 启动时从 DB 恢复激活的 API 配置到环境变量
    const active = db.prepare('SELECT * FROM api_configs WHERE is_active = 1 LIMIT 1').get() as any;
    if (active) {
      process.env.DEEPSEEK_API_KEY = active.api_key;
      process.env.DEEPSEEK_BASE_URL = active.base_url;
      process.env.DEEPSEEK_MODEL = active.model;
    }
  }
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      prompt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS script_history (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      theme TEXT NOT NULL,
      script TEXT NOT NULL,
      chat_messages TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_script_history_updated_at ON script_history(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_script_history_created_at ON script_history(created_at);

    CREATE TABLE IF NOT EXISTS script_snapshots (
      id TEXT PRIMARY KEY,
      history_id TEXT NOT NULL,
      script TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (history_id) REFERENCES script_history(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_history_id ON script_snapshots(history_id);
    CREATE INDEX IF NOT EXISTS idx_snapshots_created_at ON script_snapshots(created_at DESC);

    CREATE TABLE IF NOT EXISTS version_snapshots (
      id TEXT PRIMARY KEY,
      history_id TEXT NOT NULL,
      version_number INTEGER NOT NULL,
      change_summary TEXT NOT NULL,
      word_count_diff INTEGER NOT NULL DEFAULT 0,
      scene_count_diff INTEGER NOT NULL DEFAULT 0,
      total_words INTEGER NOT NULL DEFAULT 0,
      total_scenes INTEGER NOT NULL DEFAULT 0,
      script TEXT NOT NULL,
      chat_messages TEXT DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      parent_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (history_id) REFERENCES script_history(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES version_snapshots(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_version_snapshots_history_id ON version_snapshots(history_id);
    CREATE INDEX IF NOT EXISTS idx_version_snapshots_version_number ON version_snapshots(version_number DESC);
    CREATE INDEX IF NOT EXISTS idx_version_snapshots_is_active ON version_snapshots(is_active);

    CREATE TABLE IF NOT EXISTS health_check (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS api_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      api_key TEXT NOT NULL,
      base_url TEXT NOT NULL,
      model TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Sessions: 对话会话，归属于某个 project (script_history)
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      script TEXT NOT NULL DEFAULT '{"scenes":[],"totalDuration":0}',
      history_id TEXT,
      skill_id TEXT,
      summary TEXT,  -- 上下文压缩摘要
      summarized_message_ids TEXT DEFAULT '[]',  -- 已压缩的消息 ID 列表 JSON
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (history_id) REFERENCES script_history(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_updated_at ON sessions(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_history_id ON sessions(history_id);

    -- Messages: session 内的对话消息
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system', 'tool')),
      content TEXT NOT NULL DEFAULT '',
      thinking TEXT,
      tool_calls TEXT,
      tool_results TEXT,
      token_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id);
    CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(session_id, created_at);

    -- Memories: 跨 session 持久化记忆
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      value TEXT NOT NULL,
      category TEXT DEFAULT 'general' CHECK(category IN ('style', 'rule', 'preference', 'fact', 'general')),
      importance INTEGER DEFAULT 5,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_memories_key ON memories(key);
    CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(category);

    -- Skills: 可加载的提示词模板（进化自 agents）
    CREATE TABLE IF NOT EXISTS skills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      system_prompt TEXT NOT NULL,
      tools TEXT DEFAULT '[]',
      constraints TEXT,
      examples TEXT,
      icon TEXT DEFAULT 'sparkles',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate: add history_id column to sessions if not exists
  try {
    db.exec('ALTER TABLE sessions ADD COLUMN history_id TEXT REFERENCES script_history(id) ON DELETE CASCADE');
  } catch { /* column already exists */ }
  try {
    db.exec('CREATE INDEX IF NOT EXISTS idx_sessions_history_id ON sessions(history_id)');
  } catch { /* index may already exist */ }

  // Migrate agents to skills if skills table is empty
  const skillCount = (db.prepare('SELECT COUNT(*) as c FROM skills').get() as any).c;
  if (skillCount === 0) {
    const agents = db.prepare('SELECT * FROM agents').all() as any[];
    if (agents.length > 0) {
      const insert = db.prepare('INSERT INTO skills (id, name, description, system_prompt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
      for (const agent of agents) {
        insert.run(agent.id, agent.name, '', agent.prompt, agent.created_at, agent.updated_at);
      }
    }
  }
}

function generateId(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

// ============================================================================
// Agents
// ============================================================================

export interface AgentRow {
  id: string;
  name: string;
  prompt: string;
  created_at: string;
  updated_at: string;
}

export function getAgents(): AgentRow[] {
  return getDb().prepare('SELECT * FROM agents ORDER BY created_at DESC').all() as AgentRow[];
}

export function getAgentById(id: string): AgentRow | undefined {
  return getDb().prepare('SELECT * FROM agents WHERE id = ?').get(id) as AgentRow | undefined;
}

export function createAgent(name: string, prompt: string): AgentRow {
  const id = generateId();
  const ts = now();
  getDb().prepare('INSERT INTO agents (id, name, prompt, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, name, prompt, ts, ts);
  return getAgentById(id)!;
}

export function updateAgent(id: string, data: { name?: string; prompt?: string }): AgentRow | undefined {
  const sets: string[] = [];
  const vals: any[] = [];
  if (data.name !== undefined) { sets.push('name = ?'); vals.push(data.name); }
  if (data.prompt !== undefined) { sets.push('prompt = ?'); vals.push(data.prompt); }
  if (sets.length === 0) return getAgentById(id);
  sets.push("updated_at = ?"); vals.push(now());
  vals.push(id);
  getDb().prepare(`UPDATE agents SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  return getAgentById(id);
}

export function deleteAgent(id: string): boolean {
  const result = getDb().prepare('DELETE FROM agents WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============================================================================
// Script History
// ============================================================================

export interface ScriptHistoryRow {
  id: string;
  title: string;
  theme: string;
  script: string;       // JSON
  chat_messages: string | null;  // JSON
  created_at: string;
  updated_at: string;
}

export function getHistories(): ScriptHistoryRow[] {
  return getDb().prepare('SELECT * FROM script_history ORDER BY updated_at DESC').all() as ScriptHistoryRow[];
}

export function getHistoryById(id: string): ScriptHistoryRow | undefined {
  return getDb().prepare('SELECT * FROM script_history WHERE id = ?').get(id) as ScriptHistoryRow | undefined;
}

export function createHistory(title: string, theme: string, script: string, chatMessages?: string): ScriptHistoryRow {
  const id = generateId();
  const ts = now();
  getDb().prepare('INSERT INTO script_history (id, title, theme, script, chat_messages, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, title, theme, script, chatMessages || null, ts, ts);
  return getHistoryById(id)!;
}

export function updateHistory(id: string, data: { title?: string; theme?: string; script?: string; chat_messages?: string | null }): ScriptHistoryRow | undefined {
  const sets: string[] = [];
  const vals: any[] = [];
  if (data.title !== undefined) { sets.push('title = ?'); vals.push(data.title); }
  if (data.theme !== undefined) { sets.push('theme = ?'); vals.push(data.theme); }
  if (data.script !== undefined) { sets.push('script = ?'); vals.push(data.script); }
  if (data.chat_messages !== undefined) { sets.push('chat_messages = ?'); vals.push(data.chat_messages); }
  if (sets.length === 0) return getHistoryById(id);
  sets.push("updated_at = ?"); vals.push(now());
  vals.push(id);
  getDb().prepare(`UPDATE script_history SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  return getHistoryById(id);
}

export function deleteHistory(id: string): boolean {
  const result = getDb().prepare('DELETE FROM script_history WHERE id = ?').run(id);
  return result.changes > 0;
}

export function findHistoryByTitle(title: string): ScriptHistoryRow | undefined {
  return getDb().prepare('SELECT * FROM script_history WHERE title = ? LIMIT 1').get(title) as ScriptHistoryRow | undefined;
}

// ============================================================================
// Snapshots
// ============================================================================

export interface SnapshotRow {
  id: string;
  history_id: string;
  script: string;       // JSON
  description: string | null;
  created_at: string;
}

export function getSnapshots(historyId: string): SnapshotRow[] {
  return getDb().prepare('SELECT * FROM script_snapshots WHERE history_id = ? ORDER BY created_at DESC LIMIT 50').all(historyId) as SnapshotRow[];
}

export function getSnapshotById(id: string): SnapshotRow | undefined {
  return getDb().prepare('SELECT * FROM script_snapshots WHERE id = ?').get(id) as SnapshotRow | undefined;
}

export function createSnapshot(historyId: string, script: string, description?: string): SnapshotRow {
  const id = generateId();
  const ts = now();
  getDb().prepare('INSERT INTO script_snapshots (id, history_id, script, description, created_at) VALUES (?, ?, ?, ?, ?)').run(id, historyId, script, description || null, ts);

  // Keep max 50 snapshots per history
  const count = (getDb().prepare('SELECT COUNT(*) as c FROM script_snapshots WHERE history_id = ?').get(historyId) as any).c;
  if (count > 50) {
    getDb().prepare(`
      DELETE FROM script_snapshots WHERE history_id = ? AND id NOT IN (
        SELECT id FROM script_snapshots WHERE history_id = ? ORDER BY created_at DESC LIMIT 50
      )
    `).run(historyId, historyId);
  }

  return getSnapshotById(id)!;
}

export function deleteSnapshot(id: string): boolean {
  const result = getDb().prepare('DELETE FROM script_snapshots WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============================================================================
// Version Snapshots
// ============================================================================

export interface VersionSnapshotRow {
  id: string;
  history_id: string;
  version_number: number;
  change_summary: string;
  word_count_diff: number;
  scene_count_diff: number;
  total_words: number;
  total_scenes: number;
  script: string;       // JSON
  chat_messages: string; // JSON
  is_active: number;     // 0 or 1
  parent_id: string | null;
  created_at: string;
}

export function getVersions(historyId: string): VersionSnapshotRow[] {
  return getDb().prepare('SELECT * FROM version_snapshots WHERE history_id = ? ORDER BY version_number DESC LIMIT 50').all(historyId) as VersionSnapshotRow[];
}

export function getVersionById(id: string): VersionSnapshotRow | undefined {
  return getDb().prepare('SELECT * FROM version_snapshots WHERE id = ?').get(id) as VersionSnapshotRow | undefined;
}

export function getLatestVersion(historyId: string): VersionSnapshotRow | undefined {
  return getDb().prepare('SELECT * FROM version_snapshots WHERE history_id = ? ORDER BY version_number DESC LIMIT 1').get(historyId) as VersionSnapshotRow | undefined;
}

export function getVersionsAfterNumber(historyId: string, versionNumber: number): VersionSnapshotRow[] {
  return getDb().prepare('SELECT * FROM version_snapshots WHERE history_id = ? AND version_number > ? ORDER BY version_number ASC').all(historyId, versionNumber) as VersionSnapshotRow[];
}

export function createVersion(data: {
  historyId: string;
  versionNumber: number;
  changeSummary: string;
  wordCountDiff: number;
  sceneCountDiff: number;
  totalWords: number;
  totalScenes: number;
  script: string;
  chatMessages: string;
  parentId?: string;
}): VersionSnapshotRow {
  const id = generateId();
  const ts = now();
  getDb().prepare(`
    INSERT INTO version_snapshots (id, history_id, version_number, change_summary, word_count_diff, scene_count_diff, total_words, total_scenes, script, chat_messages, is_active, parent_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(id, data.historyId, data.versionNumber, data.changeSummary, data.wordCountDiff, data.sceneCountDiff, data.totalWords, data.totalScenes, data.script, data.chatMessages, data.parentId || null, ts);

  // Keep max 50 versions
  const count = (getDb().prepare('SELECT COUNT(*) as c FROM version_snapshots WHERE history_id = ?').get(data.historyId) as any).c;
  if (count > 50) {
    getDb().prepare(`
      DELETE FROM version_snapshots WHERE history_id = ? AND id NOT IN (
        SELECT id FROM version_snapshots WHERE history_id = ? ORDER BY version_number DESC LIMIT 50
      )
    `).run(data.historyId, data.historyId);
  }

  return getVersionById(id)!;
}

export function setVersionsInactive(ids: string[]): void {
  for (const id of ids) {
    getDb().prepare('UPDATE version_snapshots SET is_active = 0 WHERE id = ?').run(id);
  }
}

export function setVersionActive(id: string, active: boolean): void {
  getDb().prepare('UPDATE version_snapshots SET is_active = ? WHERE id = ?').run(active ? 1 : 0, id);
}

// ============================================================================
// API Configs
// ============================================================================

export interface ApiConfigRow {
  id: string;
  name: string;
  api_key: string;
  base_url: string;
  model: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export function getApiConfigs(): ApiConfigRow[] {
  return getDb().prepare('SELECT * FROM api_configs ORDER BY created_at DESC').all() as ApiConfigRow[];
}

export function getActiveApiConfig(): ApiConfigRow | undefined {
  return getDb().prepare('SELECT * FROM api_configs WHERE is_active = 1 LIMIT 1').get() as ApiConfigRow | undefined;
}

export function getApiConfigById(id: string): ApiConfigRow | undefined {
  return getDb().prepare('SELECT * FROM api_configs WHERE id = ?').get(id) as ApiConfigRow | undefined;
}

export function createApiConfig(name: string, apiKey: string, baseUrl: string, model: string): ApiConfigRow {
  const id = generateId();
  const ts = now();
  const existing = getDb().prepare('SELECT COUNT(*) as c FROM api_configs').get() as any;
  const isFirst = existing.c === 0;
  getDb().prepare('INSERT INTO api_configs (id, name, api_key, base_url, model, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, name, apiKey, baseUrl, model, isFirst ? 1 : 0, ts, ts);
  if (isFirst) {
    // 种子：如果是第一个配置，同时更新环境变量供 LLM 客户端使用
    process.env.DEEPSEEK_API_KEY = apiKey;
    process.env.DEEPSEEK_BASE_URL = baseUrl;
    process.env.DEEPSEEK_MODEL = model;
  }
  return getApiConfigById(id)!;
}

export function updateApiConfig(id: string, data: { name?: string; api_key?: string; base_url?: string; model?: string }): ApiConfigRow | undefined {
  const sets: string[] = [];
  const vals: any[] = [];
  if (data.name !== undefined) { sets.push('name = ?'); vals.push(data.name); }
  if (data.api_key !== undefined) { sets.push('api_key = ?'); vals.push(data.api_key); }
  if (data.base_url !== undefined) { sets.push('base_url = ?'); vals.push(data.base_url); }
  if (data.model !== undefined) { sets.push('model = ?'); vals.push(data.model); }
  if (sets.length === 0) return getApiConfigById(id);
  sets.push("updated_at = ?"); vals.push(now());
  vals.push(id);
  getDb().prepare(`UPDATE api_configs SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  return getApiConfigById(id);
}

export function deleteApiConfig(id: string): boolean {
  const result = getDb().prepare('DELETE FROM api_configs WHERE id = ?').run(id);
  return result.changes > 0;
}

export function setActiveApiConfig(id: string): void {
  getDb().prepare('UPDATE api_configs SET is_active = 0').run();
  getDb().prepare('UPDATE api_configs SET is_active = 1, updated_at = ? WHERE id = ?').run(now(), id);
  // 同步更新环境变量
  const config = getApiConfigById(id);
  if (config) {
    process.env.DEEPSEEK_API_KEY = config.api_key;
    process.env.DEEPSEEK_BASE_URL = config.base_url;
    process.env.DEEPSEEK_MODEL = config.model;
  }
}

export function seedApiConfig(name: string, apiKey: string, baseUrl: string, model: string): void {
  const existing = getDb().prepare('SELECT COUNT(*) as c FROM api_configs').get() as any;
  if (existing.c === 0) {
    createApiConfig(name, apiKey, baseUrl, model);
  }
}

// ============================================================================
// Seed (for loading reference data)
// ============================================================================

export function seedAgents(rows: Array<{ id: string; name: string; prompt: string; created_at: string; updated_at: string }>): void {
  const insert = getDb().prepare('INSERT OR REPLACE INTO agents (id, name, prompt, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
  for (const row of rows) {
    insert.run(row.id, row.name, row.prompt, row.created_at, row.updated_at);
  }
}

export function seedScriptHistory(rows: Array<{ id: string; title: string; theme: string; script: string; chat_messages: string | null; created_at: string; updated_at: string }>): void {
  const insert = getDb().prepare('INSERT OR REPLACE INTO script_history (id, title, theme, script, chat_messages, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const row of rows) {
    insert.run(row.id, row.title, row.theme, row.script, row.chat_messages, row.created_at, row.updated_at);
  }
}

// ============================================================================
// Sessions
// ============================================================================

export interface SessionRow {
  id: string;
  title: string;
  script: string;
  history_id: string | null;
  skill_id: string | null;
  summary: string | null;
  summarized_message_ids: string;
  created_at: string;
  updated_at: string;
}

export function getSessions(historyId?: string): SessionRow[] {
  if (historyId) {
    return getDb().prepare('SELECT * FROM sessions WHERE history_id = ? ORDER BY updated_at DESC').all(historyId) as SessionRow[];
  }
  return getDb().prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all() as SessionRow[];
}

export function getSessionById(id: string): SessionRow | undefined {
  return getDb().prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
}

export function createSession(title: string, script?: string, skillId?: string, historyId?: string): SessionRow {
  const id = generateId();
  const ts = now();
  getDb().prepare(
    'INSERT INTO sessions (id, title, script, history_id, skill_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, title, script || '{"scenes":[],"totalDuration":0}', historyId || null, skillId || null, ts, ts);
  return getSessionById(id)!;
}

export function updateSession(id: string, data: {
  title?: string;
  script?: string;
  history_id?: string | null;
  skill_id?: string | null;
  summary?: string | null;
  summarized_message_ids?: string;
}): SessionRow | undefined {
  const sets: string[] = [];
  const vals: any[] = [];
  if (data.title !== undefined) { sets.push('title = ?'); vals.push(data.title); }
  if (data.script !== undefined) { sets.push('script = ?'); vals.push(data.script); }
  if (data.history_id !== undefined) { sets.push('history_id = ?'); vals.push(data.history_id); }
  if (data.skill_id !== undefined) { sets.push('skill_id = ?'); vals.push(data.skill_id); }
  if (data.summary !== undefined) { sets.push('summary = ?'); vals.push(data.summary); }
  if (data.summarized_message_ids !== undefined) { sets.push('summarized_message_ids = ?'); vals.push(data.summarized_message_ids); }
  if (sets.length === 0) return getSessionById(id);
  sets.push("updated_at = ?"); vals.push(now());
  vals.push(id);
  getDb().prepare(`UPDATE sessions SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  return getSessionById(id);
}

export function deleteSession(id: string): boolean {
  const result = getDb().prepare('DELETE FROM sessions WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============================================================================
// Messages
// ============================================================================

export interface MessageRow {
  id: string;
  session_id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  thinking: string | null;
  tool_calls: string | null;
  tool_results: string | null;
  token_count: number;
  created_at: string;
}

export function getMessages(sessionId: string, limit = 100): MessageRow[] {
  return getDb().prepare(
    'SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC LIMIT ?'
  ).all(sessionId, limit) as MessageRow[];
}

export function getRecentMessages(sessionId: string, limit = 40): MessageRow[] {
  return getDb().prepare(
    'SELECT * FROM messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ?'
  ).all(sessionId, limit).reverse() as MessageRow[];
}

export function getMessageById(id: string): MessageRow | undefined {
  return getDb().prepare('SELECT * FROM messages WHERE id = ?').get(id) as MessageRow | undefined;
}

export function createMessage(data: {
  sessionId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  thinking?: string;
  toolCalls?: string;
  toolResults?: string;
  tokenCount?: number;
}): MessageRow {
  const id = generateId();
  getDb().prepare(
    'INSERT INTO messages (id, session_id, role, content, thinking, tool_calls, tool_results, token_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, data.sessionId, data.role, data.content, data.thinking || null, data.toolCalls || null, data.toolResults || null, data.tokenCount || 0, now());
  return getMessageById(id)!;
}

export function deleteMessages(sessionId: string): void {
  getDb().prepare('DELETE FROM messages WHERE session_id = ?').run(sessionId);
}

export function countMessages(sessionId: string): number {
  const row = getDb().prepare('SELECT COUNT(*) as c FROM messages WHERE session_id = ?').get(sessionId) as any;
  return row.c;
}

// ============================================================================
// Memories
// ============================================================================

export interface MemoryRow {
  id: string;
  key: string;
  value: string;
  category: 'style' | 'rule' | 'preference' | 'fact' | 'general';
  importance: number;
  created_at: string;
  updated_at: string;
}

export function getMemories(category?: string): MemoryRow[] {
  if (category) {
    return getDb().prepare(
      'SELECT * FROM memories WHERE category = ? ORDER BY importance DESC, updated_at DESC'
    ).all(category) as MemoryRow[];
  }
  return getDb().prepare('SELECT * FROM memories ORDER BY importance DESC, updated_at DESC').all() as MemoryRow[];
}

export function searchMemories(query: string): MemoryRow[] {
  const pattern = `%${query}%`;
  return getDb().prepare(
    'SELECT * FROM memories WHERE key LIKE ? OR value LIKE ? ORDER BY importance DESC'
  ).all(pattern, pattern) as MemoryRow[];
}

export function getMemoryByKey(key: string): MemoryRow | undefined {
  return getDb().prepare('SELECT * FROM memories WHERE key = ?').get(key) as MemoryRow | undefined;
}

export function createMemory(key: string, value: string, category = 'general', importance = 5): MemoryRow {
  const id = generateId();
  const ts = now();
  getDb().prepare(
    'INSERT INTO memories (id, key, value, category, importance, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, key, value, category, importance, ts, ts);
  return getDb().prepare('SELECT * FROM memories WHERE id = ?').get(id) as MemoryRow;
}

// upsert: if key exists, update; otherwise create
export function upsertMemory(key: string, value: string, category = 'general', importance = 5): MemoryRow {
  const existing = getMemoryByKey(key);
  if (existing) {
    const sets = ['value = ?', 'category = ?', 'importance = ?', "updated_at = ?"];
    getDb().prepare(`UPDATE memories SET ${sets.join(', ')} WHERE id = ?`).run(value, category, importance, now(), existing.id);
    return getDb().prepare('SELECT * FROM memories WHERE id = ?').get(existing.id) as MemoryRow;
  }
  return createMemory(key, value, category, importance);
}

export function deleteMemoryByKey(key: string): boolean {
  const result = getDb().prepare('DELETE FROM memories WHERE key = ?').run(key);
  return result.changes > 0;
}

// ============================================================================
// Skills
// ============================================================================

export interface SkillRow {
  id: string;
  name: string;
  description: string;
  system_prompt: string;
  tools: string;        // JSON array of tool names
  constraints: string | null;
  examples: string | null;
  icon: string;
  created_at: string;
  updated_at: string;
}

export function getSkills(): SkillRow[] {
  return getDb().prepare('SELECT * FROM skills ORDER BY created_at DESC').all() as SkillRow[];
}

export function getSkillById(id: string): SkillRow | undefined {
  return getDb().prepare('SELECT * FROM skills WHERE id = ?').get(id) as SkillRow | undefined;
}

export function createSkill(name: string, systemPrompt: string, description = '', tools = '[]'): SkillRow {
  const id = generateId();
  const ts = now();
  getDb().prepare(
    'INSERT INTO skills (id, name, description, system_prompt, tools, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, name, description, systemPrompt, tools, ts, ts);
  return getSkillById(id)!;
}

export function updateSkill(id: string, data: {
  name?: string;
  description?: string;
  system_prompt?: string;
  tools?: string;
  constraints?: string | null;
  examples?: string | null;
  icon?: string;
}): SkillRow | undefined {
  const sets: string[] = [];
  const vals: any[] = [];
  if (data.name !== undefined) { sets.push('name = ?'); vals.push(data.name); }
  if (data.description !== undefined) { sets.push('description = ?'); vals.push(data.description); }
  if (data.system_prompt !== undefined) { sets.push('system_prompt = ?'); vals.push(data.system_prompt); }
  if (data.tools !== undefined) { sets.push('tools = ?'); vals.push(data.tools); }
  if (data.constraints !== undefined) { sets.push('constraints = ?'); vals.push(data.constraints); }
  if (data.examples !== undefined) { sets.push('examples = ?'); vals.push(data.examples); }
  if (data.icon !== undefined) { sets.push('icon = ?'); vals.push(data.icon); }
  if (sets.length === 0) return getSkillById(id);
  sets.push("updated_at = ?"); vals.push(now());
  vals.push(id);
  getDb().prepare(`UPDATE skills SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  return getSkillById(id);
}

export function deleteSkill(id: string): boolean {
  const result = getDb().prepare('DELETE FROM skills WHERE id = ?').run(id);
  return result.changes > 0;
}

export { getDb, generateId, now };
