/**
 * Tea Parlor · 单进程部署入口（Render 免费档：只需 1 个 Web Service）
 * 同一端口同时提供：
 *   - web-lobby 静态 H5（/、/vendor/*、/runtime-config.js、/health）
 *   - Colyseus 游戏服（/matchmake/* + WebSocket）；游戏服健康检查 /colyseus-health
 * runtime-config.js 里的 COLYSEUS_URL 默认取 Render 注入的 RENDER_EXTERNAL_URL（https→wss）。
 * 不改动 index.js / web-lobby/server.js，原双服务部署方式不受影响。
 */
import http from 'http';
import express from 'express';
import cors from 'cors';
import colyseus from 'colyseus';
import wsTransport from '@colyseus/ws-transport';
import { DoudizhuRoom } from './rooms/DoudizhuRoom.js';
import { MahjongRoom } from './rooms/MahjongRoom.js';
import { GuandanRoom } from './rooms/GuandanRoom.js';
import { MATCH_MS } from './ddzLogic.js';
import { createWebLobbyServer } from '../../web-lobby/server.js';

const { Server } = colyseus;
const { WebSocketTransport } = wsTransport;

const PORT = Number(process.env.PORT || 10000);
const HOST = process.env.HOST || '0.0.0.0';

if (!process.env.COLYSEUS_URL && process.env.RENDER_EXTERNAL_URL) {
  process.env.COLYSEUS_URL = process.env.RENDER_EXTERNAL_URL.replace(/^http/i, 'ws');
}

const lobbyHandler = createWebLobbyServer().listeners('request')[0];

const app = express();
app.use(cors());
app.use(express.json());
app.get('/colyseus-health', (_req, res) => {
  res.json({ ok: true, service: 'tea-parlor-colyseus', mode: 'combined', games: ['doudizhu', 'mahjong', 'guandan'], matchMs: MATCH_MS });
});
app.use((req, res) => lobbyHandler(req, res));

const httpServer = http.createServer(app);
const gameServer = new Server({ transport: new WebSocketTransport({ server: httpServer }) });
gameServer.define('doudizhu', DoudizhuRoom).filterBy(['roomKey']).enableRealtimeListing();
gameServer.define('mahjong', MahjongRoom).filterBy(['roomKey']).enableRealtimeListing();
gameServer.define('guandan', GuandanRoom).filterBy(['roomKey']).enableRealtimeListing();

httpServer.listen(PORT, HOST, () => {
  console.log(`[tea-parlor] combined lobby + colyseus on http://${HOST}:${PORT} COLYSEUS_URL=${process.env.COLYSEUS_URL || '(unset)'}`);
});
