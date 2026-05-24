/**
 * 用户管理路由（管理员）
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const { query, run } = require('../db/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// 所有路由都需要管理员权限
router.use(authenticateToken, requireAdmin);

// 获取用户列表（分页、搜索）
router.get('/', (req, res) => {
  const { page = 1, limit = 20, keyword, role, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let sql = 'SELECT id, username, role, email, avatar, status, created_at, updated_at FROM users WHERE 1=1';
  let countSql = 'SELECT COUNT(*) as total FROM users WHERE 1=1';
  const params = [];
  const countParams = [];

  if (keyword) {
    sql += ' AND (username LIKE ? OR email LIKE ?)';
    countSql += ' AND (username LIKE ? OR email LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw);
    countParams.push(kw, kw);
  }

  if (role) {
    sql += ' AND role = ?';
    countSql += ' AND role = ?';
    params.push(role);
    countParams.push(role);
  }

  if (status) {
    sql += ' AND status = ?';
    countSql += ' AND status = ?';
    params.push(status);
    countParams.push(status);
  }

  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), offset);

  const users = query(sql, params);
  const total = query(countSql, countParams)[0]?.total || 0;

  res.json({
    success: true,
    users,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit))
    }
  });
});

// 获取用户详情
router.get('/:id', (req, res) => {
  const users = query(
    'SELECT id, username, role, email, avatar, status, created_at, updated_at FROM users WHERE id = ?',
    [req.params.id]
  );

  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }

  // 获取用户的会话数和消息数
  const stats = query(`
    SELECT
      (SELECT COUNT(*) FROM conversations WHERE user_id = ?) as conversation_count,
      (SELECT COUNT(*) FROM messages m JOIN conversations c ON m.conversation_id = c.id WHERE c.user_id = ?) as message_count
  `, [req.params.id, req.params.id])[0];

  res.json({ success: true, user: { ...users[0], ...stats } });
});

// 创建用户
router.post('/', (req, res) => {
  const { username, password, email, role } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: '用户名和密码不能为空' });
  }

  const existing = query('SELECT id FROM users WHERE username = ?', [username]);
  if (existing.length > 0) {
    return res.status(400).json({ success: false, message: '用户名已存在' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = run(
    'INSERT INTO users (username, password_hash, email, role) VALUES (?, ?, ?, ?)',
    [username, passwordHash, email || null, role || 'user']
  );

  const user = query('SELECT id, username, role, email, status, created_at FROM users WHERE id = ?', [result.lastId])[0];
  res.json({ success: true, message: '用户创建成功', user });
});

// 更新用户
router.put('/:id', (req, res) => {
  const { email, role, avatar } = req.body;

  const users = query('SELECT id FROM users WHERE id = ?', [req.params.id]);
  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }

  const updates = [];
  const params = [];

  if (email !== undefined) { updates.push('email = ?'); params.push(email); }
  if (role !== undefined) { updates.push('role = ?'); params.push(role); }
  if (avatar !== undefined) { updates.push('avatar = ?'); params.push(avatar); }

  if (updates.length === 0) {
    return res.status(400).json({ success: false, message: '没有要更新的字段' });
  }

  updates.push('updated_at = CURRENT_TIMESTAMP');
  params.push(req.params.id);

  run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

  const user = query('SELECT id, username, role, email, avatar, status, created_at, updated_at FROM users WHERE id = ?', [req.params.id])[0];
  res.json({ success: true, message: '用户更新成功', user });
});

// 删除用户
router.delete('/:id', (req, res) => {
  const users = query('SELECT id, role FROM users WHERE id = ?', [req.params.id]);
  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }

  if (users[0].role === 'admin') {
    return res.status(400).json({ success: false, message: '不能删除管理员账户' });
  }

  run('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: '用户删除成功' });
});

// 启用/禁用用户
router.put('/:id/status', (req, res) => {
  const { status } = req.body;

  if (!['active', 'disabled'].includes(status)) {
    return res.status(400).json({ success: false, message: '状态值无效' });
  }

  const users = query('SELECT id, role FROM users WHERE id = ?', [req.params.id]);
  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }

  if (users[0].role === 'admin' && status === 'disabled') {
    return res.status(400).json({ success: false, message: '不能禁用管理员账户' });
  }

  run('UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, req.params.id]);
  res.json({ success: true, message: `用户已${status === 'active' ? '启用' : '禁用'}` });
});

// 重置用户密码
router.put('/:id/password', (req, res) => {
  const { newPassword } = req.body;

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: '新密码长度不能少于 6 个字符' });
  }

  const users = query('SELECT id FROM users WHERE id = ?', [req.params.id]);
  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  run('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [hash, req.params.id]);
  res.json({ success: true, message: '密码重置成功' });
});

module.exports = router;
