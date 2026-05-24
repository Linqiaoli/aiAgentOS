/**
 * API 日志中间件
 */

const { run } = require('../db/database');

function apiLogger(req, res, next) {
  const startTime = Date.now();

  // 响应完成后记录日志
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const userId = req.user?.id || null;

    try {
      run(
        `INSERT INTO api_logs (user_id, method, path, status_code, duration_ms, ip_address) VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, req.method, req.path, res.statusCode, duration, req.ip]
      );
    } catch (err) {
      // 日志记录失败不影响请求
      console.error('API 日志记录失败:', err.message);
    }
  });

  next();
}

module.exports = { apiLogger };
