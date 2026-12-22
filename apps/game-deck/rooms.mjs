import { randomBytes, randomInt } from 'node:crypto';
import { SessionManager } from '../../services/session-service/dist/src/manager.js';
import { MemoryDurableStore, MemoryEphemeralStore } from '../../services/session-service/dist/src/store.js';

const maxSeats = 8;
const idleMs = 10 * 60_000;
const routes = new Set(['create', 'join', 'state', 'profile', 'switch', 'ready', 'leave']);

// The original game owns its rules and media. Each platform instance stores
// only the host's native join code, published once at revision zero.
const runtime = {
  async create() { return { gameCode: null }; },
  async validateAction(action, actor) {
    if (!actor.grantedScopes.has('session.game.switch') || action.type !== 'ready') {
      throw new Error('Host required.');
    }
  },
  async applyAction(action) { return { gameCode: action.payload.gameCode }; },
  async snapshot(state) { return state; },
  async restore(snapshot) { return snapshot; },
  async shutdown() {},
};
const catalog = new Map(['lobby', 'graphogram', 'sherlock-hmmms', 'sticky-fingers'].map(id =>
  [id, { manifest: { id, players: { min: 1, max: maxSeats } }, runtime }]));

class RoomError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function cleanName(name, max) {
  const displayName = typeof name === 'string' ? name.normalize('NFC').trim() : '';
  if (!displayName || displayName.length > max || /[\p{Cc}\u2028\u2029]/u.test(displayName)) {
    throw new RoomError(400, `Use a name of 1 to ${max} characters.`);
  }
  return displayName;
}

function persona(name, players = [], ownId) {
  const displayName = cleanName(name, 20);
  if (players.some(p => p.participantId !== ownId && p.persona.displayName.toLowerCase() === displayName.toLowerCase())) {
    throw new RoomError(409, 'That name is taken.');
  }
  return { displayName, icon: '' };
}

function friendProfile(value) {
  if (value === null) return null;
  if (!['curious', 'dry', 'bold'].includes(value.style) || !['eye', 'star', 'orbit'].includes(value.icon)) {
    throw new RoomError(400, 'Choose a friend style and icon.');
  }
  return { name: cleanName(value.name, 18), style: value.style, icon: value.icon };
}

function letters(input, length) {
  const code = typeof input === 'string' ? input.trim() : '';
  if (code.length !== length || !/^[a-z]+$/i.test(code)) {
    throw new RoomError(400, `Enter a ${length}-letter code.`);
  }
  return code.toUpperCase();
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new RoomError(413, 'Request too large.');
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RoomError(400, 'Send a JSON object.');
  }
  return value;
}

