/**
 * AI Agent OS - 管理后台主逻辑
 */

(function () {
  const API = '/api';
  let token = localStorage.getItem('admin_token');
  let currentUser = null;

  // ────────── 工具函数 ──────────

  function escapeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }

  function formatTime(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('zh-CN', { hour12: false });
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return bytes.toFixed(1) + ' ' + units[i];
  }

  function formatDuration(ms) {
    if (!ms) return '0ms';
    if (ms < 1000) return Math.round(ms) + 'ms';
    return (ms / 1000).toFixed(1) + 's';
  }

  function formatUptime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return h + '小时' + m + '分钟';
    return m + '分钟';
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;

    const res = await fetch(API + path, { ...options, headers });
    const data = await res.json();

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        logout();
      }
      throw new Error(data.message || '请求失败');
    }
    return data;
  }

  function showToast(message, type = 'info') {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // ────────── 登录 ──────────

  function initLogin() {
    const form = document.getElementById('loginForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('loginUsername').value.trim();
      const password = document.getElementById('loginPassword').value;

      try {
        const data = await api('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
        token = data.token;
        localStorage.setItem('admin_token', token);
        currentUser = data.user;
        showAdmin();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function logout() {
    token = null;
    currentUser = null;
    localStorage.removeItem('admin_token');
    document.getElementById('loginPage').style.display = '';
    document.getElementById('adminApp').style.display = 'none';
  }

  async function showAdmin() {
    if (!currentUser) {
      try {
        const data = await api('/auth/me');
        currentUser = data.user;
      } catch {
        logout();
        return;
      }
    }

    if (currentUser.role !== 'admin') {
      showToast('需要管理员权限', 'error');
      logout();
      return;
    }

    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('adminApp').style.display = '';
    document.getElementById('adminUsername').textContent = currentUser.username;
    loadPage('monitor');
  }

  // ────────── 页面导航 ──────────

  function initNav() {
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const page = item.dataset.page;
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        document.querySelectorAll('.admin-page').forEach(p => p.classList.remove('active'));
        document.getElementById('page-' + page).classList.add('active');
        loadPage(page);
      });
    });

    document.getElementById('btnLogout').addEventListener('click', logout);
    document.getElementById('modalClose').addEventListener('click', closeModal);
    document.querySelector('.modal-overlay').addEventListener('click', closeModal);
  }

  function loadPage(page) {
    switch (page) {
      case 'monitor': loadMonitor(); break;
      case 'users': loadUsers(); break;
      case 'agents': loadAgents(); break;
      case 'data': loadData(); break;
    }
  }

  function openModal(title, bodyHTML) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHTML;
    document.getElementById('modal').style.display = '';
  }

  function closeModal() {
    document.getElementById('modal').style.display = 'none';
  }

  // ────────── 系统监控 ──────────

  let monitorTimer = null;

  async function loadMonitor() {
    try {
      const [overview, apiStats, realtime] = await Promise.all([
        api('/admin/monitor/overview'),
        api('/admin/monitor/api-stats?days=7'),
        api('/admin/monitor/realtime')
      ]);

      renderMonitorStats(overview.stats);
      renderApiChart(apiStats.daily);
      renderRealtime(realtime.realtime);

      if (monitorTimer) clearInterval(monitorTimer);
      monitorTimer = setInterval(async () => {
        try {
          const rt = await api('/admin/monitor/realtime');
          renderRealtime(rt.realtime);
        } catch {}
      }, 10000);
    } catch (err) {
      showToast('加载监控数据失败: ' + err.message, 'error');
    }
  }

  function renderMonitorStats(stats) {
    const grid = document.getElementById('monitorStats');
    grid.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">总用户数</div>
        <div class="stat-value">${stats.total_users || 0}</div>
        <div class="stat-change positive">活跃: ${stats.active_users || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">总对话数</div>
        <div class="stat-value">${stats.total_conversations || 0}</div>
        <div class="stat-change positive">今日: ${stats.today_conversations || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">总消息数</div>
        <div class="stat-value">${stats.total_messages || 0}</div>
        <div class="stat-change positive">今日: ${stats.today_messages || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">活跃 Agent</div>
        <div class="stat-value">${stats.active_agents || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">工具调用次数</div>
        <div class="stat-value">${stats.total_tool_calls || 0}</div>
        <div class="stat-change positive">今日: ${stats.today_tool_calls || 0}</div>
      </div>
    `;
  }

  function renderApiChart(daily) {
    const chart = document.getElementById('apiChart');
    if (!daily || daily.length === 0) {
      chart.innerHTML = '<div class="empty-state"><p>暂无数据</p></div>';
      return;
    }

    const maxCalls = Math.max(...daily.map(d => d.calls), 1);
    chart.innerHTML = daily.map(d => {
      const height = Math.max((d.calls / maxCalls) * 160, 10);
      const label = d.date ? d.date.slice(5) : '';
      return `<div class="chart-bar" style="height:${height}px" data-label="${label}" data-value="${d.calls}"></div>`;
    }).join('');
  }

  function renderRealtime(rt) {
    const el = document.getElementById('realtimeStats');
    el.innerHTML = `
      <div class="realtime-item">
        <span class="label">运行时间</span>
        <span class="value">${formatUptime(rt.server.uptime)}</span>
      </div>
      <div class="realtime-item">
        <span class="label">内存使用</span>
        <span class="value">${formatBytes(rt.server.memory.heapUsed)} / ${formatBytes(rt.server.memory.heapTotal)}</span>
      </div>
      <div class="realtime-item">
        <span class="label">CPU 负载</span>
        <span class="value">${rt.server.cpu.load1.toFixed(2)}</span>
      </div>
      <div class="realtime-item">
        <span class="label">近5分钟 API 调用</span>
        <span class="value">${rt.api.recentCalls}</span>
      </div>
      <div class="realtime-item">
        <span class="label">平均响应时间</span>
        <span class="value">${formatDuration(rt.api.avgDuration)}</span>
      </div>
      <div class="realtime-item">
        <span class="label">活跃会话</span>
        <span class="value">${rt.activeSessions}</span>
      </div>
    `;
  }

  // ────────── 用户管理 ──────────

  let usersPage = 1;
  let usersSearch = '';

  async function loadUsers(page) {
    if (page) usersPage = page;
    try {
      const params = new URLSearchParams({ page: usersPage, limit: 15 });
      if (usersSearch) params.set('keyword', usersSearch);

      const data = await api('/admin/users?' + params);
      renderUsersTable(data.users);
      renderPagination('usersPagination', data.pagination, (p) => loadUsers(p));
    } catch (err) {
      showToast('加载用户失败: ' + err.message, 'error');
    }
  }

  function renderUsersTable(users) {
    const tbody = document.getElementById('usersTableBody');
    if (!users || users.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">暂无用户数据</td></tr>';
      return;
    }

    tbody.innerHTML = users.map(u => `
      <tr>
        <td>${u.id}</td>
        <td>${escapeHTML(u.username)}</td>
        <td><span class="badge badge-${u.role}">${u.role === 'admin' ? '管理员' : '普通用户'}</span></td>
        <td>${escapeHTML(u.email || '-')}</td>
        <td><span class="badge badge-${u.status}">${u.status === 'active' ? '正常' : '禁用'}</span></td>
        <td>${formatTime(u.created_at)}</td>
        <td>
          <div class="actions">
            <button class="action-btn" onclick="admin.editUser(${u.id})">编辑</button>
            <button class="action-btn" onclick="admin.toggleUserStatus(${u.id}, '${u.status}')">
              ${u.status === 'active' ? '禁用' : '启用'}
            </button>
            <button class="action-btn" onclick="admin.resetPassword(${u.id})">重置密码</button>
            ${u.role !== 'admin' ? `<button class="action-btn danger" onclick="admin.deleteUser(${u.id})">删除</button>` : ''}
          </div>
        </td>
      </tr>
    `).join('');
  }

  async function editUser(id) {
    try {
      const data = await api('/admin/users/' + id);
      const user = data.user;
      openModal('编辑用户', `
        <form id="editUserForm">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" value="${escapeHTML(user.username)}" disabled>
          </div>
          <div class="form-group">
            <label>邮箱</label>
            <input type="email" id="editEmail" value="${escapeHTML(user.email || '')}">
          </div>
          <div class="form-group">
            <label>角色</label>
            <select id="editRole">
              <option value="user" ${user.role === 'user' ? 'selected' : ''}>普通用户</option>
              <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>管理员</option>
            </select>
          </div>
          <button type="submit" class="btn-primary">保存</button>
        </form>
      `);

      document.getElementById('editUserForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await api('/admin/users/' + id, {
            method: 'PUT',
            body: JSON.stringify({
              email: document.getElementById('editEmail').value,
              role: document.getElementById('editRole').value
            })
          });
          showToast('用户更新成功', 'success');
          closeModal();
          loadUsers();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function toggleUserStatus(id, currentStatus) {
    const newStatus = currentStatus === 'active' ? 'disabled' : 'active';
    try {
      await api('/admin/users/' + id + '/status', {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      showToast('用户已' + (newStatus === 'active' ? '启用' : '禁用'), 'success');
      loadUsers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function resetPassword(id) {
    if (!confirm('确定要重置该用户密码为 123456 吗？')) return;
    try {
      await api('/admin/users/' + id + '/password', {
        method: 'PUT',
        body: JSON.stringify({ newPassword: '123456' })
      });
      showToast('密码已重置为 123456', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteUser(id) {
    if (!confirm('确定要删除该用户吗？此操作不可恢复。')) return;
    try {
      await api('/admin/users/' + id, { method: 'DELETE' });
      showToast('用户已删除', 'success');
      loadUsers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function initUserSearch() {
    const input = document.getElementById('userSearch');
    let timer;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        usersSearch = input.value.trim();
        usersPage = 1;
        loadUsers();
      }, 300);
    });

    document.getElementById('btnAddUser').addEventListener('click', () => {
      openModal('新增用户', `
        <form id="addUserForm">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" id="newUsername" required>
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" id="newPassword" value="123456">
          </div>
          <div class="form-group">
            <label>邮箱</label>
            <input type="email" id="newEmail">
          </div>
          <div class="form-group">
            <label>角色</label>
            <select id="newRole">
              <option value="user">普通用户</option>
              <option value="admin">管理员</option>
            </select>
          </div>
          <button type="submit" class="btn-primary">创建</button>
        </form>
      `);

      document.getElementById('addUserForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await api('/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              username: document.getElementById('newUsername').value,
              password: document.getElementById('newPassword').value,
              email: document.getElementById('newEmail').value,
              role: document.getElementById('newRole').value
            })
          });
          showToast('用户创建成功', 'success');
          closeModal();
          loadUsers();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  // ────────── Agent 管理 ──────────

  async function loadAgents() {
    try {
      const data = await api('/admin/agents');
      renderAgentsGrid(data.agents);
    } catch (err) {
      showToast('加载 Agent 失败: ' + err.message, 'error');
    }
  }

  function renderAgentsGrid(agents) {
    const grid = document.getElementById('agentsGrid');
    if (!agents || agents.length === 0) {
      grid.innerHTML = '<div class="empty-state"><p>暂无 Agent</p></div>';
      return;
    }

    grid.innerHTML = agents.map(a => `
      <div class="agent-card">
        <div class="agent-card-header">
          <h3>${escapeHTML(a.name)}</h3>
          <span class="badge badge-${a.status}">${a.status === 'active' ? '启用' : '禁用'}</span>
        </div>
        <p class="agent-card-desc">${escapeHTML(a.description || '暂无描述')}</p>
        <div class="agent-card-meta">
          <span>模型: ${escapeHTML(a.model || '-')}</span>
          <span>工具: ${(a.tools || []).length}个</span>
        </div>
        <div class="agent-card-actions">
          <button class="action-btn" onclick="admin.editAgent(${a.id})">编辑</button>
          <button class="action-btn" onclick="admin.toggleAgentStatus(${a.id}, '${a.status}')">
            ${a.status === 'active' ? '禁用' : '启用'}
          </button>
          <button class="action-btn danger" onclick="admin.deleteAgent(${a.id})">删除</button>
        </div>
      </div>
    `).join('');
  }

  async function editAgent(id) {
    try {
      const data = await api('/admin/agents/' + id);
      const agent = data.agent;
      showAgentModal(agent);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function showAgentModal(agent = null) {
    const isNew = !agent;
    openModal(isNew ? '新增 Agent' : '编辑 Agent', `
      <form id="agentForm">
        <div class="form-group">
          <label>名称</label>
          <input type="text" id="agentName" value="${escapeHTML(agent?.name || '')}" required>
        </div>
        <div class="form-group">
          <label>描述</label>
          <input type="text" id="agentDesc" value="${escapeHTML(agent?.description || '')}">
        </div>
        <div class="form-group">
          <label>模型</label>
          <select id="agentModel">
            <option value="qwen-max" ${agent?.model === 'qwen-max' ? 'selected' : ''}>通义千问 Max</option>
            <option value="qwen-plus" ${agent?.model === 'qwen-plus' ? 'selected' : ''}>通义千问 Plus</option>
            <option value="qwen-turbo" ${agent?.model === 'qwen-turbo' ? 'selected' : ''}>通义千问 Turbo</option>
          </select>
        </div>
        <div class="form-group">
          <label>系统提示词</label>
          <textarea id="agentPrompt" rows="4">${escapeHTML(agent?.system_prompt || '')}</textarea>
        </div>
        <button type="submit" class="btn-primary">${isNew ? '创建' : '保存'}</button>
      </form>
    `);

    document.getElementById('agentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        name: document.getElementById('agentName').value,
        description: document.getElementById('agentDesc').value,
        model: document.getElementById('agentModel').value,
        system_prompt: document.getElementById('agentPrompt').value
      };

      try {
        if (isNew) {
          await api('/admin/agents', { method: 'POST', body: JSON.stringify(body) });
          showToast('Agent 创建成功', 'success');
        } else {
          await api('/admin/agents/' + agent.id, { method: 'PUT', body: JSON.stringify(body) });
          showToast('Agent 更新成功', 'success');
        }
        closeModal();
        loadAgents();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function toggleAgentStatus(id, currentStatus) {
    const newStatus = currentStatus === 'active' ? 'disabled' : 'active';
    try {
      await api('/admin/agents/' + id + '/status', {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      showToast('Agent 已' + (newStatus === 'active' ? '启用' : '禁用'), 'success');
      loadAgents();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteAgent(id) {
    if (!confirm('确定要删除该 Agent 吗？')) return;
    try {
      await api('/admin/agents/' + id, { method: 'DELETE' });
      showToast('Agent 已删除', 'success');
      loadAgents();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function initAgentActions() {
    document.getElementById('btnAddAgent').addEventListener('click', () => showAgentModal());
  }

  // ────────── 数据仓库 ──────────

  let dataPage = 1;
  let dataType = 'conversations';

  async function loadData(page) {
    if (page) dataPage = page;
    dataType = document.getElementById('dataType').value;

    try {
      let endpoint, columns, renderRow;

      if (dataType === 'conversations') {
        endpoint = '/admin/data/conversations?page=' + dataPage + '&limit=20';
        columns = ['ID', '标题', '用户', 'Agent', '消息数', '创建时间'];
        renderRow = (item) => `
          <td>${item.id}</td>
          <td>${escapeHTML(item.title || '未命名')}</td>
          <td>${escapeHTML(item.username || '-')}</td>
          <td>${escapeHTML(item.agent_name || '-')}</td>
          <td>${item.message_count || 0}</td>
          <td>${formatTime(item.created_at)}</td>
          <td><button class="action-btn" onclick="admin.viewConversation(${item.id})">查看</button></td>
        `;
      } else if (dataType === 'messages') {
        endpoint = '/admin/data/messages?page=' + dataPage + '&limit=50';
        columns = ['ID', '角色', '内容', '会话', '时间'];
        renderRow = (item) => `
          <td>${item.id}</td>
          <td><span class="badge badge-${item.role === 'user' ? 'user' : 'admin'}">${item.role}</span></td>
          <td>${escapeHTML((item.content || '').slice(0, 80))}${(item.content || '').length > 80 ? '...' : ''}</td>
          <td>${escapeHTML(item.conversation_title || '-')}</td>
          <td>${formatTime(item.created_at)}</td>
        `;
      } else {
        endpoint = '/admin/data/tool-logs?page=' + dataPage + '&limit=50';
        columns = ['ID', '工具', '状态', '耗时', '时间'];
        renderRow = (item) => `
          <td>${item.id}</td>
          <td>${escapeHTML(item.tool_name)}</td>
          <td><span class="badge badge-${item.status === 'success' ? 'success' : 'error'}">${item.status}</span></td>
          <td>${formatDuration(item.duration_ms)}</td>
          <td>${formatTime(item.created_at)}</td>
        `;
      }

      const data = await api(endpoint);
      renderDataTable(columns, data[dataType] || data.logs || [], renderRow);
      renderPagination('dataPagination', data.pagination, (p) => loadData(p));
    } catch (err) {
      showToast('加载数据失败: ' + err.message, 'error');
    }
  }

  function renderDataTable(columns, items, renderRow) {
    const thead = document.getElementById('dataTableHead');
    const tbody = document.getElementById('dataTableBody');

    thead.innerHTML = '<tr>' + columns.map(c => `<th>${c}</th>`).join('') + '<th>操作</th></tr>';

    if (!items || items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${columns.length + 1}" class="empty-state">暂无数据</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map(item => `<tr>${renderRow(item)}</tr>`).join('');
  }

  async function viewConversation(id) {
    try {
      const data = await api('/admin/data/conversations/' + id);
      const conv = data.conversation;
      const messages = conv.messages || [];

      openModal('对话详情 - ' + escapeHTML(conv.title || '未命名'), `
        <div style="margin-bottom:12px;font-size:13px;color:var(--text-secondary)">
          用户: ${escapeHTML(conv.username || '-')} | Agent: ${escapeHTML(conv.agent_name || '-')} | 创建: ${formatTime(conv.created_at)}
        </div>
        <div class="message-list">
          ${messages.length === 0 ? '<div class="empty-state">暂无消息</div>' :
          messages.map(m => `
            <div class="message-item ${m.role}">
              <div class="msg-role">${m.role === 'user' ? '用户' : '助手'}</div>
              <div class="msg-content">${escapeHTML(m.content || '')}</div>
            </div>
          `).join('')}
        </div>
      `);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function initDataActions() {
    document.getElementById('dataType').addEventListener('change', () => {
      dataPage = 1;
      loadData();
    });

    document.getElementById('btnExport').addEventListener('click', async () => {
      const type = document.getElementById('dataType').value;
      try {
        const url = API + '/admin/data/export?type=' + type + '&format=csv';
        const a = document.createElement('a');
        a.href = url;
        a.download = type + '_export.csv';
        // 需要带 token，所以用 fetch
        const res = await fetch(url, {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        const blob = await res.blob();
        a.href = URL.createObjectURL(blob);
        a.download = type + '_export.csv';
        a.click();
        showToast('导出成功', 'success');
      } catch (err) {
        showToast('导出失败: ' + err.message, 'error');
      }
    });
  }

  // ────────── 分页 ──────────

  function renderPagination(containerId, pagination, onPageChange) {
    const container = document.getElementById(containerId);
    if (!pagination || pagination.pages <= 1) {
      container.innerHTML = '';
      return;
    }

    const { page, pages } = pagination;
    let html = '';

    html += `<button ${page <= 1 ? 'disabled' : ''} onclick="this._fn(${page - 1})">上一页</button>`;

    const start = Math.max(1, page - 2);
    const end = Math.min(pages, page + 2);

    if (start > 1) {
      html += `<button onclick="this._fn(1)">1</button>`;
      if (start > 2) html += '<button disabled>...</button>';
    }

    for (let i = start; i <= end; i++) {
      html += `<button class="${i === page ? 'active' : ''}" onclick="this._fn(${i})">${i}</button>`;
    }

    if (end < pages) {
      if (end < pages - 1) html += '<button disabled>...</button>';
      html += `<button onclick="this._fn(${pages})">${pages}</button>`;
    }

    html += `<button ${page >= pages ? 'disabled' : ''} onclick="this._fn(${page + 1})">下一页</button>`;

    container.innerHTML = html;

    // 绑定事件
    container.querySelectorAll('button').forEach(btn => {
      btn._fn = onPageChange;
    });
  }

  // ────────── 初始化 ──────────

  function init() {
    initLogin();
    initNav();
    initUserSearch();
    initAgentActions();
    initDataActions();

    // 检查已有 token
    if (token) {
      showAdmin();
    }
  }

  // 暴露全局方法给 HTML onclick
  window.admin = {
    editUser,
    toggleUserStatus,
    resetPassword,
    deleteUser,
    editAgent,
    toggleAgentStatus,
    deleteAgent,
    viewConversation
  };

  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
