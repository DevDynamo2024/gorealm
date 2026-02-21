# 弈境 (Go Master)

在线围棋对弈平台，支持实时联网对局、好友邀请、排行榜等功能。

**线上地址**: https://go-master.pages.dev

## 技术栈

- **前端**: React 19 + TypeScript + Vite + Zustand
- **后端**: Cloudflare Workers + Durable Objects + KV
- **实时通信**: WebSocket (Durable Objects)
- **音频**: Web Audio API (程序化生成背景音乐 + 音效)
- **头像**: SVG 程序化生成 (基于用户名 hash)

## 项目结构

```
wuziqi2/
├── src/
│   ├── engine/GoGame.ts          # 围棋引擎 (规则、吃子、打劫、计目)
│   ├── store/gameStore.ts        # Zustand 状态管理
│   ├── utils/
│   │   ├── api.ts                # API 客户端 (REST + WebSocket)
│   │   ├── audio.ts              # 程序化音乐引擎 + 音效
│   │   └── avatars.ts            # SVG 头像生成
│   ├── components/
│   │   ├── GoBoard.tsx           # 棋盘组件 (支持触屏/桌面)
│   │   ├── GamePanel.tsx         # 对局信息面板
│   │   ├── ChatPanel.tsx         # 聊天面板
│   │   ├── CreateRoomModal.tsx   # 创建房间弹窗
│   │   └── Background.tsx        # 粒子背景动画
│   ├── pages/
│   │   ├── LoginPage.tsx         # 登录页
│   │   ├── LobbyPage.tsx         # 大厅 (房间列表/在线棋手/排行榜)
│   │   ├── GamePage.tsx          # 本地对弈页
│   │   ├── OnlineGamePage.tsx    # 在线对弈页 (WebSocket)
│   │   └── ProfilePage.tsx       # 个人资料页
│   ├── styles/global.css         # 全局样式 (玻璃拟态 + 动画)
│   └── App.tsx                   # 路由入口
├── worker/
│   ├── index.ts                  # Cloudflare Worker (REST API + Durable Object)
│   └── wrangler.toml             # Worker 配置
├── index.html
└── package.json
```

## Cloudflare 部署信息

### 后端 (Worker)

| 项目         | 值                                                    |
| ------------ | ----------------------------------------------------- |
| Worker 名称  | `go-master-api`                                       |
| 线上地址     | https://go-master-api.boz14676.workers.dev            |
| KV 命名空间  | `GO_KV` (ID: `bedc60ae7c9748cc940a67a97393a883`)      |
| Durable Object | `GAME_ROOMS` (class: `GameRoom`)                    |
| 配置文件     | `worker/wrangler.toml`                                |
| 入口文件     | `worker/index.ts`                                     |

**部署命令:**

```bash
cd worker && npx wrangler deploy
```

### 前端 (Pages)

| 项目         | 值                                     |
| ------------ | -------------------------------------- |
| 项目名称     | `go-master`                            |
| 线上地址     | https://go-master.pages.dev            |
| 分支         | `main`                                 |
| 构建产物     | `dist/`                                |

**部署命令:**

```bash
# 构建
npx vite build

# 部署
npx wrangler pages deploy dist --project-name=go-master --branch=main
```

### 一键全量部署

```bash
cd /Users/xinyuan/code/projects/wuziqi2

# 后端
cd worker && npx wrangler deploy && cd ..

# 前端
npx vite build && npx wrangler pages deploy dist --project-name=go-master --branch=main
```

## API 端点

### REST API

| 方法     | 路径                              | 说明             |
| -------- | --------------------------------- | ---------------- |
| POST     | `/api/login`                      | 用户登录/注册    |
| GET      | `/api/user/:id`                   | 获取用户信息     |
| GET      | `/api/rooms`                      | 房间列表         |
| POST     | `/api/rooms`                      | 创建房间         |
| POST     | `/api/rooms/:id/join`             | 加入房间         |
| DELETE   | `/api/rooms/:id`                  | 删除房间         |
| GET      | `/api/online`                     | 在线玩家列表     |
| POST     | `/api/heartbeat`                  | 心跳 (保持在线)  |
| GET      | `/api/leaderboard`                | 排行榜           |
| POST     | `/api/invite`                     | 发送对弈邀请     |
| GET      | `/api/invitations/:userId`        | 获取待处理邀请   |
| DELETE   | `/api/invitations/:userId/:invId` | 删除/拒绝邀请    |

### WebSocket

连接地址: `wss://go-master-api.boz14676.workers.dev/ws/{roomId}?roomId={roomId}&boardSize={size}`

**消息类型:**

| 客户端发送 | 说明           |
| ---------- | -------------- |
| `join`     | 加入房间       |
| `sync`     | 请求状态同步   |
| `move`     | 落子           |
| `pass`     | 虚手           |
| `resign`   | 认输           |
| `chat`     | 聊天消息       |

| 服务端推送      | 说明               |
| --------------- | ------------------ |
| `state`         | 当前房间状态       |
| `player_joined` | 玩家加入           |
| `game_start`    | 对局开始           |
| `move`          | 对手落子           |
| `pass`          | 对手虚手           |
| `resign`        | 对手认输           |
| `player_left`   | 玩家离开           |
| `chat`          | 聊天消息           |

## 本地开发

```bash
# 安装依赖
npm install

# 启动前端开发服务器
npx vite dev

# 启动 Worker 本地开发 (另一个终端)
cd worker && npx wrangler dev
```