export function createRooms() {
  const rooms = new Map();
  const byToken = new Map();
  let closed = false;
  // Read request streams first. Only the in-memory transactions are serialized,
  // including simultaneous joins, leaves and host switches.
  let tail = Promise.resolve();
  function transact(work) {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  }

  async function drop(room) {
    rooms.delete(room.code);
    for (const hash of room.seen.keys()) byToken.delete(hash);
    await room.store.removeSession(room.session.sessionId);
    await room.manager.shutdown();
  }

  async function leave(room, participant) {
    const { sessionId, participantId, tokenHash } = participant;
    if (participant.role === 'host') return drop(room);
    await room.manager.leave(sessionId, participantId);
    await room.store.removeParticipant(participantId);
    room.friends.delete(participantId);
    room.seen.delete(tokenHash);
    byToken.delete(tokenHash);
    // The default invite counts redemptions over its lifetime. Free a slot
    // after a departure without ever exposing the invite to the browser.
    await room.store.addInvite(sessionId, room.inviteToken, 'player', maxSeats - room.seen.size);
  }

  async function expire(room) {
    const cutoff = Date.now() - idleMs;
    for (const [hash, seen] of room.seen) {
      if (seen > cutoff) continue;
      const people = await room.store.listParticipants(room.session.sessionId);
      const participant = people.find(p => p.tokenHash === hash);
      await leave(room, participant);
      if (participant.role === 'host') break;
    }
  }
  const sweep = setInterval(() => transact(async () => {
    for (const room of rooms.values()) await expire(room);
  }), 60_000);
  sweep.unref();

  async function create() {
    let code;
    do {
      code = Array.from({ length: 4 }, () => String.fromCharCode(65 + randomInt(26))).join('');
    } while (rooms.has(code));
    // Per-room stores make cleanup complete, including revoked credentials.
    // The ephemeral signer is local to this demo and grants no external media.
    const store = new MemoryDurableStore();
    const manager = new SessionManager({
      durable: store, ephemeral: new MemoryEphemeralStore(), catalog,
      config: { defaultGameId: 'lobby', livekitApiKey: 'deck', livekitApiSecret: randomBytes(32) },
    });
    const { session, inviteToken, host } = await manager.createSession();
    const room = { code, manager, store, session, inviteToken, seen: new Map(), friends: new Map() };
    rooms.set(code, room);
    return { room, token: host.token };
  }

  async function dispatch(op, body, auth) {
    if (closed) throw new RoomError(503, 'Rooms are closed.');
    let room, token;
    if (op === 'create' || op === 'join') {
      if (op === 'create') {
        const identity = persona(body.name);
        ({ room, token } = await create());
        await room.manager.join(room.session.sessionId, { token, persona: identity });
      } else {
        const code = letters(body.code, 4);
        room = rooms.get(code);
        if (room) await expire(room);
        if (!rooms.has(code)) throw new RoomError(404, 'Room not found or closed.');
        const players = await room.store.listParticipants(room.session.sessionId);
        if (players.length >= maxSeats) throw new RoomError(409, 'This room is full.');
        ({ token } = await room.manager.join(room.session.sessionId, {
          inviteToken: room.inviteToken, persona: persona(body.name, players),
        }));
      }
      byToken.set(SessionManager.hashToken(token), room);
    } else {
      token = /^Bearer ([^\s]+)$/i.exec(auth)?.[1];
      room = token && byToken.get(SessionManager.hashToken(token));
      if (room) await expire(room);
    }
    const me = room && await room.manager.authenticate(room.session.sessionId, token);
    if (!me) throw new RoomError(401, 'Room closed or session expired.');
    const { manager, session, store } = room;
    const { sessionId, hostParticipantId: host } = session;
    if (op === 'profile') {
      if (session.currentGameId !== 'lobby') throw new RoomError(409, 'Edit your profile in the lobby.');
      const identity = persona(body.name, await store.listParticipants(sessionId), me.participantId);
      const friend = body.friend === undefined ? room.friends.get(me.participantId) : friendProfile(body.friend);
      // Validate both fields before updating the existing authenticated seat.
      await manager.join(sessionId, { token, persona: identity });
      if (friend) room.friends.set(me.participantId, friend);
      else room.friends.delete(me.participantId);
    }
    if (op === 'switch' || op === 'ready') {
      if (me.participantId !== host) throw new RoomError(403, 'Only the host can change games.');
      if ((op === 'ready' || body.epoch !== undefined) && body.epoch !== session.switchEpoch) {
        throw new RoomError(409, 'The game has changed.');
      }
      if (op === 'switch') {
        if (!catalog.has(body.game)) throw new RoomError(400, 'Unknown game.');
        await manager.requestSwitch(sessionId, me, body.game);
      } else {
        if (session.currentGameId === 'lobby') throw new RoomError(409, 'Choose a game first.');
        const gameCode = letters(body.gameCode, 3);
        const { receipt } = await manager.submitAction(sessionId, me, session.gameInstanceId, {
          actionId: 'ready-' + gameCode, type: 'ready', payload: { gameCode }, expectedRevision: 0,
        });
        if (receipt.status !== 'accepted') throw new RoomError(409, 'A code was already shared.');
      }
    }
    room.seen.set(me.tokenHash, Date.now());
    const { payload } = await manager.snapshot(sessionId, undefined, me);
    if (op === 'leave') await leave(room, me);
    const people = await store.listParticipants(sessionId);
    return {
      ...(op === 'create' || op === 'join' ? { token } : {}),
      code: room.code, me: me.participantId, host,
      players: people.map(p => ({
        id: p.participantId, name: p.persona.displayName, friend: room.friends.get(p.participantId) ?? null,
      })),
      game: session.currentGameId, epoch: session.switchEpoch, gameCode: payload.state.gameCode,
    };
  }

  async function handle(req, res) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    try {
      const op = /^\/deck\/([a-z]+)$/.exec(req.url.split('?')[0])?.[1];
      if (!routes.has(op)) throw new RoomError(404, 'Unknown room request.');
      if (req.method !== 'POST') throw new RoomError(405, 'Use POST.');
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'])) {
        throw new RoomError(415, 'Use application/json.');
      }
      const body = await readBody(req);
      const result = await transact(() => dispatch(op, body, req.headers.authorization));
      res.end(JSON.stringify(result));
    } catch (error) {
      res.statusCode = error instanceof RoomError ? error.status : 500;
      res.end(JSON.stringify({ error: error instanceof RoomError ? error.message : 'Room unavailable.' }));
    }
  }

  function close() {
    clearInterval(sweep);
    closed = true;
    return transact(async () => {
      for (const room of rooms.values()) await drop(room);
    });
  }
  return { handle, close };
}
