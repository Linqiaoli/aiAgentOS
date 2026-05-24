/**
 * Agent 运行时
 * 管理 Agent 的创建、配置、LLM 调用和流式响应
 */

const { PromptManager } = require('./prompt');

class Agent {
  constructor({ id, name, description, systemPrompt, tools, model }) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.systemPrompt = systemPrompt;
    this.tools = tools || []; // 工具名称列表，空表示所有工具
    this.model = model;
  }

  // 流式调用 LLM
  async streamChat(messages, tools, onChunk) {
    const apiKey = process.env.LLM_API_KEY;
    const baseUrl = process.env.LLM_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
    const model = this.model || process.env.LLM_MODEL || 'qwen-max';

    // 构建消息列表（含 system prompt）
    const fullMessages = [
      { role: 'system', content: this.systemPrompt },
      ...messages
    ];

    // 构建请求体
    const body = {
      model,
      messages: fullMessages,
      stream: true,
      temperature: 0.7
    };

    // 如果有工具，添加 tools 字段
    if (tools && tools.length > 0) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }

    // 如果没有 API Key，使用本地模拟
    if (!apiKey || apiKey === 'your_api_key_here') {
      return this.mockStreamChat(messages, onChunk);
    }

    // 调用真实 LLM API
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM API 错误 (${response.status}): ${errorText}`);
    }

    // 处理 SSE 流
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // 保留不完整的行

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;

        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') return;

        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;

          // 文本内容
          if (delta.content) {
            onChunk({ type: 'text', text: delta.content });
          }

          // 工具调用
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              onChunk({
                type: 'tool_call',
                toolCall: {
                  id: tc.id || `call_${Date.now()}`,
                  type: 'function',
                  function: {
                    name: tc.function?.name || '',
                    arguments: tc.function?.arguments || ''
                  }
                }
              });
            }
          }
        } catch (e) {
          // 解析失败，跳过
        }
      }
    }
  }

  // 本地模拟（无 API Key 时使用）
  async mockStreamChat(messages, onChunk) {
    const lastMsg = messages[messages.length - 1]?.content || '';
    const responses = this.generateMockResponse(lastMsg);

    for (const char of responses) {
      onChunk({ type: 'text', text: char });
      await new Promise(r => setTimeout(r, 20));
    }
  }

  // 模拟回复生成
  generateMockResponse(input) {
    const lower = input.toLowerCase();

    if (lower.includes('你好') || lower.includes('hello') || lower.includes('hi')) {
      return '你好！我是 AI 智能助手，很高兴为你服务。你可以问我任何问题，或者让我帮你执行一些任务。\n\n我能做什么：\n- **回答问题** — 知识问答、概念解释\n- **日期时间** — 查询当前时间\n- **数学计算** — 执行各种计算\n- **对话交流** — 多轮对话、上下文记忆';
    }

    if (lower.includes('时间') || lower.includes('日期') || lower.includes('几点')) {
      const now = new Date();
      return `当前时间信息：\n\n- **日期**：${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日\n- **时间**：${now.toLocaleTimeString('zh-CN')}\n- **星期**：['日','一','二','三','四','五','六'][now.getDay()]}`;
    }

    if (lower.includes('计算') || /\d+\s*[\+\-\*\/]\s*\d+/.test(lower)) {
      const match = lower.match(/(\d+)\s*([\+\-\*\/])\s*(\d+)/);
      if (match) {
        const [, a, op, b] = match;
        const numA = parseFloat(a), numB = parseFloat(b);
        let result;
        switch (op) {
          case '+': result = numA + numB; break;
          case '-': result = numA - numB; break;
          case '*': result = numA * numB; break;
          case '/': result = numB !== 0 ? numA / numB : '错误：除数不能为零'; break;
        }
        return `计算结果：\n\n**${a} ${op} ${b} = ${result}**`;
      }
      return '请提供一个数学表达式，例如：`2 + 3`、`10 * 5`、`100 / 4`';
    }

    if (lower.includes('你是谁') || lower.includes('介绍') || lower.includes('什么')) {
      return '我是 **AI Agent OS** 框架中的智能助手。\n\n### 我的架构\n- **对话引擎** — 支持多轮对话和上下文记忆\n- **工具系统** — 可调用外部工具扩展能力\n- **记忆系统** — 短期和长期记忆管理\n\n### 我能做什么\n1. 回答各种知识性问题\n2. 使用工具执行计算、查询时间等\n3. 记住对话上下文\n4. 以 Markdown 格式输出结构化内容\n\n有什么我可以帮你的吗？';
    }

    return `收到你的消息：「${input}」\n\n这是一个模拟回复。要获取真实的 AI 回复，请在 \`.env\` 文件中配置有效的 \`LLM_API_KEY\`。\n\n当前支持的功能：\n- 对话交互\n- 日期时间查询\n- 数学计算\n- 工具调用`;
  }
}

class AgentManager {
  constructor(toolRegistry, memoryManager) {
    this.agents = new Map();
    this.toolRegistry = toolRegistry;
    this.memoryManager = memoryManager;
    this.promptManager = new PromptManager();
  }

  // 注册 Agent
  register(config) {
    const agent = new Agent(config);
    this.agents.set(agent.id, agent);
    return agent;
  }

  // 获取 Agent
  get(id) {
    return this.agents.get(id) || this.agents.get('assistant');
  }

  // 列出所有 Agent
  list() {
    return Array.from(this.agents.values()).map(a => ({
      id: a.id,
      name: a.name,
      description: a.description,
      tools: a.tools
    }));
  }
}

module.exports = { Agent, AgentManager };
