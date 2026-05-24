/**
 * 应用主逻辑
 * 管理会话、消息发送、UI 交互
 */

const App = {
  currentConversationId: null,
  isSending: false,

  // 初始化
  async init() {
    this.bindEvents();
    await this.loadAgents();
    await this.loadConversations();
    this.autoResizeTextarea();
  },

  // 绑定事件
  bindEvents() {
    // 新建对话
    document.getElementById('btnNewChat').addEventListener('click', () => this.createConversation());

    // 发送消息
    document.getElementById('btnSend').addEventListener('click', () => this.sendMessage());

    // 输入框事件
    const input = document.getElementById('messageInput');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    input.addEventListener('input', () => {
      document.getElementById('charCount').textContent = input.value.length;
    });

    // 删除对话
    document.getElementById('btnDeleteChat').addEventListener('click', () => this.deleteCurrentConversation());

    // 欢迎按钮
    document.querySelectorAll('.welcome-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const prompt = btn.dataset.prompt;
        document.getElementById('messageInput').value = prompt;
        this.sendMessage();
      });
    });

    // 移动端菜单
    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });

    // 点击消息区域关闭侧边栏
    document.getElementById('chatMessages').addEventListener('click', () => {
      document.getElementById('sidebar').classList.remove('open');
    });
  },

  // 加载 Agent 列表
  async loadAgents() {
    try {
      const res = await API.getAgents();
      const select = document.getElementById('agentSelect');
      select.innerHTML = res.agents.map(a =>
        `<option value="${a.id}">${a.name}</option>`
      ).join('');
    } catch (err) {
      console.error('加载 Agent 列表失败:', err);
    }
  },

  // 加载会话列表
  async loadConversations() {
    try {
      const res = await API.getConversations();
      const list = document.getElementById('conversationList');
      list.innerHTML = res.conversations.map(c => `
        <div class="conv-item ${c.id === this.currentConversationId ? 'active' : ''}" data-id="${c.id}">
          <span class="conv-title">${this.escapeHtml(c.title)}</span>
          <button class="conv-delete" data-id="${c.id}" title="删除">×</button>
        </div>
      `).join('');

      // 绑定点击事件
      list.querySelectorAll('.conv-item').forEach(item => {
        item.addEventListener('click', (e) => {
          if (e.target.classList.contains('conv-delete')) return;
          this.loadConversation(item.dataset.id);
        });
      });

      // 绑定删除事件
      list.querySelectorAll('.conv-delete').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.deleteConversation(btn.dataset.id);
        });
      });
    } catch (err) {
      console.error('加载会话列表失败:', err);
    }
  },

  // 创建新会话
  async createConversation() {
    try {
      const agentId = document.getElementById('agentSelect').value;
      const res = await API.createConversation(agentId);
      this.currentConversationId = res.conversation.id;
      document.getElementById('chatTitle').textContent = res.conversation.title;
      document.getElementById('chatMessages').innerHTML = '';
      this.showWelcome();
      await this.loadConversations();
    } catch (err) {
      alert('创建会话失败: ' + err.message);
    }
  },

  // 加载会话
  async loadConversation(id) {
    try {
      const res = await API.getConversation(id);
      this.currentConversationId = id;
      document.getElementById('chatTitle').textContent = res.conversation.title;

      const container = document.getElementById('chatMessages');
      container.innerHTML = '';

      if (res.conversation.messages.length === 0) {
        this.showWelcome();
      } else {
        document.getElementById('welcomeScreen')?.remove();
        for (const msg of res.conversation.messages) {
          if (msg.role === 'system') continue;
          const el = Chat.createMessageElement(msg.role, msg.content);
          container.appendChild(el);
        }
        this.scrollToBottom();
      }

      await this.loadConversations();
    } catch (err) {
      alert('加载会话失败: ' + err.message);
    }
  },

  // 发送消息
  async sendMessage() {
    if (this.isSending) return;

    const input = document.getElementById('messageInput');
    const content = input.value.trim();
    if (!content) return;

    // 如果没有会话，先创建
    if (!this.currentConversationId) {
      await this.createConversation();
    }

    // 清空输入
    input.value = '';
    document.getElementById('charCount').textContent = '0';
    this.autoResizeTextarea();

    // 移除欢迎屏幕
    document.getElementById('welcomeScreen')?.remove();

    // 显示用户消息
    const container = document.getElementById('chatMessages');
    const userMsg = Chat.createMessageElement('user', content);
    container.appendChild(userMsg);
    this.scrollToBottom();

    // 显示打字指示器
    const typing = Chat.createTypingIndicator();
    container.appendChild(typing);
    this.scrollToBottom();

    this.isSending = true;
    document.getElementById('btnSend').disabled = true;

    try {
      let assistantContent = '';
      let toolCalls = [];
      let currentBubble = null;

      await API.sendMessage(this.currentConversationId, content, (chunk) => {
        if (chunk.type === 'text') {
          if (!currentBubble) {
            // 移除打字指示器，创建助手消息
            typing.remove();
            const assistantMsg = Chat.createMessageElement('assistant', '');
            container.appendChild(assistantMsg);
            currentBubble = assistantMsg.querySelector('.bubble');
          }
          assistantContent += chunk.text;
          currentBubble.innerHTML = Chat.renderMarkdown(assistantContent);
          this.scrollToBottom();

        } else if (chunk.type === 'tool_call') {
          toolCalls.push(chunk.toolCall);
          // 显示工具调用提示
          typing.remove();
          const toolMsg = Chat.createToolCallMessage(chunk.toolCall);
          container.appendChild(toolMsg);
          this.scrollToBottom();

        } else if (chunk.type === 'tool_executing') {
          // 工具执行中

        } else if (chunk.type === 'tool_result') {
          // 工具返回结果

        } else if (chunk.type === 'error') {
          typing.remove();
          const errorMsg = Chat.createMessageElement('assistant', `错误: ${chunk.message}`);
          container.appendChild(errorMsg);

        } else if (chunk.type === 'done') {
          // 完成
        }
      });

      this.scrollToBottom();
      await this.loadConversations();

    } catch (err) {
      typing.remove();
      const errorMsg = Chat.createMessageElement('assistant', `发送失败: ${err.message}`);
      container.appendChild(errorMsg);
    } finally {
      this.isSending = false;
      document.getElementById('btnSend').disabled = false;
    }
  },

  // 删除会话
  async deleteConversation(id) {
    if (!confirm('确定要删除这个对话吗？')) return;

    try {
      await API.deleteConversation(id);
      if (this.currentConversationId === id) {
        this.currentConversationId = null;
        document.getElementById('chatTitle').textContent = '选择或创建一个对话';
        document.getElementById('chatMessages').innerHTML = '';
        this.showWelcome();
      }
      await this.loadConversations();
    } catch (err) {
      alert('删除失败: ' + err.message);
    }
  },

  // 删除当前会话
  async deleteCurrentConversation() {
    if (!this.currentConversationId) return;
    await this.deleteConversation(this.currentConversationId);
  },

  // 显示欢迎屏幕
  showWelcome() {
    const container = document.getElementById('chatMessages');
    if (document.getElementById('welcomeScreen')) return;

    const welcome = document.createElement('div');
    welcome.className = 'welcome-screen';
    welcome.id = 'welcomeScreen';
    welcome.innerHTML = `
      <div class="welcome-icon">🤖</div>
      <h2>AI Agent OS</h2>
      <p>智能对话助手框架</p>
      <div class="welcome-actions">
        <button class="welcome-btn" data-prompt="你好，介绍一下你自己">👋 了解我</button>
        <button class="welcome-btn" data-prompt="今天几号，星期几？">📅 今天日期</button>
        <button class="welcome-btn" data-prompt="帮我计算 123 * 456">🔢 数学计算</button>
        <button class="welcome-btn" data-prompt="用 Markdown 写一个简单的 Python Hello World">💻 写代码</button>
      </div>
    `;
    container.appendChild(welcome);

    // 重新绑定欢迎按钮事件
    welcome.querySelectorAll('.welcome-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('messageInput').value = btn.dataset.prompt;
        this.sendMessage();
      });
    });
  },

  // 滚动到底部
  scrollToBottom() {
    const container = document.getElementById('chatMessages');
    container.scrollTop = container.scrollHeight;
  },

  // 自动调整输入框高度
  autoResizeTextarea() {
    const textarea = document.getElementById('messageInput');
    textarea.addEventListener('input', () => {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 150) + 'px';
    });
  },

  // HTML 转义
  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};

// 启动应用
document.addEventListener('DOMContentLoaded', () => App.init());
