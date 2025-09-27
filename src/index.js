require('dotenv').config();
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { formatLocalTime } = require('./utils/time');

const app = express();

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use((req, res, next) => {
  req.startTime = Date.now();
  const originalSend = res.send;
  const originalJson = res.json;
  const originalEnd = res.end;

  res.send = function(...args) {
    logRequest(req, res);
    return originalSend.apply(this, args);
  };

  res.json = function(...args) {
    logRequest(req, res);
    return originalJson.apply(this, args);
  };

  res.end = function(...args) {
    logRequest(req, res);
    return originalEnd.apply(this, args);
  };

  next();
});

function logRequest(req, res) {
  if (res._logged) return; // 避免重复日志
  res._logged = true;

  const duration = Date.now() - req.startTime;
  const upstreamStatus = res.locals.upstreamStatus || '-';
  console.log(`${formatLocalTime()} - ${req.method} ${req.path} - ${upstreamStatus} ${duration}ms`);
}

const openaiController = require('./controllers/openai');
app.use('/v1', openaiController);

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: formatLocalTime() });
});

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: {
      message: err.message || 'Internal Server Error',
      type: 'server_error'
    }
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: {
      message: 'Not Found',
      type: 'invalid_request_error'
    }
  });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`ZAI OpenAI Proxy Server running on ${config.host}:${config.port}`);
  console.log(`Environment: ${config.environment}`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = app;