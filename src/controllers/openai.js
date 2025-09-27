const express = require('express');
const router = express.Router();
const ZAITransformer = require('../transformers/zai');
const config = require('../config');

const zaiTransformer = new ZAITransformer({
  zaiSecret: config.zaiSecret,
  timezone: config.timezone
});

// 代理配置
let proxyAgent = null;
if (config.proxyUrl) {
  try {
    const proxyUrl = new URL(config.proxyUrl);

    if (proxyUrl.protocol === 'http:') {
      const { HttpProxyAgent } = require('http-proxy-agent');
      proxyAgent = new HttpProxyAgent(config.proxyUrl);
    } else if (proxyUrl.protocol === 'https:') {
      const { HttpsProxyAgent } = require('https-proxy-agent');
      proxyAgent = new HttpsProxyAgent(config.proxyUrl);
    }

    if (proxyAgent) {
      console.log(`Proxy configured: ${config.proxyUrl}`);
    }
  } catch (error) {
    console.warn('Failed to configure proxy:', error.message);
    proxyAgent = null;
  }
}

// 封装 fetch 函数
async function fetchWithProxy(url, options = {}) {
  const fetchOptions = { ...options };

  if (proxyAgent) {
    fetchOptions.agent = proxyAgent;
  }

  return fetch(url, fetchOptions);
}

router.get('/models', async (req, res) => {
  try {
      const response = await fetchWithProxy(`${config.zaiApiUrl}/models`, {
      headers: {
        'User-Agent': config.userAgent,
        'Authorization': req.get('Authorization')
      }
    });

    res.locals.upstreamStatus = response.status;

    if (!response.ok) {
      throw new Error(`Upstream API error: ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Models API error:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch models',
        type: 'api_error'
      }
    });
  }
});

router.post('/chat/completions', async (req, res) => {
  try {
    const openaiRequest = req.body;

    if (!openaiRequest.messages || !Array.isArray(openaiRequest.messages)) {
      return res.status(400).json({
        error: {
          message: 'Messages array is required',
          type: 'invalid_request_error'
        }
      });
    }

    const authorizationHeader = req.get('Authorization');
    const token = authorizationHeader ? authorizationHeader.substring(7) : '';
    const context = { req: { body: openaiRequest } };
    const provider = {token: token}
    const transformedRequest = await zaiTransformer.transformRequestIn(openaiRequest, provider);

    if (config.logLevel === 'debug') {
      console.log('Transformed request URL:', transformedRequest.config.url.toString());
      console.log('Transformed request headers:', transformedRequest.config.headers);
      console.log('Transformed request body:', transformedRequest.body);
    }

    const upstreamResponse = await fetchWithProxy(transformedRequest.config.url, {
      method: 'POST',
      headers: transformedRequest.config.headers,
      body: JSON.stringify(transformedRequest.body)
    });

    res.locals.upstreamStatus = upstreamResponse.status;

    if (!upstreamResponse.ok) {
      const errorText = await upstreamResponse.text();
      console.error('Upstream API error:', upstreamResponse.status, errorText);
      return res.status(upstreamResponse.status).json({
        error: {
          message: `Upstream API error: ${upstreamResponse.status}`,
          type: 'api_error'
        }
      });
    }

    const finalResponse = await zaiTransformer.transformResponseOut(upstreamResponse, context);

    const contentType = finalResponse.headers.get('Content-Type');

    if (contentType?.includes('application/json')) {
      const jsonData = await finalResponse.json();
      res.json(jsonData);
    } else if (contentType?.includes('text/event-stream')) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const reader = finalResponse.body.getReader();
      const decoder = new TextDecoder();

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          res.write(chunk);
        }
      } finally {
        res.end();
      }
    } else {
      const text = await finalResponse.text();
      res.send(text);
    }

  } catch (error) {
    console.error('Chat completions error:', error);
    res.status(500).json({
      error: {
        message: error.message || 'Internal server error',
        type: 'api_error'
      }
    });
  }
});

module.exports = router;