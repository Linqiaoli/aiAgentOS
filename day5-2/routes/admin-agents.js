/**
 * Agent 管理路由（管理员）
 */

const express = require('express');
const { query, run } = require('../db/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, requireAdmin);

// 获取 Agent 列表
router.get('/', (req, res) => {
  const { status, keyword } = req.query;

  let sql = 'SELECT * FROM agents WHERE 1=1';
  const params = [];

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  if (keyword) {
    sql += ' AND (name LIKE ? OR description LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw);
  }

  sql += ' ORDER BY created_at DESC';
  const agents = query(sql, params);

  // 解析 JSON 字段
  const formatted = agents.map(a => ({
    ...a,
    tools: a.tools ? JSON.parse(a.tools) : [],
    config: a.config ? JSON.parse(a.config) : {}
  }));

  res.json({ success: true, agents: formatted });
});

// 获取 Agent 详情
router.get('/:id', (req, res) => {
  const agents = query('SELECT * FROM agents WHERE id = ?', [req.params.id]);
  if (agents.length === 0) {
    return res.status(404).json({ success: false, message: 'Agent 不存在' });
  }

  const agent = {
    ...agents[0],
    tools: agents[0].tools ? JSON.parse(agents[0].tools) : [],
    config: agents[0].config ? JSON.parse(agents[0].config) : {}
  };

  res.json({ success: true, agent });
});

// 创建 Agent
router.post('/', (req, res) => {
  const { name, description, system_prompt, model, tools, config } = req.body;

  if (!name) {
    return res.status(400).json({ success: false, message: 'Agent 名称不能为空' });
  }

  const result = run(
    'INSERT INTO agents (name, description, system_prompt, model, tools, config, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      name,
      description || '',
      system_prompt || '',
      model || 'qwen-max',
      JSON.stringify(tools || []),
      JSON.stringify(config || {}),
      req.user.id
    ]
  );

  const agent = query('SELECT * FROM agents WHERE id = ?', [result.lastId])[0];
  res.json({
    success: true,
    message: 'Agent 创建成功',
    agent: { ...agent, tools: JSON.parse(agent.tools || '[]'), config: JSON.parse(agent.config || '{}') }
  });
});

// 更新 Agent
router.put('/:id', (req, res) => {
  const { name, description, system_prompt, model, tools, config } = req.body;

  const agents = query('SELECT id FROM agents WHERE id = ?', [req.params.id]);
  if (agents.length === 0) {
    return res.status(404).json({ success: false, message: 'Agent 不存在' });
  }

  const updates = [];
  const params = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name); }
  if (description !== undefined) { updates.push('description = ?'); params.push(description); }
  if (system_prompt !== undefined) { updates.push('system_prompt = ?'); params.push(system_prompt); }
  if (model !== undefined) { updates.push('model = ?'); params.push(model); }
  if (tools !== undefined) { updates.push('tools = ?'); params.push(JSON.stringify(tools)); }
  if (config !== undefined) { updates.push('config = ?'); params.push(JSON.stringify(config)); }

  if (updates.length === 0) {
    return res.status(400).json({ success: false, message: '没有要更新的字段' });
  }

  updates.push('updated_at = CURRENT_TIMESTAMP');
  params.push(req.params.id);

  run(`UPDATE agents SET ${updates.join(', ')} WHERE id = ?`, params);

  const agent = query('SELECT * FROM agents WHERE id = ?', [req.params.id])[0];
  res.json({
    success: true,
    message: 'Agent 更新成功',
    agent: { ...agent, tools: JSON.parse(agent.tools || '[]'), config: JSON.parse(agent.config || '{}') }
  });
});

// 删除 Agent
router.delete('/:id', (req, res) => {
  const agents = query('SELECT id FROM agents WHERE id = ?', [req.params.id]);
  if (agents.length === 0) {
    return res.status(404).json({ success: false, message: 'Agent 不存在' });
  }

  // 检查是否有会话使用此 Agent
  const conversations = query('SELECT COUNT(*) as count FROM conversations WHERE agent_id = ?', [req.params.id]);
  if (conversations[0]?.count > 0) {
    return res.status(400).json({ success: false, message: '该 Agent 有关联会话，无法删除' });
  }

  run('DELETE FROM agents WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Agent 删除成功' });
});

// 启用/禁用 Agent
router.put('/:id/status', (req, res) => {
  const { status } = req.body;

  if (!['active', 'disabled'].includes(status)) {
    return res.status(400).json({ success: false, message: '状态值无效' });
  }

  const agents = query('SELECT id FROM agents WHERE id = ?', [req.params.id]);
  if (agents.length === 0) {
    return res.status(404).json({ success: false, message: 'Agent 不存在' });
  }

  run('UPDATE agents SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, req.params.id]);
  res.json({ success: true, message: `Agent 已${status === 'active' ? '启用' : '禁用'}` });
});

// Agent 使用统计
router.get('/:id/stats', (req, res) => {
  const agents = query('SELECT id, name FROM agents WHERE id = ?', [req.params.id]);
  if (agents.length === 0) {
    return res.status(404).json({ success: false, message: 'Agent 不存在' });
  }

  const stats = query(`
    SELECT
      COUNT(DISTINCT c.id) as conversation_count,
      COUNT(m.id) as message_count,
      MAX(c.updated_at) as last_used
    FROM conversations c
    LEFT JOIN messages m ON m.conversation_id = c.id
    WHERE c.agent_id = ?
  `, [req.params.id])[0];

  // 最近 7 天的使用趋势
  const trend = query(`
    SELECT DATE(c.created_at) as date, COUNT(*) as count
    FROM conversations c
    WHERE c.agent_id = ? AND c.created_at >= datetime('now', '-7 days')
    GROUP BY DATE(c.created_at)
    ORDER BY date
  `, [req.params.id]);

  res.json({
    success: true,
    stats: {
      ...agents[0],
      ...stats,
      trend
    }
  });
});

module.exports = router;
