/**
 * 认证路由（登录/注册）
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const { query, run } = require('../db/database');
const { generateToken, authenticateToken, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// 注册
router.post('/register', (req, res) => {
  const { username, password, email, role } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: '用户名和密码不能为空' });
  }

  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ success: false, message: '用户名长度应为 3-20 个字符' });
  }

  if (password.length < 6) {
    return res.status(400).json({ success: false, message: '密码长度不能少于 6 个字符' });
  }

  // 检查用户名是否已存在
  const existing = query('SELECT id FROM users WHERE username = ?', [username]);
  if (existing.length > 0) {
    return res.status(400).json({ success: false, message: '用户名已存在' });
  }

  // 只有管理员可以指定角色
  let userRole = 'user';
  if (role && req.headers.authorization) {
    try {
      const token = req.headers.authorization.split(' ')[1];
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.role === 'admin') {
        userRole = role;
      }
    } catch {}
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = run(
    'INSERT INTO users (username, password_hash, email, role) VALUES (?, ?, ?, ?)',
    [username, passwordHash, email || null, userRole]
  );

  const user = query('SELECT id, username, role, email, created_at FROM users WHERE id = ?', [result.lastId])[0];
  const token = generateToken(user);

  res.json({ success: true, message: '注册成功', token, user });
});

// 登录
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: '用户名和密码不能为空' });
  }

  const users = query('SELECT * FROM users WHERE username = ?', [username]);
  if (users.length === 0) {
    return res.status(401).json({ success: false, message: '用户名或密码错误' });
  }

  const user = users[0];

  if (user.status !== 'active') {
    return res.status(403).json({ success: false, message: '账户已被禁用' });
  }

  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ success: false, message: '用户名或密码错误' });
  }

  const token = generateToken(user);

  // 更新最后登录时间
  run('UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

  res.json({
    success: true,
    message: '登录成功',
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      email: user.email,
      avatar: user.avatar
    }
  });
});

// 获取当前用户信息
router.get('/me', authenticateToken, (req, res) => {
  const users = query('SELECT id, username, role, email, avatar, created_at FROM users WHERE id = ?', [req.user.id]);
  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }
  res.json({ success: true, user: users[0] });
});

// 修改密码
router.put('/password', authenticateToken, (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    return res.status(400).json({ success: false, message: '请输入旧密码和新密码' });
  }

  const users = query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (users.length === 0) {
    return res.status(404).json({ success: false, message: '用户不存在' });
  }

  if (!bcrypt.compareSync(oldPassword, users[0].password_hash)) {
    return res.status(400).json({ success: false, message: '旧密码错误' });
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  run('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newHash, req.user.id]);

  res.json({ success: true, message: '密码修改成功' });
});

module.exports = router;
