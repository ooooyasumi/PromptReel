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
  `);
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

export { getDb, generateId, now };
