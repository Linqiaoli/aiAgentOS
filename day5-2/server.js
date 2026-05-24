require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDatabase } = require('./db/database');
const { AgentManager } = require('./core/agent');
const { ConversationManager } = require('./core/conversation');
const { ToolRegistry } = require('./core/tool');
const { MemoryManager } = require('./core/memory');
const { apiLogger } = require('./middleware/logger');

const app = express();
const PORT = process.env.PORT || 3001;

// 初始化核心模块
const toolRegistry = new ToolRegistry();
const memoryManager = new MemoryManager();
const conversationManager = new ConversationManager();
const agentManager = new AgentManager(toolRegistry, memoryManager);

// 加载内置工具
require('./tools/datetime').register(toolRegistry);
require('./tools/calculator').register(toolRegistry);
require('./tools/web-search').register(toolRegistry);

// 加载预置 Agent
require('./agents/assistant').register(agentManager);

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API 日志中间件（仅记录 /api 路由）
app.use('/api', apiLogger);

// ────────── 认证路由 ──────────
app.use('/api/auth', require('./routes/auth'));

// ────────── 管理路由 ──────────
app.use('/api/admin/users', require('./routes/users'));
app.use('/api/admin/agents', require('./routes/admin-agents'));
app.use('/api/admin/data', require('./routes/admin-data'));
app.use('/api/admin/monitor', require('./routes/admin-monitor'));

// ────────── 原有 API 路由 ──────────

// 获取可用 Agent 列表
app.get('/api/agents', (req, res) => {
  const agents = agentManager.list();
  res.json({ success: true, agents });
});

// 获取可用工具列表
app.get('/api/tools', (req, res) => {
  const tools = toolRegistry.list();
  res.json({ success: true, tools });
});

// 创建新会话
app.post('/api/conversations', (req, res) => {
  const { agentId, title } = req.body;
  const agent = agentManager.get(agentId || 'assistant');
  if (!agent) {
    return res.status(400).json({ success: false, message: 'Agent 不存在' });
  }
  const conversation = conversationManager.create(agent, title);
  res.json({ success: true, conversation });
});

// 获取会话列表
app.get('/api/conversations', (req, res) => {
  const conversations = conversationManager.list();
  res.json({ success: true, conversations });
});

// 获取会话详情
app.get('/api/conversations/:id', (req, res) => {
  const conversation = conversationManager.get(req.params.id);
  if (!conversation) {
    return res.status(404).json({ success: false, message: '会话不存在' });
  }
  res.json({ success: true, conversation });
});

// 删除会话
app.delete('/api/conversations/:id', (req, res) => {
  const deleted = conversationManager.delete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ success: false, message: '会话不存在' });
  }
  res.json({ success: true, message: '会话已删除' });
});

// 发送消息（SSE 流式返回）
app.post('/api/conversations/:id/messages', async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ success: false, message: '消息内容不能为空' });
  }

  const conversation = conversationManager.get(req.params.id);
  if (!conversation) {
    return res.status(404).json({ success: false, message: '会话不存在' });
  }

  // 设置 SSE 响应头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  try {
    // 添加用户消息
    conversationManager.addMessage(req.params.id, {
      role: 'user',
      content: content.trim()
    });

    // 获取 Agent 和上下文
    const agent = agentManager.get(conversation.agentId);
    const messages = conversationManager.getContext(req.params.id);
    const tools = toolRegistry.getToolsForAgent(agent);

    // 调用 LLM（流式）
    let fullResponse = '';
    let toolCalls = [];

    await agent.streamChat(messages, tools, (chunk) => {
      if (chunk.type === 'text') {
        fullResponse += chunk.text;
        res.write(`data: ${JSON.stringify({ type: 'text', text: chunk.text })}\n\n`);
      } else if (chunk.type === 'tool_call') {
        toolCalls.push(chunk.toolCall);
        res.write(`data: ${JSON.stringify({ type: 'tool_call', toolCall: chunk.toolCall })}\n\n`);
      }
    });

    // 如果有工具调用，执行工具并继续对话
    if (toolCalls.length > 0) {
      const toolResults = [];
      for (const tc of toolCalls) {
        res.write(`data: ${JSON.stringify({ type: 'tool_executing', name: tc.function.name })}\n\n`);
        const result = await toolRegistry.execute(tc.function.name, tc.function.arguments);
        toolResults.push({
          tool_call_id: tc.id,
          role: 'tool',
          content: JSON.stringify(result)
        });
        res.write(`data: ${JSON.stringify({ type: 'tool_result', name: tc.function.name, result })}\n\n`);
      }

      // 将工具结果加入上下文，继续调用 LLM
      const toolMessages = [
        ...messages,
        { role: 'assistant', content: null, tool_calls: toolCalls },
        ...toolResults
      ];

      fullResponse = '';
      await agent.streamChat(toolMessages, tools, (chunk) => {
        if (chunk.type === 'text') {
          fullResponse += chunk.text;
          res.write(`data: ${JSON.stringify({ type: 'text', text: chunk.text })}\n\n`);
        }
      });
    }

    // 保存助手消息
    if (fullResponse) {
      conversationManager.addMessage(req.params.id, {
        role: 'assistant',
        content: fullResponse
      });
    }

    // 保存到记忆
    memoryManager.addShortTerm(req.params.id, {
      user: content.trim(),
      assistant: fullResponse
    });

    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();

  } catch (err) {
    console.error('对话处理出错:', err);
    res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`);
    res.end();
  }
});

// 前端路由兜底
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 启动服务
async function start() {
  // 初始化数据库
  await getDatabase();
  console.log('数据库初始化完成');

  app.listen(PORT, () => {
    console.log('====================================================');
    console.log(' AI Agent OS 服务启动成功!');
    console.log(` 服务运行在: http://localhost:${PORT}`);
    console.log(` 管理后台: http://localhost:${PORT}/admin.html`);
    console.log(' 默认管理员: admin / admin123');
    console.log('====================================================');
  });
}

start().catch(err => {
  console.error('服务启动失败:', err);
  process.exit(1);
});
