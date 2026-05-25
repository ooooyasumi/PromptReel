/**
 * 种子数据加载脚本
 * 从 src/data/ 中的 PostgreSQL INSERT 语句加载数据到 SQLite
 * 用法: npx tsx scripts/seed.ts
 */
import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';

// 加载 .env（如果存在）
const envPath = path.join(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.substring(0, eqIdx).trim();
      const val = trimmed.substring(eqIdx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const DB_PATH = process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'promptreel.db');

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function parsePgValue(raw: string): any {
  const trimmed = raw.trim();
  if (trimmed === 'NULL') return null;
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    let val = trimmed.slice(1, -1).replace(/''/g, "'");
    // Fix PostgreSQL JSONB dump double-escaped backslashes
    if (val.startsWith('{') || val.startsWith('[')) {
      val = val.replace(/\\\\/g, '\\');
    }
    return val;
  }
  // number or boolean
  if (trimmed === 'true') return 1;
  if (trimmed === 'false') return 0;
  const num = Number(trimmed);
  if (!isNaN(num)) return num;
  return trimmed;
}

function extractTuples(valuesStr: string): string[][] {
  const tuples: string[][] = [];
  let depth = 0;
  let inString = false;
  let current = '';
  let tuple: string[] = [];

  for (let i = 0; i < valuesStr.length; i++) {
    const ch = valuesStr[i];
    const next = valuesStr[i + 1];

    if (inString) {
      current += ch;
      if (ch === "'") {
        if (next === "'") {
          current += next;
          i++; // skip escaped quote
        } else {
          inString = false;
        }
      }
      continue;
    }

    if (ch === "'") {
      inString = true;
      current += ch;
      continue;
    }

    if (ch === '(') {
      if (depth === 0) {
        current = '';
      } else {
        current += ch;
      }
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) {
        tuple.push(current.trim());
        tuples.push(tuple);
        tuple = [];
      } else {
        current += ch;
      }
    } else if (ch === ',' && depth === 1) {
      tuple.push(current.trim());
      current = '';
    } else if (depth > 0) {
      current += ch;
    }
  }

  return tuples;
}

function extractColumns(sql: string): string[] {
  const colMatch = sql.match(/\(([^)]+)\)\s*VALUES/i);
  if (!colMatch) throw new Error('Cannot parse columns');
  return colMatch[1].split(',').map((c) => c.trim().replace(/"/g, ''));
}

function extractValuesPart(sql: string): string {
  const valuesIdx = sql.toUpperCase().indexOf('VALUES ');
  if (valuesIdx === -1) throw new Error('No VALUES found');
  let valuesPart = sql.slice(valuesIdx + 7).trim();
  // Remove trailing semicolon
  if (valuesPart.endsWith(';')) valuesPart = valuesPart.slice(0, -1).trim();
  return valuesPart;
}

function main() {
  const dataDir = path.join(process.cwd(), 'src', 'data');
  const dbDir = path.dirname(DB_PATH);
  ensureDir(dbDir);

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Ensure schema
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
  `);

  // ---- Load agents ----
  const agentsPath = path.join(dataDir, 'agents_rows.sql');
  if (fs.existsSync(agentsPath)) {
    const agentsSql = fs.readFileSync(agentsPath, 'utf-8');
    const agentsValues = extractValuesPart(agentsSql);
    const agentsCols = extractColumns(agentsSql); // id, name, prompt, created_at, updated_at
    const agentsTuples = extractTuples(agentsValues);

    console.log(`Found ${agentsTuples.length} agent rows`);

    const insertAgent = db.prepare(
      `INSERT OR REPLACE INTO agents (${agentsCols.join(', ')}) VALUES (${agentsCols.map(() => '?').join(', ')})`
    );

    for (const tuple of agentsTuples) {
      const vals = tuple.map(parsePgValue);
      insertAgent.run(...vals);
    }
    console.log('Agents loaded successfully.');
  }

  // ---- Load script_history ----
  const historyPath = path.join(dataDir, 'script_history_rows.sql');
  if (fs.existsSync(historyPath)) {
    const historySql = fs.readFileSync(historyPath, 'utf-8');
    const historyValues = extractValuesPart(historySql);
    const historyCols = extractColumns(historySql); // id, title, theme, script, created_at, updated_at, chat_messages
    const historyTuples = extractTuples(historyValues);

    console.log(`Found ${historyTuples.length} script_history rows`);

    const insertHistory = db.prepare(
      `INSERT OR REPLACE INTO script_history (${historyCols.join(', ')}) VALUES (${historyCols.map(() => '?').join(', ')})`
    );

    for (const tuple of historyTuples) {
      const vals = tuple.map(parsePgValue);
      insertHistory.run(...vals);
    }
    console.log('Script history loaded successfully.');
  }

  // Verify
  const agentCount = (db.prepare('SELECT COUNT(*) as c FROM agents').get() as any).c;
  const historyCount = (db.prepare('SELECT COUNT(*) as c FROM script_history').get() as any).c;

  // ---- Seed default API config ----
  db.exec(`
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

  const apiCount = (db.prepare('SELECT COUNT(*) as c FROM api_configs').get() as any).c;
  if (apiCount === 0) {
    const id = require('crypto').randomUUID();
    const ts = new Date().toISOString();
    db.prepare('INSERT INTO api_configs (id, name, api_key, base_url, model, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)').run(
      id, 'DeepSeek', process.env.DEEPSEEK_API_KEY || '', process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com', process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash', ts, ts
    );
    console.log('Default API config seeded.');
  }

  console.log(`\nDatabase summary:`);
  console.log(`  agents: ${agentCount} rows`);
  console.log(`  script_history: ${historyCount} rows`);
  console.log(`  api_configs: ${apiCount > 0 ? apiCount : 1} rows`);

  db.close();
  console.log('Seed complete.');
}

main();
