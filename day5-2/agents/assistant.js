/**
 * 通用助手 Agent
 * 默认的对话式 AI 助手
 */

function register(agentManager) {
  agentManager.register({
    id: 'assistant',
    name: '通用助手',
    description: '智能对话助手，支持问答、计算、时间查询等',
    systemPrompt: `你是一个智能助手，能够回答用户的各种问题。你可以使用提供的工具来获取实时信息或执行计算。

你的能力：
- 回答知识性问题
- 使用工具获取实时信息（日期时间、计算、搜索等）
- 进行多轮对话，记住上下文
- 用中文回答，语言简洁明了

回答格式：
- 使用 Markdown 格式
- 适当使用标题、列表、代码块等
- 重要信息加粗标注`,
    tools: ['get_datetime', 'calculate', 'web_search'],
    model: null // 使用默认模型
  });
}

module.exports = { register };
