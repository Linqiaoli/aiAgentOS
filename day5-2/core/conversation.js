/**
 * 对话引擎
 * 管理会话的创建、消息队列、上下文窗口和持久化
 */

const fs = require('fs');
const path = require('path');

class ConversationManager {
  constructor() {
    this.conversations = new Map();
    this.dataPath = path.join(__dirname, '..', 'data', 'conversations.json');
    this.maxContextMessages = 20; // 上下文窗口大小
    this.load();
  }

  // 从文件加载会话
  load() {
    try {
      if (fs.existsSync(this.dataPath)) {
        const data = JSON.parse(fs.readFileSync(this.dataPath, 'utf8'));
        for (const conv of (data.conversations || [])) {
          this.conversations.set(conv.id, conv);
        }
      }
    } catch (err) {
      console.error('加载会话数据失败:', err.message);
    }
  }

  // 持久化到文件
  save() {
    try {
      const data = { conversations: Array.from(this.conversations.values()) };
      fs.writeFileSync(this.dataPath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.error('保存会话数据失败:', err.message);
    }
  }

  // 创建新会话
  create(agent, title) {
    const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const conversation = {
      id,
      agentId: agent.id,
      title: title || `新对话 ${this.conversations.size + 1}`,
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.conversations.set(id, conversation);
    this.save();
    return { id: conversation.id, title: conversation.title, agentId: conversation.agentId, createdAt: conversation.createdAt };
  }

  // 获取会话
  get(id) {
    return this.conversations.get(id) || null;
  }

  // 列出所有会话（不含消息详情）
  list() {
    return Array.from(this.conversations.values())
      .map(c => ({
        id: c.id,
        title: c.title,
        agentId: c.agentId,
        messageCount: c.messages.length,
        lastMessage: c.messages.length > 0 ? c.messages[c.messages.length - 1].content?.slice(0, 50) : null,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt
      }))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  // 删除会话
  delete(id) {
    if (!this.conversations.has(id)) return false;
    this.conversations.delete(id);
    this.save();
    return true;
  }

  // 添加消息
  addMessage(id, message) {
    const conv = this.conversations.get(id);
    if (!conv) return null;

    const msg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: message.role,
      content: message.content,
      tool_calls: message.tool_calls || undefined,
      tool_call_id: message.tool_call_id || undefined,
      timestamp: new Date().toISOString()
    };

    conv.messages.push(msg);
    conv.updatedAt = new Date().toISOString();

    // 自动生成标题（取第一条用户消息）
    if (conv.messages.filter(m => m.role === 'user').length === 1 && message.role === 'user') {
      conv.title = message.content.slice(0, 30) + (message.content.length > 30 ? '...' : '');
    }

    this.save();
    return msg;
  }

  // 获取上下文（截断到窗口大小）
  getContext(id) {
    const conv = this.conversations.get(id);
    if (!conv) return [];

    const messages = conv.messages.slice(-this.maxContextMessages);
    return messages.map(m => {
      const msg = { role: m.role, content: m.content };
      if (m.tool_calls) msg.tool_calls = m.tool_calls;
      if (m.tool_call_id) msg.tool_call_id = m.tool_call_id;
      return msg;
    });
  }
}

module.exports = { ConversationManager };
