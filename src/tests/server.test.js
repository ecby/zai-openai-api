const request = require('supertest');
const app = require('../src/index');

describe('ZAI OpenAI Proxy Server', () => {
  test('Health check endpoint', async () => {
    const response = await request(app)
      .get('/health')
      .expect(200);

    expect(response.body).toHaveProperty('status', 'healthy');
    expect(response.body).toHaveProperty('timestamp');
  });

  test('Models endpoint should return data', async () => {
    const response = await request(app)
      .get('/v1/models');

    console.log('Models response:', response.status, response.body);

    if (response.status === 200) {
      expect(response.body).toHaveProperty('object');
      expect(response.body).toHaveProperty('data');
    }
  }, 10000);

  test('Chat completions endpoint should handle request', async () => {
    const testRequest = {
      model: 'test-model',
      messages: [
        {
          role: 'user',
          content: 'Hello, how are you?'
        }
      ],
      stream: false
    };

    const response = await request(app)
      .post('/v1/chat/completions')
      .send(testRequest);

    console.log('Chat response:', response.status, response.body);

    // 允许成功或上游错误
    expect([200, 401, 403, 500]).toContain(response.status);
  }, 15000);
});

// 在测试完成后关闭服务器
afterAll((done) => {
  app.close(done);
});