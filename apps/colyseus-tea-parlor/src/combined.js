/**
 * Tea Parlor · 单进程部署入口（一个 Render Web Service）
 * 同一端口同时提供：
 *   - web-lobby 静态 H5（/、/vendor/*、/runtime-config.js、/health）
 *   - Colyseus 游戏服（/matchmake/* + WebSocket）；游戏服健康检查 /colyseus-health
 * runtime-config.js 里的 COLYSEUS_URL 默认取 Render 注入的 RENDER_EXTERNAL_URL（https→wss）。
 *   - 同源 API Gateway + 钱包账本；生产环境的账本文件应放在持久磁盘。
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
import { createSettlementQueue } from './settlement-queue.js';
import { createWebLobbyServer } from '../../web-lobby/server.js';
import { createApiGateway } from '../../api-gateway/src/server.js';
import { createPersistentWalletService, createWalletService } from '../../wallet-service/src/index.js';

const { Server } = colyseus;
const { WebSocketTransport } = wsTransport;

const PORT = Number(process.env.PORT || 10000);
const HOST = process.env.HOST || '0.0.0.0';

if (!process.env.COLYSEUS_URL && process.env.RENDER_EXTERNAL_URL) {
  process.env.COLYSEUS_URL = process.env.RENDER_EXTERNAL_URL.replace(/^http/i, 'ws');
}

const production = process.env.NODE_ENV === 'production';
if (production) {
  for (const name of ['BOT_TOKEN', 'API_GATEWAY_SESSION_SECRET', 'WALLET_DATA_FILE']) {
    if (!process.env[name]?.trim()) throw new Error(`Missing required configuration: ${name}`);
  }
}
const publicUrl = process.env.RENDER_EXTERNAL_URL;
if (publicUrl && !process.env.API_GATEWAY_PUBLIC_URL) {
  process.env.API_GATEWAY_PUBLIC_URL = publicUrl;
}
const walletService = process.env.WALLET_DATA_FILE
  ? createPersistentWalletService({ file: process.env.WALLET_DATA_FILE })
  : createWalletService();
walletService.persistence?.flush();
const gatewayHandler = createApiGateway({ walletService });
const settlementQueue = createSettlementQueue({
  wallet: walletService,
  file: process.env.WALLET_DATA_FILE ? `${process.env.WALLET_DATA_FILE}.settlements` : null,
});
settlementQueue.retryPending();
setInterval(() => settlementQueue.retryPending(), 30_000).unref();

// Room creation options can originate from clients. Keep the ledger dependency server-side.
class CombinedDoudizhuRoom extends DoudizhuRoom {
  get authoritativeWallet() { return settlementQueue; }
}

const lobbyHandler = createWebLobbyServer().listeners('request')[0];

const app = express();
app.use(cors());
// The gateway consumes the raw request body, so route these before Express JSON parsing.
app.use((req, res, next) => {
  if (/^\/(auth|wallet|invite|social|avatar)\//.test(req.path) || req.path === '/me') {
    return gatewayHandler(req, res);
  }
  next();
});
app.use(express.json());
app.get('/colyseus-health', (_req, res) => {
  res.json({ ok: true, service: 'tea-parlor-colyseus', mode: 'combined', games: ['doudizhu', 'mahjong', 'guandan'], matchMs: MATCH_MS });
});
app.use((req, res) => lobbyHandler(req, res));

const httpServer = http.createServer(app);
const gameServer = new Server({ transport: new WebSocketTransport({ server: httpServer }) });
gameServer.define('doudizhu', CombinedDoudizhuRoom).filterBy(['roomKey']).enableRealtimeListing();
gameServer.define('mahjong', MahjongRoom).filterBy(['roomKey']).enableRealtimeListing();
gameServer.define('guandan', GuandanRoom).filterBy(['roomKey']).enableRealtimeListing();

httpServer.listen(PORT, HOST, () => {
  console.log(`[tea-parlor] combined lobby + colyseus on http://${HOST}:${PORT} COLYSEUS_URL=${process.env.COLYSEUS_URL || '(unset)'}`);
});
