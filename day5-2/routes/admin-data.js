/**
 * 数据仓库路由（管理员）
 */

const express = require('express');
const { query } = require('../db/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, requireAdmin);

// 对话列表（分页、筛选）
router.get('/conversations', (req, res) => {
  const { page = 1, limit = 20, user_id, agent_id, keyword, date_from, date_to } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let sql = `
    SELECT c.*, u.username, a.name as agent_name,
           (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count
    FROM conversations c
    LEFT JOIN users u ON c.user_id = u.id
    LEFT JOIN agents a ON c.agent_id = a.id
    WHERE 1=1
  `;
  let countSql = 'SELECT COUNT(*) as total FROM conversations c WHERE 1=1';
  const params = [];
  const countParams = [];

  if (user_id) {
    sql += ' AND c.user_id = ?';
    countSql += ' AND c.user_id = ?';
    params.push(user_id);
    countParams.push(user_id);
  }

  if (agent_id) {
    sql += ' AND c.agent_id = ?';
    countSql += ' AND c.agent_id = ?';
    params.push(agent_id);
    countParams.push(agent_id);
  }

  if (keyword) {
    sql += ' AND c.title LIKE ?';
    countSql += ' AND c.title LIKE ?';
    const kw = `%${keyword}%`;
    params.push(kw);
    countParams.push(kw);
  }

  if (date_from) {
    sql += ' AND c.created_at >= ?';
    countSql += ' AND c.created_at >= ?';
    params.push(date_from);
    countParams.push(date_from);
  }

  if (date_to) {
    sql += ' AND c.created_at <= ?';
    countSql += ' AND c.created_at <= ?';
    params.push(date_to);
    countParams.push(date_to);
  }

  sql += ' ORDER BY c.updated_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), offset);

  const conversations = query(sql, params);
  const total = query(countSql, countParams)[0]?.total || 0;

  res.json({
    success: true,
    conversations,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
  });
});

// 对话详情（含消息）
router.get('/conversations/:id', (req, res) => {
  const conversations = query(`
    SELECT c.*, u.username, a.name as agent_name
    FROM conversations c
    LEFT JOIN users u ON c.user_id = u.id
    LEFT JOIN agents a ON c.agent_id = a.id
    WHERE c.id = ?
  `, [req.params.id]);

  if (conversations.length === 0) {
    return res.status(404).json({ success: false, message: '会话不存在' });
  }

  const messages = query(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC',
    [req.params.id]
  );

  res.json({
    success: true,
    conversation: {
      ...conversations[0],
      messages: messages.map(m => ({
        ...m,
        tool_calls: m.tool_calls ? JSON.parse(m.tool_calls) : null
      }))
    }
  });
});

// 消息搜索
router.get('/messages', (req, res) => {
  const { page = 1, limit = 50, keyword, role, conversation_id } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let sql = `
    SELECT m.*, c.title as conversation_title, u.username
    FROM messages m
    LEFT JOIN conversations c ON m.conversation_id = c.id
    LEFT JOIN users u ON c.user_id = u.id
    WHERE 1=1
  `;
  let countSql = 'SELECT COUNT(*) as total FROM messages m WHERE 1=1';
  const params = [];
  const countParams = [];

  if (keyword) {
    sql += ' AND m.content LIKE ?';
    countSql += ' AND m.content LIKE ?';
    const kw = `%${keyword}%`;
    params.push(kw);
    countParams.push(kw);
  }

  if (role) {
    sql += ' AND m.role = ?';
    countSql += ' AND m.role = ?';
    params.push(role);
    countParams.push(role);
  }

  if (conversation_id) {
    sql += ' AND m.conversation_id = ?';
    countSql += ' AND m.conversation_id = ?';
    params.push(conversation_id);
    countParams.push(conversation_id);
  }

  sql += ' ORDER BY m.created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), offset);

  const messages = query(sql, params);
  const total = query(countSql, countParams)[0]?.total || 0;

  res.json({
    success: true,
    messages,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
  });
});

// 工具调用日志
router.get('/tool-logs', (req, res) => {
  const { page = 1, limit = 50, tool_name, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let sql = `
    SELECT tl.*, m.content as message_content, m.conversation_id
    FROM tool_logs tl
    LEFT JOIN messages m ON tl.message_id = m.id
    WHERE 1=1
  `;
  let countSql = 'SELECT COUNT(*) as total FROM tool_logs tl WHERE 1=1';
  const params = [];
  const countParams = [];

  if (tool_name) {
    sql += ' AND tl.tool_name = ?';
    countSql += ' AND tl.tool_name = ?';
    params.push(tool_name);
    countParams.push(tool_name);
  }

  if (status) {
    sql += ' AND tl.status = ?';
    countSql += ' AND tl.status = ?';
    params.push(status);
    countParams.push(status);
  }

  sql += ' ORDER BY tl.created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), offset);

  const logs = query(sql, params);
  const total = query(countSql, countParams)[0]?.total || 0;

  res.json({
    success: true,
    logs,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
  });
});

// 数据导出
router.get('/export', (req, res) => {
  const { type = 'conversations', format = 'json' } = req.query;

  let data;
  if (type === 'conversations') {
    data = query(`
      SELECT c.*, u.username, a.name as agent_name,
             (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count
      FROM conversations c
      LEFT JOIN users u ON c.user_id = u.id
      LEFT JOIN agents a ON c.agent_id = a.id
      ORDER BY c.created_at DESC
    `);
  } else if (type === 'messages') {
    data = query(`
      SELECT m.*, c.title as conversation_title, u.username
      FROM messages m
      LEFT JOIN conversations c ON m.conversation_id = c.id
      LEFT JOIN users u ON c.user_id = u.id
      ORDER BY m.created_at DESC
    `);
  } else if (type === 'tool-logs') {
    data = query('SELECT * FROM tool_logs ORDER BY created_at DESC');
  } else {
    return res.status(400).json({ success: false, message: '无效的导出类型' });
  }

  if (format === 'csv') {
    if (data.length === 0) {
      return res.send('');
    }
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map(row =>
      Object.values(row).map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',')
    ).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=${type}_export.csv`);
    res.send('﻿' + headers + '\n' + rows);
  } else {
    res.json({ success: true, data, count: data.length });
  }
});

module.exports = router;
