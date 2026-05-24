/**
 * 网页搜索工具（模拟）
 * 实际项目中可接入搜索 API
 */

function register(registry) {
  registry.register({
    name: 'web_search',
    description: '搜索互联网获取实时信息，如新闻、天气、百科知识等',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: '搜索关键词'
        }
      },
      required: ['query']
    },
    async execute({ query }) {
      // 模拟搜索结果（实际项目接入 Bing/Google Search API）
      return {
        query: query,
        results: [
          {
            title: `关于"${query}"的搜索结果`,
            snippet: `这是关于"${query}"的模拟搜索结果。在实际项目中，这里会返回真实的网页摘要信息。要启用真实搜索，请接入搜索 API（如 Bing Search、Google Custom Search）。`,
            url: 'https://example.com'
          }
        ],
        note: '当前为模拟搜索，配置搜索 API 后可获取真实结果'
      };
    }
  });
}

module.exports = { register };
