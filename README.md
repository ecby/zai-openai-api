# ZAI OpenAI 代理服务器

将 ZAI API 转换为标准 OpenAI API 格式的代理服务器。

## 功能特性

- ✅ 提供标准的 OpenAI API 接口
- ✅ 支持 `/v1/chat/completions` 端点
- ✅ 支持流式和非流式响应
- ✅ 自动处理签名验证
- ✅ 支持 `/v1/models` 端点

## 快速开始

### 安装依赖

```bash
npm install
```

### 配置环境变量

复制环境变量示例文件：

```bash
cp .env.example .env
```

### 启动服务器

```bash
# 开发模式
npm run dev

# 生产模式
npm start
```

服务器将在 `http://localhost:3000` 启动。

## Docker 部署

### 构建镜像

```bash
docker build -t zai-openai-api .
```

### 运行容器

```bash
# 基本运行
docker run -p 3000:3000 zai-openai-api

# 使用环境变量
docker run -p 3000:3000 \
  -e ZAI_SECRET=your_secret_key \
  -e TZ=Asia/Shanghai \
  -e PROXY_URL=http://your-proxy:8080 \
  zai-openai-api

# 使用 docker-compose
docker-compose up -d
```

### docker-compose.yml 示例

```yaml
version: '3.8'
services:
  zai-proxy:
    build: .
    ports:
      - "3000:3000"
    environment:
      - PORT=3000
      - TZ=Asia/Shanghai
      - PROXY_URL=  # 可选
    restart: unless-stopped
```

## API 使用

### 聊天完成接口

```bash
curl -X POST http://localhost:3000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "glm-4-flash",
    "messages": [{"role": "user", "content": "你好"}],
    "stream": false
  }'
```

### 流式响应

```bash
curl -X POST http://localhost:3000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "glm-4-flash",
    "messages": [{"role": "user", "content": "写一首诗"}],
    "stream": true
  }'
```

### 获取模型列表

```bash
curl http://localhost:3000/v1/models
```

## 项目结构

```
src/
├── index.js              # 服务器入口文件
├── config/               # 配置文件
├── controllers/          # 控制器
│   └── openai.js        # OpenAI API 控制器
└── transformers/         # 转换器
    └── zai.js           # ZAI 转换器（复用原插件）
```

## 环境变量

| 变量名 | 默认值                   | 说明 |
|--------|-----------------------|------|
| PORT | 3000                  | 服务器端口 |
| HOST | 0.0.0.0               | 服务器主机 |
| ZAI_API_URL | https://chat.z.ai/api | ZAI API 地址 |
| PROXY_URL | 空                     | 代理服务器地址（可选，如 http://proxy:8080） |
| TZ | Asia/Shanghai         | 时区设置 |
| NODE_ENV | development           | 运行环境 |

## 测试

```bash
npm test
```

## 许可证

MIT