const config = {
  port: process.env.PORT || 3000,
  host: process.env.HOST || '0.0.0.0',
  zaiApiUrl: process.env.ZAI_API_URL || 'https://chat.z.ai/api',
  proxyUrl: process.env.PROXY_URL || '',
  timezone: process.env.TZ || 'Asia/Shanghai',
  zaiSecret: process.env.ZAI_SECRET || 'junjie',
  environment: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
  userAgent: process.env.USER_AGENT || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  anonymous: process.env.ANONYMOUS === 'true' || false
};

module.exports = config;