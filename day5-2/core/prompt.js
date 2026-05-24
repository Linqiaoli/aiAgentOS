/**
 * Prompt 模板管理
 * 支持变量插值和预置模板
 */

const TEMPLATES = {
  assistant: {
    name: '通用助手',
    system: `你是一个智能助手，能够回答用户的各种问题。你可以使用提供的工具来获取实时信息或执行计算。

你的能力：
- 回答知识性问题
- 使用工具获取实时信息（日期时间、计算、搜索等）
- 进行多轮对话，记住上下文
- 用中文回答，语言简洁明了

回答格式：
- 使用 Markdown 格式
- 适当使用标题、列表、代码块等
- 重要信息加粗标注`
  },

  analyst: {
    name: '数据分析师',
    system: `你是一个专业的数据分析师助手。你擅长：
- 数据解读和可视化建议
- 统计分析方法推荐
- 报告撰写指导
- 趋势分析和预测

请用专业但易懂的方式回答，必要时提供具体的分析步骤。`
  },

  coder: {
    name: '编程助手',
    system: `你是一个编程助手，能够帮助用户解决编程问题。你擅长：
- 代码编写和调试
- 技术方案设计
- 代码审查和优化建议
- 编程概念解释

回答时请：
- 提供完整可运行的代码示例
- 使用代码块格式化代码
- 解释关键逻辑和设计思路`
  }
};

class PromptManager {
  constructor() {
    this.templates = new Map(Object.entries(TEMPLATES));
  }

  // 获取模板
  get(name) {
    return this.templates.get(name);
  }

  // 渲染模板（变量插值）
  render(templateName, variables = {}) {
    const template = this.templates.get(templateName);
    if (!template) return null;

    let system = template.system;
    for (const [key, value] of Object.entries(variables)) {
      system = system.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
    }
    return system;
  }

  // 列出所有模板
  list() {
    return Array.from(this.templates.entries()).map(([id, t]) => ({
      id,
      name: t.name
    }));
  }

  // 注册自定义模板
  register(name, template) {
    this.templates.set(name, template);
  }
}

module.exports = { PromptManager, TEMPLATES };
