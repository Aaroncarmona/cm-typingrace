import {
  AUTO_START_SECONDS,
  COUNTDOWN_SECONDS,
  INTRO_SECONDS,
  MAX_PLAYERS,
  PLAYER_COLORS,
  POINTS_BY_RANK,
  POWERS,
  RACE_GRACE_SECONDS,
  TIME_MODE_CPS,
  accuracy,
  describeText,
  makeGoldWords,
  pickTextDetailed,
  wpm,
} from '@typing/shared';
import { RoomError, initialSettings, mergeSettings, sanitizeName, normalizeCode } from './validation.js';

const MAX_CPS = 30; // tope de caracteres por segundo aceptado como progreso legítimo
const RACE_HARD_LIMIT_MS = 10 * 60 * 1000;
const freshPowerState = () => ({
  power: null,
  shieldUntil: 0,
  allowance: 0, // caracteres extra permitidos por el poder Salto
  goldIdx: 0, // siguiente palabra dorada por resolver
  goldBase: null, // errores acumulados al entrar en esa palabra
  skipGoldBefore: 0, // las doradas que empiezan antes de aquí se saltaron con Salto
});

export class Room {
  // timing.introMs: cuánto dura la ficha del texto antes de la cuenta regresiva. Por omisión no hay ficha
  // (0); el servidor real la activa en createGameServer. timing.countdownMs: duración de la cuenta.
  constructor(code, { onEvent = () => {}, now = Date.now, rng = Math.random, timing = {} } = {}) {
    this.code = code;
    this.onEvent = onEvent;
    this.now = now;
    this.rng = rng;
    this.players = new Map();
    this.hostId = null;
    this.introMs = timing.introMs ?? 0;
    this.countdownMs = timing.countdownMs ?? COUNTDOWN_SECONDS * 1000;
    this.info = null; // ficha del texto de la partida (autor, nivel, etc.)
    this.phase = 'lobby'; // lobby | intro | countdown | playing | results
    this.settings = initialSettings();
    this.text = null;
    this.gold = [];
    this.startedAt = null;
    this.endedAt = null;
    this.results = null;
    this.timers = {};
    this.lastBase = null; // texto original de la última partida
    this.scores = new Map(); // marcador acumulado de la sala: id -> { score, wins, rounds }
    this.round = 0; // partidas terminadas en esta sala
    this.public = false; // sala pública (online): se rellena con el emparejamiento rápido
    this.autoStartAt = null;
  }

