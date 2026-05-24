/**
 * 记忆系统
 * 短期记忆：当前会话上下文（内存）
 * 长期记忆：跨会话的用户偏好和关键信息（持久化）
 */

const fs = require('fs');
const path = require('path');

class MemoryManager {
  constructor() {
    this.shortTerm = new Map(); // conversationId -> messages[]
    this.longTerm = { users: {} }; // 持久化的长期记忆
    this.memoryPath = path.join(__dirname, '..', 'data', 'memory.json');
    this.loadLongTerm();
  }

  // ─── 短期记忆 ───
  addShortTerm(conversationId, entry) {
    if (!this.shortTerm.has(conversationId)) {
      this.shortTerm.set(conversationId, []);
    }
    const memories = this.shortTerm.get(conversationId);
    memories.push({
      ...entry,
      timestamp: new Date().toISOString()
    });
    // 保留最近 50 条
    if (memories.length > 50) {
      memories.splice(0, memories.length - 50);
    }
  }

  getShortTerm(conversationId, limit = 10) {
    const memories = this.shortTerm.get(conversationId) || [];
    return memories.slice(-limit);
  }

  // ─── 长期记忆 ───
  loadLongTerm() {
    try {
      if (fs.existsSync(this.memoryPath)) {
        const data = fs.readFileSync(this.memoryPath, 'utf8');
        this.longTerm = JSON.parse(data);
      }
    } catch (err) {
      console.error('加载长期记忆失败:', err.message);
      this.longTerm = { users: {} };
    }
  }

  saveLongTerm() {
    try {
      fs.writeFileSync(this.memoryPath, JSON.stringify(this.longTerm, null, 2), 'utf8');
    } catch (err) {
      console.error('保存长期记忆失败:', err.message);
    }
  }

  // 添加长期记忆
  addLongTerm(userId, key, value) {
    if (!this.longTerm.users[userId]) {
      this.longTerm.users[userId] = {};
    }
    this.longTerm.users[userId][key] = {
      value,
      updatedAt: new Date().toISOString()
    };
    this.saveLongTerm();
  }

  // 获取长期记忆
  getLongTerm(userId, key) {
    const userMem = this.longTerm.users[userId];
    if (!userMem) return null;
    return userMem[key] || null;
  }

  // 获取用户所有长期记忆
  getAllLongTerm(userId) {
    return this.longTerm.users[userId] || {};
  }

  // 搜索记忆
  search(userId, keyword) {
    const userMem = this.longTerm.users[userId] || {};
    const results = [];
    for (const [key, entry] of Object.entries(userMem)) {
      if (key.includes(keyword) || String(entry.value).includes(keyword)) {
        results.push({ key, ...entry });
      }
    }
    return results;
  }
}

module.exports = { MemoryManager };
