/**
 * 数据库连接和初始化（使用 sql.js - 纯 JS SQLite）
 */

const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'ai-agent-os.db');

let db = null;

async function getDatabase() {
  if (db) return db;

  const SQL = await initSqlJs();

  // 如果数据库文件存在，加载它
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // 运行迁移
  runMigrations(db);

  return db;
}

function runMigrations(db) {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'user',
      avatar TEXT,
      email TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS agents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      system_prompt TEXT,
      model TEXT,
      tools TEXT,
      status TEXT DEFAULT 'active',
      config TEXT,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      agent_id INTEGER,
      title TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER,
      role TEXT NOT NULL,
      content TEXT,
      tool_calls TEXT,
      tool_call_id TEXT,
      token_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS tool_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER,
      tool_name TEXT,
      arguments TEXT,
      result TEXT,
      duration_ms INTEGER,
      status TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS api_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      method TEXT,
      path TEXT,
      status_code INTEGER,
      duration_ms INTEGER,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      metric_name TEXT,
      metric_value REAL,
      tags TEXT,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 插入默认管理员账户（如果不存在）
  const adminCheck = db.exec("SELECT id FROM users WHERE username = 'admin'");
  if (adminCheck.length === 0 || adminCheck[0].values.length === 0) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    db.run("INSERT INTO users (username, password_hash, role, email) VALUES (?, ?, ?, ?)",
      ['admin', hash, 'admin', 'admin@aiagentos.com']);
  }

  // 插入默认 Agent（如果不存在）
  const agentCheck = db.exec("SELECT id FROM agents WHERE name = '通用助手'");
  if (agentCheck.length === 0 || agentCheck[0].values.length === 0) {
    db.run(`INSERT INTO agents (name, description, system_prompt, model, tools, created_by) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        '通用助手',
        '智能对话助手，支持问答、计算、时间查询等',
        '你是一个智能助手，能够回答用户的各种问题。你可以使用提供的工具来获取实时信息或执行计算。',
        'qwen-max',
        JSON.stringify(['get_datetime', 'calculate', 'web_search']),
        1
      ]);
  }

  saveDatabase();
}

function saveDatabase() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function query(sql, params = []) {
  if (!db) throw new Error('数据库未初始化');
  try {
    const result = db.exec(sql, params);
    if (result.length === 0) return [];
    const columns = result[0].columns;
    return result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, i) => { obj[col] = row[i]; });
      return obj;
    });
  } catch (err) {
    console.error('SQL 查询错误:', err.message, sql);
    throw err;
  }
}

function run(sql, params = []) {
  if (!db) throw new Error('数据库未初始化');
  try {
    db.run(sql, params);
    saveDatabase();
    return { changes: db.getRowsModified(), lastId: db.exec("SELECT last_insert_rowid() as id")[0]?.values[0]?.[0] };
  } catch (err) {
    console.error('SQL 执行错误:', err.message, sql);
    throw err;
  }
}

module.exports = { getDatabase, query, run, saveDatabase };