  // ---------- jugadores ----------
  addPlayer(id, rawName) {
    const existing = this.players.get(id);
    if (existing) return existing;
    if (this.phase === 'intro' || this.phase === 'countdown' || this.phase === 'playing') {
      throw new RoomError('IN_PROGRESS', 'La partida ya está en curso. Inténtalo cuando termine.');
    }
    if (this.players.size >= MAX_PLAYERS) {
      throw new RoomError('ROOM_FULL', `La sala está llena (máximo ${MAX_PLAYERS}).`);
    }
    const base = sanitizeName(rawName);
    const taken = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${base.slice(0, 13)} ${n}`;

    const usedColors = new Set([...this.players.values()].map((p) => p.color));
    const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];
    const player = { id, name, color, pos: 0, errors: 0, keystrokes: 0, finishedMs: null, ready: false, ...freshPowerState() };
    this.players.set(id, player);
    if (!this.hostId) this.hostId = id;
    this.refreshLobby();
    this.emitState();
    return player;
  }

  removePlayer(id) {
    if (!this.players.delete(id)) return this.players.size === 0;
    this.scores.delete(id); // quien se va se lleva su marcador
    if (this.players.size === 0) {
      this.dispose();
      return true;
    }
    if (this.hostId === id) this.hostId = this.players.keys().next().value;
    if (this.phase === 'playing') this.checkEnd();
    this.refreshLobby();
    this.emitState();
    return false;
  }

  // ---------- ajustes y arranque ----------
  setSettings(id, patch) {
    this.requireHost(id);
    this.requirePhase('lobby');
    this.settings = mergeSettings(this.settings, patch);
    // Si cambian los ajustes, todos deben volver a confirmar.
    for (const p of this.players.values()) p.ready = false;
    this.refreshLobby();
    this.emitState();
  }

  // El anfitrión puede iniciar cuando quiera; en una sala pública hacen falta al menos 2 jugadores.
  start(id) {
    this.requireHost(id);
    this.requirePhase('lobby');
    if (this.public && this.players.size < 2) {
      throw new RoomError('NEED_PLAYERS', 'Hacen falta al menos 2 jugadores para iniciar una sala pública.');
    }
    this.begin();
  }

  // "Estoy listo": solo en salas públicas.
  setReady(id, ready) {
    const p = this.players.get(id);
    if (!p) throw new RoomError('NOT_IN_ROOM', 'No estás en esta sala.');
    if (!this.public) throw new RoomError('NOT_PUBLIC', 'Confirmar que estás listo solo aplica a salas públicas.');
    this.requirePhase('lobby');
    p.ready = !!ready;
    this.refreshLobby();
    this.emitState();
  }

  // Sala pública en el lobby: arranca cuando todos están listos, o a los 30 s si hay 2 o más.
  refreshLobby() {
    if (!this.public || this.phase !== 'lobby') return this.clearAutoStart();
    const players = [...this.players.values()];
    if (players.length < 2) return this.clearAutoStart();
    if (players.every((p) => p.ready)) {
      this.clearAutoStart();
      return this.begin();
    }
    if (!this.timers.auto) {
      this.autoStartAt = this.now() + AUTO_START_SECONDS * 1000;
      this.timers.auto = setTimeout(() => {
        this.clearAutoStart();
        if (this.phase === 'lobby' && this.players.size >= 2) {
          this.begin();
        }
      }, AUTO_START_SECONDS * 1000);
    }
    return undefined;
  }

  clearAutoStart() {
    clearTimeout(this.timers.auto);
    delete this.timers.auto;
    this.autoStartAt = null;
  }

  begin() {
    const { mode, lang, level, duration, themes } = this.settings;
    const picked = pickTextDetailed({
      lang,
      level,
      themes,
      minLength: mode === 'time' ? duration * TIME_MODE_CPS : 0,
      rng: this.rng,
      exclude: this.lastBase, // no repetir el texto de la partida anterior
    });
    this.text = picked.text;
    this.lastBase = picked.base;
    this.gold = this.powersActive ? makeGoldWords(this.text, this.rng) : [];
    this.info = describeText({
      text: this.text,
      base: picked.base,
      lang,
      level,
      rotated: picked.rotated,
      parts: picked.parts,
      mode,
      duration,
      goldCount: this.gold.length,
      themeFallback: picked.themeFallback,
    });
    this.resetPlayers();
    this.results = null;
    this.clearAutoStart();
    if (this.introMs > 0) {
      // Primero la ficha del texto (autor, nivel...), luego la cuenta regresiva.
      this.phase = 'intro';
      this.emitState();
      this.timers.intro = setTimeout(() => this.beginCountdown(), this.introMs);
    } else {
      this.beginCountdown();
    }
  }

  beginCountdown() {
    this.phase = 'countdown';
    this.emitState();
    this.timers.countdown = setTimeout(() => this.beginPlaying(), this.countdownMs);
  }

  beginPlaying() {
    this.phase = 'playing';
    this.startedAt = this.now();
    const { mode, duration } = this.settings;
    const limit = mode === 'time' ? duration * 1000 : RACE_HARD_LIMIT_MS;
    this.timers.end = setTimeout(() => this.finish(), limit);
    this.emitState();
    this.checkEnd(); // por si todos se fueron durante la cuenta regresiva
  }

  // ---------- progreso ----------
  progress(id, data) {
    const p = this.players.get(id);
    if (!p || this.phase !== 'playing' || p.finishedMs !== null) return;
    if (data === null || typeof data !== 'object') return;
    const { pos, errors, keystrokes } = data;
    if (![pos, errors, keystrokes].every(Number.isSafeInteger)) return;
    if (pos < 0 || errors < 0 || keystrokes < 0) return;
    if (pos > this.text.length || errors > keystrokes || keystrokes < pos) return;

    const elapsed = this.now() - this.startedAt;
    if (pos > (elapsed / 1000 + 1) * MAX_CPS + p.allowance) return; // demasiado rápido para ser humano
    if (pos < p.pos || keystrokes < p.keystrokes) return; // el progreso no retrocede

    const prevErrors = p.errors;
    const prevPos = p.pos;
    p.pos = pos;
    p.errors = errors;
    p.keystrokes = keystrokes;
    const awarded = this.updateGold(p, prevErrors, prevPos);

    if (pos === this.text.length) {
      p.finishedMs = Math.max(1, elapsed);
      if (this.settings.mode === 'race' && !this.timers.grace && this.finishedCount() === 1) {
        this.timers.grace = setTimeout(() => this.finish(), RACE_GRACE_SECONDS * 1000);
      }
      this.emitState();
      this.checkEnd();
    } else {
      if (awarded) this.emitState();
      this.onEvent('progress', { id, pos, errors });
    }
  }

  // ---------- poderes ----------
  get powersActive() {
    return this.settings.powersEnabled && this.settings.powers.length > 0;
  }

  // Una palabra dorada da un poder si se escribe entera sin fallos. Cada jugador las resuelve
  // por su cuenta, y si ya guarda un poder, la palabra dorada no le da otro.
  updateGold(p, prevErrors, prevPos) {
    let awarded = false;
    while (p.goldIdx < this.gold.length) {
      const [start, end] = this.gold[p.goldIdx];
      if (p.goldBase === null && p.pos >= start) p.goldBase = prevErrors;
      if (p.pos < end) break;
      const clean = p.errors === p.goldBase && start >= p.skipGoldBefore;
      p.goldIdx += 1;
      p.goldBase = null;
      if (clean && !p.power) {
        const pool = this.settings.powers;
        p.power = pool[Math.floor(this.rng() * pool.length)];
        awarded = true;
      }
    }
    return awarded;
  }

  // Hechizos: el rival más cercano por delante; si vas primero, el más cercano por detrás.
  pickTarget(p) {
    const others = [...this.players.values()].filter((o) => o.id !== p.id && o.finishedMs === null);
    if (others.length === 0) return null;
    const ahead = others.filter((o) => o.pos >= p.pos).sort((a, b) => a.pos - b.pos);
    if (ahead.length) return ahead[0];
    return others.sort((a, b) => b.pos - a.pos)[0];
  }

  usePower(id) {
    const p = this.players.get(id);
    if (!p) throw new RoomError('NOT_IN_ROOM', 'No estás en esta sala.');
    this.requirePhase('playing');
    if (p.finishedMs !== null) throw new RoomError('BAD_PHASE', 'Ya terminaste.');
    if (!p.power) throw new RoomError('NO_POWER', 'No tienes ningún poder todavía.');
    const def = POWERS[p.power];
    const event = {
      by: p.id, byName: p.name, power: def.id, targetId: p.id, targetName: p.name,
      blocked: false, durationMs: def.durationMs ?? 0, jumpChars: def.jumpChars ?? 0,
    };

    if (def.kind === 'hex') {
      const target = this.pickTarget(p);
      if (!target) throw new RoomError('NO_TARGET', 'No hay rivales a quienes lanzar el hechizo.');
      event.targetId = target.id;
      event.targetName = target.name;
      event.blocked = target.shieldUntil > this.now();
    } else if (def.id === 'shield') {
      p.shieldUntil = this.now() + def.durationMs;
    } else if (def.id === 'jump') {
      p.allowance += def.jumpChars;
      p.skipGoldBefore = p.pos + def.jumpChars; // las doradas que se salten no dan poder
    }

    p.power = null;
    this.onEvent('power', event);
    this.emitState();
    return { power: def.id };
  }

  finishedCount() {
    return [...this.players.values()].filter((p) => p.finishedMs !== null).length;
  }

  checkEnd() {
    if (this.phase !== 'playing') return;
    if ([...this.players.values()].every((p) => p.finishedMs !== null)) this.finish();
  }

  finish() {
    if (this.phase !== 'playing') return;
    this.clearTimers();
    this.endedAt = this.now();
    this.phase = 'results';
    this.results = this.computeResults();
    this.applyScores(this.results);
    this.emitState();
  }

  // Reparte los puntos de la partida según el puesto y los suma al marcador de la sala.
  applyScores(rows) {
    this.round += 1;
    for (const row of rows) {
      const points = POINTS_BY_RANK[Math.min(row.rank, POINTS_BY_RANK.length) - 1];
      const entry = this.scores.get(row.id) ?? { score: 0, wins: 0, rounds: 0 };
      entry.score += points;
      entry.rounds += 1;
      if (row.rank === 1) entry.wins += 1;
      this.scores.set(row.id, entry);
      row.points = points;
      row.score = entry.score;
    }
  }

  // Marcador de quienes están ahora en la sala: más puntos primero; empata por victorias y nombre.
  standings() {
    return [...this.players.values()]
      .map((p) => {
        const s = this.scores.get(p.id) ?? { score: 0, wins: 0, rounds: 0 };
        return { id: p.id, name: p.name, color: p.color, score: s.score, wins: s.wins, rounds: s.rounds };
      })
      .sort((a, b) => b.score - a.score || b.wins - a.wins || a.name.localeCompare(b.name));
  }

  computeResults() {
    const { mode, duration } = this.settings;
    const elapsed = this.endedAt - this.startedAt;
    const rows = [...this.players.values()].map((p) => {
      const finished = p.finishedMs !== null;
      const timeMs = finished ? p.finishedMs : mode === 'time' ? duration * 1000 : elapsed;
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        pos: p.pos,
        total: this.text.length,
        wpm: wpm(p.pos, timeMs),
        accuracy: accuracy(p.keystrokes, p.errors),
        errors: p.errors,
        finished,
        timeMs,
      };
    });
    const byRace = (a, b) =>
      a.finished !== b.finished
        ? a.finished ? -1 : 1
        : a.finished
          ? a.timeMs - b.timeMs
          : b.pos - a.pos || b.accuracy - a.accuracy;
    const byTime = (a, b) => b.pos - a.pos || b.accuracy - a.accuracy || a.timeMs - b.timeMs;
    rows.sort(mode === 'race' ? byRace : byTime);
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }

  backToLobby(id) {
    if (!this.players.has(id)) throw new RoomError('NOT_IN_ROOM', 'No estás en esta sala.');
    this.requirePhase('results');
    this.phase = 'lobby';
    this.text = null;
    this.gold = [];
    this.results = null;
    this.startedAt = null;
    this.endedAt = null;
    this.resetPlayers();
    this.refreshLobby();
    this.emitState();
  }

  // ---------- utilidades ----------
  resetPlayers() {
    for (const p of this.players.values()) {
      p.pos = 0;
      p.errors = 0;
      p.keystrokes = 0;
      p.finishedMs = null;
      p.ready = false;
      Object.assign(p, freshPowerState());
    }
  }

  requireHost(id) {
    if (!this.players.has(id)) throw new RoomError('NOT_IN_ROOM', 'No estás en esta sala.');
    if (id !== this.hostId) throw new RoomError('NOT_HOST', 'Solo el anfitrión puede hacer esto.');
  }

  requirePhase(phase) {
    if (this.phase !== phase) throw new RoomError('BAD_PHASE', 'Acción no disponible ahora.');
  }

  clearTimers() {
    for (const t of Object.values(this.timers)) clearTimeout(t);
    this.timers = {};
  }

  dispose() {
    this.clearTimers();
  }

  emitState() {
    this.onEvent('state', this.toPublic());
  }

  // El texto se envía cuando empieza la cuenta regresiva, no durante la ficha.
  get revealsText() {
    return this.phase === 'countdown' || this.phase === 'playing' || this.phase === 'results';
  }

  toPublic() {
    return {
      code: this.code,
      hostId: this.hostId,
      public: this.public,
      autoStartInMs: this.autoStartAt === null ? null : Math.max(0, this.autoStartAt - this.now()),
      phase: this.phase,
      settings: { ...this.settings },
      introMs: this.introMs,
      info: this.phase === 'lobby' ? null : this.info,
      text: this.revealsText ? this.text : null,
      gold: this.revealsText ? this.gold : [],
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        pos: p.pos,
        errors: p.errors,
        finished: p.finishedMs !== null,
        ready: p.ready,
        power: p.power,
      })),
      results: this.results,
      round: this.round,
      standings: this.standings(),
    };
  }
}

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para evitar confusiones

export class RoomManager {
  constructor({ onEvent = () => {}, now = Date.now, rng = Math.random, timing = {} } = {}) {
    this.timing = timing;
    this.onEvent = onEvent;
    this.now = now;
    this.rng = rng;
    this.rooms = new Map();
    this.byPlayer = new Map();
  }

  generateCode() {
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      let code = '';
      for (let i = 0; i < 4; i += 1) code += CODE_LETTERS[Math.floor(this.rng() * CODE_LETTERS.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('NO_CODES', 'No hay códigos de sala disponibles.');
  }

  // `settings` son los últimos ajustes del anfitrión; si no son válidos, se usan los de por defecto.
  create(id, name, settings, { isPublic = false } = {}) {
    if (this.byPlayer.has(id)) throw new RoomError('ALREADY_IN_ROOM', 'Ya estás en una sala.');
    sanitizeName(name);
    const code = this.generateCode();
    const room = new Room(code, {
      now: this.now,
      rng: this.rng,
      timing: this.timing,
      onEvent: (type, payload) => this.onEvent(code, type, payload),
    });
    try {
      if (settings) room.settings = mergeSettings(initialSettings(), settings);
    } catch {
      /* ajustes inválidos: se queda con los de por defecto */
    }
    room.public = isPublic;
    this.rooms.set(code, room);
    this.byPlayer.set(id, code);
    room.addPlayer(id, name);
    return room;
  }

  join(rawCode, id, name) {
    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('NOT_FOUND', 'Esa sala no existe.');
    const current = this.byPlayer.get(id);
    if (current && current !== code) throw new RoomError('ALREADY_IN_ROOM', 'Ya estás en otra sala.');
    room.addPlayer(id, name);
    this.byPlayer.set(id, code);
    return room;
  }

  // Emparejamiento rápido: entra a la sala pública en espera con más gente; si no hay, crea una.
  quickMatch(id, name, settings) {
    if (this.byPlayer.has(id)) throw new RoomError('ALREADY_IN_ROOM', 'Ya estás en una sala.');
    sanitizeName(name);
    const open = [...this.rooms.values()]
      .filter((r) => r.public && r.phase === 'lobby' && r.players.size < MAX_PLAYERS)
      .sort((a, b) => b.players.size - a.players.size);
    if (open.length) return this.join(open[0].code, id, name);
    return this.create(id, name, settings, { isPublic: true });
  }

  // Cuánta gente hay jugando online ahora mismo.
  onlineInfo() {
    let players = 0;
    let lobbies = 0;
    for (const r of this.rooms.values()) {
      if (!r.public) continue;
      players += r.players.size;
      if (r.phase === 'lobby') lobbies += 1;
    }
    return { players, lobbies };
  }

  roomOf(id) {
    const code = this.byPlayer.get(id);
    return code ? this.rooms.get(code) ?? null : null;
  }

  requireRoom(id) {
    const room = this.roomOf(id);
    if (!room) throw new RoomError('NOT_IN_ROOM', 'No estás en ninguna sala.');
    return room;
  }

  leave(id) {
    const code = this.byPlayer.get(id);
    if (!code) return null;
    this.byPlayer.delete(id);
    const room = this.rooms.get(code);
    if (!room) return null;
    if (room.removePlayer(id)) this.rooms.delete(code);
    return code;
  }

  dispose() {
    for (const room of this.rooms.values()) room.dispose();
    this.rooms.clear();
    this.byPlayer.clear();
  }
}
