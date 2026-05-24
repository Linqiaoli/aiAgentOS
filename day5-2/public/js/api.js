/**
 * API 请求封装
 */

const API = {
  BASE_URL: '/api',

  async request(endpoint, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    const config = { ...options, headers };

    const response = await fetch(`${this.BASE_URL}${endpoint}`, config);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || '请求失败');
    }
    return data;
  },

  // Agent
  async getAgents() {
    return this.request('/agents');
  },

  // 工具
  async getTools() {
    return this.request('/tools');
  },

  // 会话
  async createConversation(agentId, title) {
    return this.request('/conversations', {
      method: 'POST',
      body: JSON.stringify({ agentId, title })
    });
  },

  async getConversations() {
    return this.request('/conversations');
  },

  async getConversation(id) {
    return this.request(`/conversations/${id}`);
  },

  async deleteConversation(id) {
    return this.request(`/conversations/${id}`, { method: 'DELETE' });
  },

  // 发送消息（SSE 流式）
  async sendMessage(conversationId, content, onChunk) {
    const response = await fetch(`${this.BASE_URL}/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: '请求失败' }));
      throw new Error(error.message);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;

        try {
          const data = JSON.parse(trimmed.slice(5).trim());
          onChunk(data);
          if (data.type === 'done') return;
        } catch (e) {
          // 解析失败，跳过
        }
      }
    }
  }
};
