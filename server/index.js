const { WebSocketServer } = require('ws');
const { randomInt, randomUUID } = require('node:crypto');
const { createServer } = require('node:http');

const PORT = Number(process.env.MULTIPLAYER_PORT || 8081);
const DEFAULT_ORIGINS = [
    'https://www.treasurehunt-bg.eu',
    'https://treasurehunt-bg.eu',
    'http://localhost:8080',
    'http://127.0.0.1:8080',
    'http://localhost:5173',
    'http://127.0.0.1:5173'
];
const ALLOWED_ORIGINS = new Set(
    (process.env.CORS_ORIGINS
        ? process.env.CORS_ORIGINS.split(',')
        : DEFAULT_ORIGINS
    ).map(origin => origin.trim()).filter(Boolean)
);
const ROOM_SIZE = 5;
const MAX_CHAT_LENGTH = 300;
const httpServer = createServer((request, response) =>
{
    applyCors(request, response);

    if (request.method === 'OPTIONS')
    {
        response.writeHead(204);
        response.end();
        return;
    }

    if (request.method === 'GET' && request.url === '/health')
    {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ status: 'ok' }));
        return;
    }

    response.writeHead(404, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Not found' }));
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

function applyCors (request, response)
{
    const origin = request.headers.origin;
    if (origin && ALLOWED_ORIGINS.has(origin))
    {
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Vary', 'Origin');
    }
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.setHeader('Access-Control-Max-Age', '86400');
}

httpServer.on('upgrade', (request, socket, head) =>
{
    const origin = request.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin))
    {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
    }

    wss.handleUpgrade(request, socket, head, websocket =>
    {
        wss.emit('connection', websocket, request);
    });
});

httpServer.listen(PORT, () =>
{
    console.log(`Treasure Hunt multiplayer server listening on ws://localhost:${PORT}`);
});

let waitingRoom = createRoom();

function createRoom() {
    return {
        id: randomUUID(),
        seed: randomInt(1, 0x7fffffff),
        players: [],
        started: false,
        winner: null
    };
}

function send(socket, message) {
    if (socket.readyState === socket.OPEN) {
        socket.send(JSON.stringify(message));
    }
}

function broadcast(room, message) {
    room.players.forEach(player => send(player.socket, message));
}

function sendQueueState(room) {
    broadcast(room, { type: 'queue-state', count: room.players.length, roomSize: ROOM_SIZE });
}

function removePlayer(player) {
    const { room } = player;
    if (!room) return;
    const index = room.players.indexOf(player);
    if (index !== -1) room.players.splice(index, 1);
    if (!room.started) {
        room.players.forEach((member, slot) => {
            member.slot = slot;
        });
        sendQueueState(room);
    } else {
        broadcast(room, { type: 'player-left', username: player.username });
    }
    player.room = null;
}

wss.on('connection', socket => {
    const player = {
        socket,
        username: '',
        room: null,
        slot: -1,
        lastPositionAt: 0,
        x: null,
        y: null,
        hintsFound: 0,
        character: 'male',
        instance: 'main',
        coins: 0,
        gems: 0,
        mapUnlocked: false
    };

    socket.on('message', raw => {
        let message;
        try {
            message = JSON.parse(raw.toString());
        } catch {
            send(socket, { type: 'error', text: 'Invalid message format.' });
            return;
        }

        if (!message || typeof message.type !== 'string') {
            send(socket, { type: 'error', text: 'Message type is required.' });
            return;
        }

        if (message.type === 'join') {
            if (player.room) return;
            const username = typeof message.username === 'string'
                ? message.username.replace(/[<>]/g, '').trim().slice(0, 20)
                : '';
            if (!username) {
                send(socket, { type: 'error', text: 'Choose a username between 1 and 20 characters.' });
                return;
            }
            if (waitingRoom.players.length === ROOM_SIZE) waitingRoom = createRoom();
            player.username = username;
            player.character = message.character === 'female' ? 'female' : 'male';
            player.room = waitingRoom;
            player.slot = waitingRoom.players.length;
            waitingRoom.players.push(player);
            sendQueueState(waitingRoom);
            if (waitingRoom.players.length === ROOM_SIZE) {
                const room = waitingRoom;
                room.started = true;
                room.players.forEach(member => send(member.socket, {
                    type: 'match-start',
                    match: { roomId: room.id, seed: room.seed, slot: member.slot }
                }));
                waitingRoom = createRoom();
            }
            return;
        }

        const room = player.room;
        if (!room) {
            send(socket, { type: 'error', text: 'Join matchmaking before sending game messages.' });
            return;
        }

        if (message.type === 'chat') {
            const text = typeof message.text === 'string' ? message.text.trim().slice(0, MAX_CHAT_LENGTH) : '';
            if (text) broadcast(room, {
                type: 'chat',
                username: player.username,
                text,
                timestamp: new Date().toISOString()
            });
        } else if (message.type === 'position') {
            if (!room.started || room.winner || Date.now() - player.lastPositionAt < 40) return;
            const x = Number(message.x);
            const y = Number(message.y);
            if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 5000 || y > 4000) return;
            player.lastPositionAt = Date.now();
            player.x = x;
            player.y = y;
            player.hintsFound = Math.max(0, Math.min(5, Math.floor(Number(message.hintsFound) || 0)));
            player.character = message.character === 'female' ? 'female' : 'male';
            player.instance = message.instance === 'interior' ? 'interior' : 'main';
            room.players.forEach(member =>
            {
                if (member !== player) send(member.socket, {
                    type: 'position',
                    slot: player.slot,
                    username: player.username,
                    x,
                    y,
                    hintsFound: player.hintsFound,
                    character: player.character,
                    instance: player.instance
                });
            });
        } else if (message.type === 'economy') {
            const coins = Number(message.coins);
            const gems = Number(message.gems);
            if (!Number.isFinite(coins) || !Number.isFinite(gems)) return;
            player.coins = Math.max(0, Math.floor(coins));
            player.gems = Math.max(0, Math.floor(gems));
            player.mapUnlocked = message.mapUnlocked === true;
            room.players.forEach(member =>
            {
                if (member !== player) send(member.socket, {
                    type: 'economy',
                    slot: player.slot,
                    coins: player.coins,
                    gems: player.gems,
                    mapUnlocked: player.mapUnlocked
                });
            });
        } else if (message.type === 'claim-treasure') {
            if (!room.started || room.winner) return;
            const treasureX = 4608 * 0.82;
            const treasureY = 3456 * 0.84;
            if (player.x === null || Math.hypot(player.x - treasureX, player.y - treasureY) > 160) return;
            room.winner = player.username;
            broadcast(room, {
                type: 'victory',
                username: player.username,
                summary: `${player.username} was first to uncover the shared treasure.`
            });
        }
    });

    socket.on('close', () => removePlayer(player));
    socket.on('error', () => removePlayer(player));
});

