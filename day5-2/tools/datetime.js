/**
 * 日期时间工具
 * 获取当前日期、时间、星期等信息
 */

function register(registry) {
  registry.register({
    name: 'get_datetime',
    description: '获取当前日期和时间信息，包括日期、时间、星期、时区等',
    parameters: {
      type: 'object',
      properties: {
        timezone: {
          type: 'string',
          description: '时区，如 Asia/Shanghai、America/New_York，默认为本地时区'
        }
      },
      required: []
    },
    async execute({ timezone }) {
      const now = new Date();
      const options = timezone ? { timeZone: timezone } : {};

      const dateStr = now.toLocaleDateString('zh-CN', { ...options, year: 'numeric', month: '2-digit', day: '2-digit' });
      const timeStr = now.toLocaleTimeString('zh-CN', { ...options, hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const weekDay = now.toLocaleDateString('zh-CN', { ...options, weekday: 'long' });

      return {
        date: dateStr,
        time: timeStr,
        weekday: weekDay,
        timestamp: now.toISOString(),
        timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
      };
    }
  });
}

module.exports = { register };
