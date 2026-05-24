/**
 * 工具注册与执行框架
 * 管理 Agent 可用的工具集，支持注册、查询和执行工具
 */

class Tool {
  constructor({ name, description, parameters, execute }) {
    this.name = name;
    this.description = description;
    this.parameters = parameters; // JSON Schema 格式
    this.execute = execute;       // 异步执行函数
  }

  toOpenAITool() {
    return {
      type: 'function',
      function: {
        name: this.name,
        description: this.description,
        parameters: this.parameters
      }
    };
  }
}

class ToolRegistry {
  constructor() {
    this.tools = new Map();
  }

  // 注册工具
  register(toolConfig) {
    const tool = new Tool(toolConfig);
    this.tools.set(tool.name, tool);
    return tool;
  }

  // 获取工具
  get(name) {
    return this.tools.get(name);
  }

  // 列出所有工具
  list() {
    return Array.from(this.tools.values()).map(t => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters
    }));
  }

  // 获取 Agent 可用的工具（OpenAI 格式）
  getToolsForAgent(agent) {
    const toolNames = agent.tools || [];
    if (toolNames.length === 0) {
      // 返回所有工具
      return Array.from(this.tools.values()).map(t => t.toOpenAITool());
    }
    return toolNames
      .map(name => this.tools.get(name))
      .filter(Boolean)
      .map(t => t.toOpenAITool());
  }

  // 执行工具
  async execute(name, args) {
    const tool = this.tools.get(name);
    if (!tool) {
      return { error: `工具 "${name}" 不存在` };
    }

    try {
      const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args;
      const result = await tool.execute(parsedArgs);
      return { success: true, result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = { Tool, ToolRegistry };
