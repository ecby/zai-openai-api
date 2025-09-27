FROM node:18-alpine

# 安装必要的系统依赖
RUN apk add --no-cache tzdata

WORKDIR /app

# 复制 package.json 和 package-lock.json
COPY package*.json ./

# 安装依赖（包括可选依赖）
RUN npm ci --include=optional --only=production

# 复制源代码
COPY src/ ./src/

# 创建非 root 用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# 切换到非 root 用户
USER nodejs

# 暴露端口
EXPOSE 3000

# 设置环境变量
ENV NODE_ENV=production

# 启动应用
CMD ["node", "src/index.js"]
