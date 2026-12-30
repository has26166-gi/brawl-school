// BRAWL SCHOOL! Production Multiplayer & Auth Server (Zero-dependency Node.js)
// Deployable to Render, Railway, Koyeb, Fly.io, Cloud Run, or any Node >= 18 host.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 8765);
const ROOT_DIR = __dirname;
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT_DIR, 'server_data.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

// Load or initialize accounts database
let accounts = {};
try {
  if (fs.existsSync(DATA_FILE)) {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (raw && raw.accounts) {
      accounts = raw.accounts;
    }
  }
} catch (err) {
  console.warn('Could not load existing server_data.json, starting fresh:', err.message);
}

function saveDatabase() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ accounts }, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save database:', err.message);
  }
}

function sha256(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

// In-memory multiplayer rooms
const rooms = new Map();

function cleanStaleRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    for (const [pname, p] of Object.entries(room.players)) {
      if (now - p.lastSeen > 8000) {
        delete room.players[pname];
      }
    }
    const remaining = Object.keys(room.players);
    if (remaining.length === 0) {
      rooms.delete(code);
    } else if (!room.players[room.host]) {
      room.host = remaining[0];
    }
  }
}

function sendJson(res, data, status = 200) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Content-Length': body.length
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  try {
    // --- API: REGISTER ---
    if (urlPath === '/api/register' && method === 'POST') {
      const body = await readJsonBody(req);
      const nick = String(body.nickname || '').trim();
      const pw = String(body.password || '');

      if (nick.length < 2 || nick.length > 12) {
        return sendJson(res, { ok: false, error: '닉네임은 2~12자로 입력해주세요.' }, 400);
      }
      if (pw.length < 4) {
        return sendJson(res, { ok: false, error: '비밀번호는 4자 이상 입력해주세요.' }, 400);
      }
      if (accounts[nick]) {
        return sendJson(res, { ok: false, error: '이미 사용 중인 닉네임입니다. 로그인해 주세요!' }, 409);
      }

      accounts[nick] = {
        name: nick,
        passwordHash: sha256(pw),
        trophies: 0,
        wins: 0,
        kills: 0,
        matches: 0
      };
      saveDatabase();
      const { passwordHash, ...pub } = accounts[nick];
      return sendJson(res, { ok: true, account: pub });
    }

    // --- API: LOGIN ---
    if (urlPath === '/api/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const nick = String(body.nickname || '').trim();
      const pw = String(body.password || '');

      const acc = accounts[nick];
      if (!acc) {
        return sendJson(res, { ok: false, error: '존재하지 않는 닉네임입니다. 새로 가입해 주세요!' }, 404);
      }
      if (acc.passwordHash !== sha256(pw)) {
        return sendJson(res, { ok: false, error: '비밀번호가 일치하지 않습니다!' }, 401);
      }
      const { passwordHash, ...pub } = acc;
      return sendJson(res, { ok: true, account: pub });
    }

    // --- API: UPDATE STATS ---
    if (urlPath === '/api/stats' && method === 'POST') {
      const body = await readJsonBody(req);
      const nick = String(body.nickname || '').trim();
      const acc = accounts[nick];
      if (!acc) return sendJson(res, { ok: false, error: 'Account not found' }, 404);

      acc.trophies = Math.max(0, Number(acc.trophies || 0) + Number(body.trophyDelta || 0));
      acc.matches = Number(acc.matches || 0) + 1;
      if (body.victory) acc.wins = Number(acc.wins || 0) + 1;
      acc.kills = Number(acc.kills || 0) + Number(body.kills || 0);
      saveDatabase();

      const { passwordHash, ...pub } = acc;
      return sendJson(res, { ok: true, account: pub });
    }

    // --- API: LEADERBOARD ---
    if (urlPath === '/api/leaderboard' && method === 'GET') {
      const leaderboard = Object.values(accounts)
        .map((a) => ({ name: a.name, trophies: a.trophies || 0, wins: a.wins || 0, kills: a.kills || 0 }))
        .sort((a, b) => b.trophies - a.trophies)
        .slice(0, 20);
      return sendJson(res, { ok: true, leaderboard });
    }

    // --- API: ROOM JOIN / CREATE ---
    if (urlPath === '/api/room/join' && method === 'POST') {
      cleanStaleRooms();
      const body = await readJsonBody(req);
      const code = String(body.code || 'SCHOOL1').trim().toUpperCase() || 'SCHOOL1';
      const nick = String(body.nickname || '').trim();
      const brawlerId = String(body.brawlerId || 'eunchan');
      const mode = String(body.mode || 'brawlball');
      const now = Date.now();

      if (!rooms.has(code)) {
        rooms.set(code, {
          code,
          host: nick,
          mode,
          started: false,
          players: {},
          events: [],
          worldSync: null
        });
      }
      const room = rooms.get(code);
      const existing = room.players[nick];
      const team = existing ? existing.team : Object.keys(room.players).length % 2;

      room.players[nick] = {
        name: nick,
        brawlerId,
        team,
        lastSeen: now,
        state: null
      };

      const pList = Object.values(room.players).map((p) => ({
        name: p.name,
        brawlerId: p.brawlerId,
        team: p.team
      }));
      return sendJson(res, {
        ok: true,
        room: { code: room.code, host: room.host, mode: room.mode, started: room.started, players: pList }
      });
    }

    // --- API: ROOM START ---
    if (urlPath === '/api/room/start' && method === 'POST') {
      const body = await readJsonBody(req);
      const code = String(body.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) return sendJson(res, { ok: false, error: 'Room not found' }, 404);

      room.started = true;
      if (body.mode) room.mode = body.mode;
      room.events = [];
      return sendJson(res, { ok: true });
    }

    // --- API: ROOM LEAVE ---
    if (urlPath === '/api/room/leave' && method === 'POST') {
      const body = await readJsonBody(req);
      const code = String(body.code || '').trim().toUpperCase();
      const nick = String(body.nickname || '').trim();
      const room = rooms.get(code);
      if (room) {
        delete room.players[nick];
        cleanStaleRooms();
      }
      return sendJson(res, { ok: true });
    }

    // --- API: REALTIME ROOM SYNC ---
    if (urlPath === '/api/room/sync' && method === 'POST') {
      cleanStaleRooms();
      const body = await readJsonBody(req);
      const code = String(body.code || '').trim().toUpperCase();
      const nick = String(body.nickname || '').trim();
      const now = Date.now();

      const room = rooms.get(code);
      if (!room) return sendJson(res, { ok: false, error: 'Room closed' }, 404);

      if (room.players[nick]) {
        room.players[nick].lastSeen = now;
        if (body.brawlerId) room.players[nick].brawlerId = body.brawlerId;
        if (body.state) room.players[nick].state = body.state;
      }
      if (room.host === nick && body.worldSync) {
        room.worldSync = body.worldSync;
      }
      if (Array.isArray(body.events)) {
        for (const ev of body.events) {
          room.events.push({ from: nick, ts: now, data: ev });
        }
        room.events = room.events.filter((e) => now - e.ts < 2200);
      }

      const pList = Object.values(room.players).map((p) => ({
        name: p.name,
        brawlerId: p.brawlerId,
        team: p.team,
        state: p.state
      }));

      return sendJson(res, {
        ok: true,
        host: room.host,
        mode: room.mode,
        started: room.started,
        players: pList,
        worldSync: room.worldSync,
        events: room.events
      });
    }

    // --- STATIC FILE SERVING ---
    const relPath = urlPath === '/' ? '/index.html' : urlPath;
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(ROOT_DIR, safePath);

    // Block sensitive server files
    const base = path.basename(filePath);
    if (['server.js', 'server.ps1', 'server_data.json', 'package.json', 'Dockerfile', 'render.yaml'].includes(base)) {
      res.writeHead(404);
      return res.end('Not found');
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, { ok: false, error: 'Internal server error' }, 500);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`BRAWL SCHOOL multiplayer server running on port ${PORT}`);
});
