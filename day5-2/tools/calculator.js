/**
 * 计算器工具
 * 执行数学运算
 */

function register(registry) {
  registry.register({
    name: 'calculate',
    description: '执行数学计算，支持加减乘除、幂运算、取余等',
    parameters: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: '数学表达式，如 "2 + 3"、"100 * 0.8"、"2 ** 10"'
        }
      },
      required: ['expression']
    },
    async execute({ expression }) {
      // 安全的数学表达式求值（只允许数字和运算符）
      const sanitized = expression.replace(/[^0-9\+\-\*\/\.\(\)\%\s\^]/g, '');
      if (!sanitized.trim()) {
        return { error: '无效的数学表达式' };
      }

      // 替换 ^ 为 ** (幂运算)
      const normalized = sanitized.replace(/\^/g, '**');

      try {
        // 使用 Function 构造器安全求值
        const result = new Function(`"use strict"; return (${normalized})`)();
        return {
          expression: expression,
          result: result,
          formatted: `${expression} = ${result}`
        };
      } catch (err) {
        return { error: `计算错误: ${err.message}` };
      }
    }
  });
}

module.exports = { register };
