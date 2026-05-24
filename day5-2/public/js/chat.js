/**
 * 聊天组件
 * 处理消息渲染、Markdown 解析、流式输出
 */

const Chat = {
  // 渲染 Markdown 为 HTML
  renderMarkdown(text) {
    if (!text) return '';

    let html = text
      // 代码块
      .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code class="lang-$1">$2</code></pre>')
      // 行内代码
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      // 标题
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      // 粗体和斜体
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      // 链接
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      // 引用
      .replace(/^> (.*$)/gim, '<blockquote>$1</blockquote>')
      // 无序列表
      .replace(/^[\-\*]\s(.*$)/gim, '<li>$1</li>')
      // 有序列表
      .replace(/^\d+\.\s(.*$)/gim, '<li>$1</li>')
      // 分割线
      .replace(/^---$/gim, '<hr>')
      // 段落（双换行）
      .replace(/\n\n/g, '</p><p>')
      // 单换行
      .replace(/\n/g, '<br>');

    // 包裹列表项
    html = html.replace(/(<li>.*?<\/li>)/gs, '<ul>$1</ul>');
    // 合并相邻 ul
    html = html.replace(/<\/ul>\s*<ul>/g, '');

    return `<p>${html}</p>`;
  },

  // 创建消息元素
  createMessageElement(role, content, toolCalls) {
    const div = document.createElement('div');
    div.className = `message ${role}`;

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = role === 'user' ? '👤' : '🤖';

    const bubble = document.createElement('div');
    bubble.className = 'bubble';

    if (toolCalls && toolCalls.length > 0) {
      const toolInfo = document.createElement('div');
      toolInfo.className = 'tool-call-info';
      toolInfo.textContent = `🔧 调用工具: ${toolCalls.map(tc => tc.function?.name || tc.name).join(', ')}`;
      bubble.appendChild(toolInfo);
    }

    if (role === 'user') {
      bubble.textContent = content;
    } else {
      bubble.innerHTML = this.renderMarkdown(content);
    }

    div.appendChild(avatar);
    div.appendChild(bubble);
    return div;
  },

  // 创建打字指示器
  createTypingIndicator() {
    const div = document.createElement('div');
    div.className = 'message assistant';
    div.id = 'typingIndicator';

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '🤖';

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.innerHTML = '<div class="typing-indicator"><span></span><span></span><span></span></div>';

    div.appendChild(avatar);
    div.appendChild(bubble);
    return div;
  },

  // 创建工具调用提示
  createToolCallMessage(toolCall) {
    const div = document.createElement('div');
    div.className = 'message assistant';

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '🔧';

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.innerHTML = `<div class="tool-call-info">正在调用工具: <strong>${toolCall.function?.name || toolCall.name}</strong>...</div>`;

    div.appendChild(avatar);
    div.appendChild(bubble);
    return div;
  },

  // 简单的 Markdown 转义（用于流式输出时的中间状态）
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};
