/**
 * 系统监控路由（管理员）
 */

const express = require('express');
const os = require('os');
const { query } = require('../db/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, requireAdmin);

// 系统概览
router.get('/overview', (req, res) => {
  const stats = query(`
    SELECT
      (SELECT COUNT(*) FROM users) as total_users,
      (SELECT COUNT(*) FROM users WHERE status = 'active') as active_users,
      (SELECT COUNT(*) FROM users WHERE created_at >= date('now', '-7 days')) as new_users_7d,
      (SELECT COUNT(*) FROM conversations) as total_conversations,
      (SELECT COUNT(*) FROM conversations WHERE created_at >= date('now')) as today_conversations,
      (SELECT COUNT(*) FROM messages) as total_messages,
      (SELECT COUNT(*) FROM messages WHERE created_at >= date('now')) as today_messages,
      (SELECT COUNT(*) FROM agents WHERE status = 'active') as active_agents,
      (SELECT COUNT(*) FROM tool_logs) as total_tool_calls,
      (SELECT COUNT(*) FROM tool_logs WHERE created_at >= date('now')) as today_tool_calls
  `)[0];

  res.json({ success: true, stats });
});

// API 调用统计
router.get('/api-stats', (req, res) => {
  const { days = 7 } = req.query;

  // 总体统计
  const total = query(`
    SELECT
      COUNT(*) as total_calls,
      AVG(duration_ms) as avg_duration,
      SUM(CASE WHEN status_code < 400 THEN 1 ELSE 0 END) as success_count,
      SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) as error_count
    FROM api_logs
    WHERE created_at >= date('now', '-' || ? || ' days')
  `, [days])[0];

  // 按天统计
  const daily = query(`
    SELECT DATE(created_at) as date,
           COUNT(*) as calls,
           AVG(duration_ms) as avg_duration,
           SUM(CASE WHEN status_code < 400 THEN 1 ELSE 0 END) as success,
           SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) as errors
    FROM api_logs
    WHERE created_at >= date('now', '-' || ? || ' days')
    GROUP BY DATE(created_at)
    ORDER BY date
  `, [days]);

  // 按路径统计（Top 10）
  const byPath = query(`
    SELECT path, method, COUNT(*) as calls, AVG(duration_ms) as avg_duration
    FROM api_logs
    WHERE created_at >= date('now', '-' || ? || ' days')
    GROUP BY path, method
    ORDER BY calls DESC
    LIMIT 10
  `, [days]);

  // 按状态码统计
  const byStatus = query(`
    SELECT
      CASE
        WHEN status_code < 300 THEN '2xx'
        WHEN status_code < 400 THEN '3xx'
        WHEN status_code < 500 THEN '4xx'
        ELSE '5xx'
      END as status_group,
      COUNT(*) as count
    FROM api_logs
    WHERE created_at >= date('now', '-' || ? || ' days')
    GROUP BY status_group
  `, [days]);

  res.json({
    success: true,
    stats: {
      ...total,
      success_rate: total.total_calls > 0 ? ((total.success_count / total.total_calls) * 100).toFixed(1) : 0
    },
    daily,
    byPath,
    byStatus
  });
});

// 系统指标
router.get('/metrics', (req, res) => {
  const { name, hours = 24 } = req.query;

  let sql = `
    SELECT metric_name, AVG(metric_value) as avg_value, MIN(metric_value) as min_value, MAX(metric_value) as max_value,
           DATE(recorded_at) as date
    FROM metrics
    WHERE recorded_at >= datetime('now', '-' || ? || ' hours')
  `;
  const params = [hours];

  if (name) {
    sql += ' AND metric_name = ?';
    params.push(name);
  }

  sql += ' GROUP BY metric_name, DATE(recorded_at) ORDER BY recorded_at DESC';

  const metrics = query(sql, params);
  res.json({ success: true, metrics });
});

// 实时状态
router.get('/realtime', (req, res) => {
  // 系统资源
  const memUsage = process.memoryUsage();
  const cpuUsage = os.loadavg();

  // 最近 5 分钟的 API 调用
  const recentCalls = query(`
    SELECT COUNT(*) as count, AVG(duration_ms) as avg_duration
    FROM api_logs
    WHERE created_at >= datetime('now', '-5 minutes')
  `)[0];

  // 活跃会话（最近 1 小时有消息的会话）
  const activeSessions = query(`
    SELECT COUNT(DISTINCT conversation_id) as count
    FROM messages
    WHERE created_at >= datetime('now', '-1 hour')
  `)[0]?.count || 0;

  res.json({
    success: true,
    realtime: {
      server: {
        uptime: process.uptime(),
        memory: {
          rss: memUsage.rss,
          heapUsed: memUsage.heapUsed,
          heapTotal: memUsage.heapTotal
        },
        cpu: {
          load1: cpuUsage[0],
          load5: cpuUsage[1],
          load15: cpuUsage[2]
        }
      },
      api: {
        recentCalls: recentCalls.count || 0,
        avgDuration: Math.round(recentCalls.avg_duration || 0)
      },
      activeSessions
    }
  });
});

// 按小时统计（最近 24 小时）
router.get('/hourly', (req, res) => {
  const hourly = query(`
    SELECT
      strftime('%H', created_at) as hour,
      COUNT(*) as calls,
      AVG(duration_ms) as avg_duration
    FROM api_logs
    WHERE created_at >= datetime('now', '-24 hours')
    GROUP BY strftime('%H', created_at)
    ORDER BY hour
  `);

  res.json({ success: true, hourly });
});

module.exports = router;
