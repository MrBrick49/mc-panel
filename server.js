const path = require('path');
const fs = require('fs-extra');
const crypto = require('crypto');
const runtimeHome = process.env.MC_PANEL_HOME ? path.resolve(process.env.MC_PANEL_HOME) : __dirname;
const explicitEnvFile = typeof process.env.MC_PANEL_ENV_FILE === 'string' && process.env.MC_PANEL_ENV_FILE.trim()
    ? path.resolve(process.env.MC_PANEL_ENV_FILE.trim())
    : '';
const envCandidates = [
    explicitEnvFile,
    path.join(runtimeHome, '.env'),
    path.join(__dirname, '.env')
];
const resolvedEnvFile = envCandidates.find((candidate, index) => (
    candidate && envCandidates.indexOf(candidate) === index && fs.existsSync(candidate)
));

if (resolvedEnvFile) {
    require('dotenv').config({ path: resolvedEnvFile });
} else {
    require('dotenv').config();
}

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const os = require('os');
const { spawn, execFile } = require('child_process');
const multer = require('multer');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

// Ensure directories exist
const BASE_DIR = __dirname;
const APP_HOME = runtimeHome;
const DATA_DIR = path.join(APP_HOME, 'data');
const SERVERS_DIR = path.join(DATA_DIR, 'servers');
const LOGS_DIR = path.join(DATA_DIR, 'logs');
const VERSIONS_DIR = path.join(APP_HOME, 'versions');
const CONFIG_FILE = path.join(DATA_DIR, 'servers.json');
const PANEL_SETTINGS_FILE = path.join(APP_HOME, 'panel-settings.json');
const STATIC_DIR = path.join(BASE_DIR, 'public');

fs.ensureDirSync(SERVERS_DIR);
fs.ensureDirSync(LOGS_DIR);
fs.ensureDirSync(VERSIONS_DIR);
fs.ensureDirSync(APP_HOME);

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = process.env.PORT || 3000;
const PANEL_BIND_HOST = typeof process.env.MC_PANEL_BIND_HOST === 'string' && process.env.MC_PANEL_BIND_HOST.trim()
    ? process.env.MC_PANEL_BIND_HOST.trim()
    : '127.0.0.1';
const ENV_PANEL_PASSWORD = typeof process.env.PANEL_PASSWORD === 'string' ? process.env.PANEL_PASSWORD.trim() : '';
const ENV_CURSEFORGE_API_KEY = typeof process.env.CURSEFORGE_API_KEY === 'string' ? process.env.CURSEFORGE_API_KEY.trim() : '';
const CURSEFORGE_GAME_ID = 432;
const METRICS_POLL_INTERVAL_MS = 4000;
const SERVER_TYPE_STANDARD = 'minecraft';
const SERVER_TYPE_VELOCITY = 'velocity';
const DEFAULT_REMOTE_PANEL_PORT = 3210;
const MAX_SERVER_LOG_LINES = 1000;
const DEFAULT_IDLE_SHUTDOWN_MINUTES = 30;
const POWER_CHECK_INTERVAL_MS = 60 * 1000;
const HOST_SHUTDOWN_COMMAND = typeof process.env.MC_PANEL_HOST_SHUTDOWN_COMMAND === 'string'
    ? process.env.MC_PANEL_HOST_SHUTDOWN_COMMAND.trim()
    : '';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_RATE_LIMIT_MAX_FAILURES = 6;
const LOGIN_RATE_LIMIT_LOCK_MS = 15 * 60 * 1000;
const activeSessionTokens = new Map();
const loginAttempts = new Map();

function getDefaultHostShutdownCommand(delaySeconds = 60) {
    const seconds = Number.isFinite(Number(delaySeconds)) && Number(delaySeconds) >= 0
        ? Math.round(Number(delaySeconds))
        : 60;
    if (process.platform === 'win32') return `shutdown /s /t ${seconds}`;
    return 'systemctl poweroff';
}

function getDefaultHostShutdownCancelCommand() {
    if (process.platform === 'win32') return 'shutdown /a';
    return 'shutdown -c';
}

function parseMemoryToBytes(value) {
    if (!value || typeof value !== 'string') return null;

    const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*([kmgt]?)b?$/i);
    if (!match) return null;

    const amount = Number(match[1]);
    const unit = (match[2] || '').toUpperCase();
    const powers = { '': 0, K: 1, M: 2, G: 3, T: 4 };

    return Math.round(amount * (1024 ** powers[unit]));
}

function normalizeMemoryValue(value) {
    if (!value || typeof value !== 'string') return null;

    const match = value.trim().match(/^(\d+)\s*([kmgt])b?$/i);
    if (!match) return null;

    return `${match[1]}${match[2].toUpperCase()}`;
}

function normalizePlayitConfig(config = {}) {
    return {
        publicAddress: typeof config.publicAddress === 'string' ? config.publicAddress.trim() : ''
    };
}

function normalizeServerType(value) {
    return value === SERVER_TYPE_VELOCITY ? SERVER_TYPE_VELOCITY : SERVER_TYPE_STANDARD;
}

function parsePort(value, fallback = 25565) {
    const port = Number(value);
    return Number.isInteger(port) && port > 0 && port <= 65535 ? port : fallback;
}

function normalizeRemoteAccessConfig(config = {}) {
    return {
        enabled: Boolean(config.enabled),
        port: parsePort(config.port, DEFAULT_REMOTE_PANEL_PORT)
    };
}

function normalizePowerConfig(config = {}) {
    const idleMinutes = Number(config.idleShutdownMinutes);

    return {
        idleShutdownEnabled: config.idleShutdownEnabled !== false,
        idleShutdownMinutes: Number.isFinite(idleMinutes) && idleMinutes >= 1
            ? Math.round(idleMinutes)
            : DEFAULT_IDLE_SHUTDOWN_MINUTES,
        shutdownHostWhenAllServersStopped: Boolean(config.shutdownHostWhenAllServersStopped)
    };
}

function normalizePowerGatewayConfig(config = {}) {
    return {
        defaultStartServerId: typeof config.defaultStartServerId === 'string'
            ? config.defaultStartServerId.trim()
            : ''
    };
}

function normalizeHostPowerConfig(config = {}) {
    const idleMinutes = Number(config.serverIdleShutdownMinutes);
    const shutdownDelayMinutes = Number(config.shutdownDelayMinutes);
    const normalizedShutdownDelayMinutes = Number.isFinite(shutdownDelayMinutes) && shutdownDelayMinutes >= 0
        ? Math.round(shutdownDelayMinutes)
        : 1;
    const rawCommand = typeof config.shutdownCommand === 'string' ? config.shutdownCommand.trim() : '';
    const command = rawCommand && !/^shutdown\s+\/s\s+\/t\s+\d+$/i.test(rawCommand)
        ? rawCommand
        : (HOST_SHUTDOWN_COMMAND || getDefaultHostShutdownCommand(normalizedShutdownDelayMinutes * 60));
    const cancelCommand = typeof config.shutdownCancelCommand === 'string' && config.shutdownCancelCommand.trim()
        ? config.shutdownCancelCommand.trim()
        : getDefaultHostShutdownCancelCommand();

    return {
        shutdownAfterIdle: Boolean(config.shutdownAfterIdle),
        serverIdleShutdownMinutes: Number.isFinite(idleMinutes) && idleMinutes >= 1
            ? Math.round(idleMinutes)
            : DEFAULT_IDLE_SHUTDOWN_MINUTES,
        shutdownDelayMinutes: normalizedShutdownDelayMinutes,
        shutdownCommand: command,
        shutdownCancelCommand: cancelCommand
    };
}

function normalizeVelocityConfig(config = {}) {
    const backendServerIds = Array.isArray(config.backendServerIds)
        ? Array.from(new Set(config.backendServerIds.map((id) => String(id || '').trim()).filter(Boolean)))
        : [];

    return {
        backendServerIds,
        bindAddress: typeof config.bindAddress === 'string' && config.bindAddress.trim()
            ? config.bindAddress.trim()
            : `0.0.0.0:${parsePort(config.bindPort, 25565)}`,
        forwardingMode: config.forwardingMode === 'legacy' ? 'legacy' : 'modern',
        motd: typeof config.motd === 'string' && config.motd.trim()
            ? config.motd.trim()
            : '<#22c55e>MC Panel Proxy'
    };
}

function parseVelocityBindPort(bindAddress) {
    if (typeof bindAddress !== 'string') return 25565;

    const match = bindAddress.trim().match(/:(\d+)$/);
    return parsePort(match ? match[1] : null, 25565);
}

function escapeTomlString(value) {
    return String(value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function generateForwardingSecret() {
    return crypto.randomBytes(32).toString('hex');
}

function derivePasswordHash(password, salt = crypto.randomBytes(16).toString('hex')) {
    const normalizedPassword = String(password || '');
    const hash = crypto.scryptSync(normalizedPassword, salt, 64).toString('hex');

    return { salt, hash };
}

function verifyDerivedPassword(password, storedHash, salt) {
    if (!storedHash || !salt) return false;

    const candidateHash = derivePasswordHash(password, salt).hash;
    const storedBuffer = Buffer.from(storedHash, 'hex');
    const candidateBuffer = Buffer.from(candidateHash, 'hex');

    if (storedBuffer.length !== candidateBuffer.length) return false;
    return crypto.timingSafeEqual(storedBuffer, candidateBuffer);
}

function createSessionToken() {
    const token = crypto.randomBytes(32).toString('hex');
    activeSessionTokens.set(token, {
        role: 'admin',
        guestId: '',
        serverIds: null,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS
    });
    return token;
}

function createSessionTokenForPrincipal(principal = {}) {
    const token = crypto.randomBytes(32).toString('hex');
    activeSessionTokens.set(token, {
        role: principal.role === 'guest' ? 'guest' : 'admin',
        guestId: typeof principal.guestId === 'string' ? principal.guestId : '',
        serverIds: Array.isArray(principal.serverIds) ? Array.from(new Set(principal.serverIds.map(String).filter(Boolean))) : null,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS
    });
    return token;
}

function revokeSessionToken(token) {
    if (token) activeSessionTokens.delete(token);
}

function revokeAllSessionTokens() {
    activeSessionTokens.clear();
}

function revokeOtherSessionTokens(currentToken) {
    for (const token of activeSessionTokens.keys()) {
        if (token !== currentToken) activeSessionTokens.delete(token);
    }
}

function cleanupExpiredSessionTokens() {
    const now = Date.now();
    for (const [token, session] of activeSessionTokens.entries()) {
        if (!session || session.expiresAt <= now) {
            activeSessionTokens.delete(token);
        }
    }
}

function getLocalNetworkAddresses() {
    try {
        const interfaces = os.networkInterfaces();
        const addresses = [];

        for (const entries of Object.values(interfaces || {})) {
            if (!Array.isArray(entries)) continue;

            for (const entry of entries) {
                if (!entry || entry.internal) continue;

                const family = typeof entry.family === 'string'
                    ? entry.family
                    : entry.family === 4
                        ? 'IPv4'
                        : '';

                if (family !== 'IPv4') continue;

                const address = String(entry.address || '').trim();
                if (address) addresses.push(address);
            }
        }

        return Array.from(new Set(addresses));
    } catch {
        return [];
    }
}

function buildPanelUrl(host, port) {
    if (!host || !port) return '';
    return `http://${host}:${port}`;
}

function isLanReachableHost(host) {
    return host === '0.0.0.0' || host === '::';
}

function extractBearerToken(value) {
    if (typeof value !== 'string') return '';

    const match = value.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : value.trim();
}

function isAuthorizedToken(token) {
    cleanupExpiredSessionTokens();
    if (!token || !activeSessionTokens.has(token)) return false;

    const session = activeSessionTokens.get(token);
    if (!session || session.expiresAt <= Date.now()) {
        activeSessionTokens.delete(token);
        return false;
    }

    session.expiresAt = Date.now() + SESSION_TTL_MS;
    return true;
}

function getSession(token) {
    return isAuthorizedToken(token) ? activeSessionTokens.get(token) : null;
}

function getClientAddress(req) {
    return String(req.ip || req.socket?.remoteAddress || 'unknown');
}

function getLoginAttemptState(req) {
    const key = getClientAddress(req);
    const now = Date.now();
    const state = loginAttempts.get(key) || {
        failures: 0,
        firstFailureAt: now,
        lockedUntil: 0
    };

    if (now - state.firstFailureAt > LOGIN_RATE_LIMIT_WINDOW_MS) {
        state.failures = 0;
        state.firstFailureAt = now;
        state.lockedUntil = 0;
    }

    loginAttempts.set(key, state);
    return { key, state };
}

function isLoginLocked(req) {
    const { state } = getLoginAttemptState(req);
    return state.lockedUntil && state.lockedUntil > Date.now();
}

function recordLoginFailure(req) {
    const { key, state } = getLoginAttemptState(req);
    state.failures += 1;

    if (state.failures >= LOGIN_RATE_LIMIT_MAX_FAILURES) {
        state.lockedUntil = Date.now() + LOGIN_RATE_LIMIT_LOCK_MS;
    }

    loginAttempts.set(key, state);
}

function clearLoginFailures(req) {
    loginAttempts.delete(getClientAddress(req));
}

function applySecurityHeaders(_req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        "script-src 'self' https://unpkg.com",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https://cdn-icons-png.flaticon.com",
        "connect-src 'self' ws: wss:",
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'"
    ].join('; '));
    next();
}

function isPasswordStrongEnough(password) {
    const value = String(password || '');
    if (value.trim().length < 10) return false;

    const normalized = value.trim().toLowerCase();
    const blocked = new Set([
        'admin',
        'password',
        'passwort',
        'minecraft',
        'mein123passwort',
        '1234567890',
        'qwertzuiop'
    ]);

    return !blocked.has(normalized);
}

function generateGuestAccessCode() {
    return crypto.randomBytes(9).toString('base64url');
}

function sanitizeGuestName(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
}

function sanitizeAuditDetail(value, maxLength = 160) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function getServerRoot(id) {
    const serverEntry = manager.servers[id];
    if (!serverEntry?.config?.dir) return null;
    return path.resolve(SERVERS_DIR, serverEntry.config.dir);
}

function resolveServerPath(id, relativePath = '') {
    const serverRoot = getServerRoot(id);
    if (!serverRoot) return null;

    const targetPath = path.resolve(serverRoot, String(relativePath || ''));
    const relative = path.relative(serverRoot, targetPath);
    if (relative && (relative.startsWith('..') || path.isAbsolute(relative))) return null;
    return { serverRoot, targetPath };
}

function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '-';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = bytes;
    let unitIndex = 0;

    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex += 1;
    }

    const digits = value >= 100 || unitIndex === 0 ? 0 : 1;
    return `${value.toFixed(digits)} ${units[unitIndex]}`;
}

function getLogicalCpuCount() {
    try {
        return Math.max(1, os.cpus().length);
    } catch {
        return 1;
    }
}

function normalizeCpuPercent(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
    const normalized = value / getLogicalCpuCount();
    return Math.max(0, Math.min(100, Math.round(normalized * 10) / 10));
}

function formatDuration(ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '-';

    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
    if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
    return `${seconds}s`;
}

class PanelSettingsManager {
    constructor() {
        this.settings = this.createDefaultSettings();
        this.loadPromise = this.load();
    }

    createDefaultSettings() {
        return {
            setupCompleted: false,
            auth: {
                passwordHash: '',
                passwordSalt: '',
                guests: []
            },
            integrations: {
                curseforgeApiKey: ''
            },
            remoteAccess: {
                enabled: false,
                port: DEFAULT_REMOTE_PANEL_PORT
            },
            powerGateway: {
                defaultStartServerId: ''
            },
            hostPower: {
                shutdownAfterIdle: false,
                serverIdleShutdownMinutes: DEFAULT_IDLE_SHUTDOWN_MINUTES,
                shutdownDelayMinutes: 1,
                shutdownCommand: HOST_SHUTDOWN_COMMAND || getDefaultHostShutdownCommand(60),
                shutdownCancelCommand: getDefaultHostShutdownCancelCommand()
            },
            configuredAt: null,
            updatedAt: null
        };
    }

    normalizeSettings(raw = {}) {
        const defaults = this.createDefaultSettings();
        const auth = raw && typeof raw.auth === 'object' ? raw.auth : {};
        const integrations = raw && typeof raw.integrations === 'object' ? raw.integrations : {};
        const remoteAccess = raw && typeof raw.remoteAccess === 'object' ? raw.remoteAccess : {};
        const powerGateway = raw && typeof raw.powerGateway === 'object' ? raw.powerGateway : {};
        const hostPower = raw && typeof raw.hostPower === 'object' ? raw.hostPower : {};
        const hasStoredPassword = typeof auth.passwordHash === 'string' && auth.passwordHash
            && typeof auth.passwordSalt === 'string' && auth.passwordSalt;
        const guests = Array.isArray(auth.guests)
            ? auth.guests
                .filter((guest) => guest && typeof guest === 'object')
                .map((guest) => ({
                    id: typeof guest.id === 'string' && guest.id ? guest.id : crypto.randomBytes(8).toString('hex'),
                    name: sanitizeGuestName(guest.name) || 'Gast',
                    passwordHash: typeof guest.passwordHash === 'string' ? guest.passwordHash : '',
                    passwordSalt: typeof guest.passwordSalt === 'string' ? guest.passwordSalt : '',
                    serverIds: Array.isArray(guest.serverIds) ? guest.serverIds.map(String).filter(Boolean) : [],
                    createdAt: typeof guest.createdAt === 'string' ? guest.createdAt : new Date().toISOString(),
                    lastLoginAt: typeof guest.lastLoginAt === 'string' ? guest.lastLoginAt : null,
                    lastIp: typeof guest.lastIp === 'string' ? guest.lastIp : '',
                    lastAccessAt: typeof guest.lastAccessAt === 'string' ? guest.lastAccessAt : null,
                    auditLog: Array.isArray(guest.auditLog)
                        ? guest.auditLog
                            .filter((entry) => entry && typeof entry === 'object')
                            .map((entry) => ({
                                at: typeof entry.at === 'string' ? entry.at : new Date().toISOString(),
                                ip: typeof entry.ip === 'string' ? entry.ip : '',
                                serverId: typeof entry.serverId === 'string' ? entry.serverId : '',
                                action: sanitizeAuditDetail(entry.action, 80),
                                detail: sanitizeAuditDetail(entry.detail, 180)
                            }))
                            .slice(-80)
                        : []
                }))
                .filter((guest) => guest.passwordHash && guest.passwordSalt && guest.serverIds.length)
            : [];

        return {
            setupCompleted: Boolean(raw.setupCompleted || hasStoredPassword),
            auth: {
                passwordHash: typeof auth.passwordHash === 'string' ? auth.passwordHash : defaults.auth.passwordHash,
                passwordSalt: typeof auth.passwordSalt === 'string' ? auth.passwordSalt : defaults.auth.passwordSalt,
                guests
            },
            integrations: {
                curseforgeApiKey: typeof integrations.curseforgeApiKey === 'string'
                    ? integrations.curseforgeApiKey.trim()
                    : defaults.integrations.curseforgeApiKey
            },
            remoteAccess: normalizeRemoteAccessConfig({
                ...defaults.remoteAccess,
                ...remoteAccess
            }),
            powerGateway: normalizePowerGatewayConfig({
                ...defaults.powerGateway,
                ...powerGateway
            }),
            hostPower: normalizeHostPowerConfig({
                ...defaults.hostPower,
                ...hostPower
            }),
            configuredAt: typeof raw.configuredAt === 'string' ? raw.configuredAt : defaults.configuredAt,
            updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : defaults.updatedAt
        };
    }

    async load() {
        try {
            if (await fs.pathExists(PANEL_SETTINGS_FILE)) {
                const raw = await fs.readJson(PANEL_SETTINGS_FILE);
                this.settings = this.normalizeSettings(raw);
                return;
            }
        } catch (err) {
            console.error('[PANEL] Konnte panel-settings.json nicht laden:', err);
        }

        this.settings = this.createDefaultSettings();
    }

    async ensureLoaded() {
        await this.loadPromise;
    }

    async save() {
        this.settings.updatedAt = new Date().toISOString();
        await fs.writeJson(PANEL_SETTINGS_FILE, this.settings, { spaces: 2 });
    }

    hasStoredPassword() {
        return Boolean(this.settings.auth.passwordHash && this.settings.auth.passwordSalt);
    }

    hasConfiguredPassword() {
        return this.hasStoredPassword() || Boolean(ENV_PANEL_PASSWORD);
    }

    requiresSetup() {
        return !this.hasConfiguredPassword();
    }

    getCurseForgeApiKey() {
        return this.settings.integrations.curseforgeApiKey || ENV_CURSEFORGE_API_KEY;
    }

    getRemoteAccessConfig() {
        return normalizeRemoteAccessConfig(this.settings.remoteAccess);
    }

    getPowerGatewayConfig() {
        return normalizePowerGatewayConfig(this.settings.powerGateway);
    }

    getHostPowerConfig() {
        return normalizeHostPowerConfig(this.settings.hostPower);
    }

    getSetupStatus() {
        return {
            setupRequired: this.requiresSetup(),
            setupCompleted: !this.requiresSetup(),
            hasStoredPassword: this.hasStoredPassword(),
            hasEnvPassword: Boolean(ENV_PANEL_PASSWORD),
            hasCurseForgeApiKey: Boolean(this.getCurseForgeApiKey())
        };
    }

    getSettingsSnapshot() {
        const remoteAccess = this.getRemoteAccessConfig();
        const powerGateway = this.getPowerGatewayConfig();
        const hostPower = this.getHostPowerConfig();

        return {
            hasStoredPassword: this.hasStoredPassword(),
            hasEnvPassword: Boolean(ENV_PANEL_PASSWORD),
            hasStoredCurseForgeApiKey: Boolean(this.settings.integrations.curseforgeApiKey),
            hasCurseForgeApiKey: Boolean(this.getCurseForgeApiKey()),
            storedCurseForgeApiKey: this.settings.integrations.curseforgeApiKey || '',
            remoteAccessEnabled: remoteAccess.enabled,
            remoteAccessPort: remoteAccess.port,
            powerGatewayDefaultStartServerId: powerGateway.defaultStartServerId,
            hostShutdownAfterIdle: hostPower.shutdownAfterIdle,
            hostServerIdleShutdownMinutes: hostPower.serverIdleShutdownMinutes,
            hostShutdownDelayMinutes: hostPower.shutdownDelayMinutes,
            hostShutdownCommand: hostPower.shutdownCommand
        };
    }

    verifyPassword(password) {
        if (this.hasStoredPassword()) {
            return verifyDerivedPassword(password, this.settings.auth.passwordHash, this.settings.auth.passwordSalt);
        }

        if (ENV_PANEL_PASSWORD) {
            return password === ENV_PANEL_PASSWORD;
        }

        return false;
    }

    verifyGuestAccessCode(accessCode) {
        const guests = Array.isArray(this.settings.auth.guests) ? this.settings.auth.guests : [];
        for (const guest of guests) {
            if (verifyDerivedPassword(accessCode, guest.passwordHash, guest.passwordSalt)) {
                return {
                    id: guest.id,
                    name: guest.name,
                    serverIds: Array.isArray(guest.serverIds) ? guest.serverIds : []
                };
            }
        }

        return null;
    }

    listGuestAccess() {
        const guests = Array.isArray(this.settings.auth.guests) ? this.settings.auth.guests : [];
        return guests.map((guest) => ({
            id: guest.id,
            name: guest.name,
            serverIds: Array.isArray(guest.serverIds) ? guest.serverIds : [],
            createdAt: guest.createdAt,
            lastLoginAt: guest.lastLoginAt || null,
            lastIp: guest.lastIp || '',
            lastAccessAt: guest.lastAccessAt || null,
            auditLog: Array.isArray(guest.auditLog) ? guest.auditLog.slice(-30).reverse() : []
        }));
    }

    async recordGuestLogin(guestId, ip) {
        const guest = (this.settings.auth.guests || []).find((entry) => entry.id === guestId);
        if (!guest) return;

        const now = new Date().toISOString();
        guest.lastLoginAt = now;
        guest.lastIp = ip;
        guest.lastAccessAt = now;
        guest.auditLog = [
            ...(Array.isArray(guest.auditLog) ? guest.auditLog : []),
            { at: now, ip, serverId: '', action: 'login', detail: 'Gast hat sich angemeldet.' }
        ].slice(-80);
        await this.save();
    }

    async recordGuestAudit(guestId, { ip = '', serverId = '', action = '', detail = '' } = {}) {
        if (!guestId) return;
        const guest = (this.settings.auth.guests || []).find((entry) => entry.id === guestId);
        if (!guest) return;

        const now = new Date().toISOString();
        guest.lastAccessAt = now;
        if (ip) guest.lastIp = ip;
        guest.auditLog = [
            ...(Array.isArray(guest.auditLog) ? guest.auditLog : []),
            {
                at: now,
                ip,
                serverId: String(serverId || ''),
                action: sanitizeAuditDetail(action, 80),
                detail: sanitizeAuditDetail(detail, 180)
            }
        ].slice(-80);
        await this.save();
    }

    async createGuestAccess({ name, serverId }) {
        const normalizedName = sanitizeGuestName(name) || 'Gast';
        const normalizedServerId = String(serverId || '').trim();
        if (!normalizedServerId || !manager.servers[normalizedServerId]) {
            return { ok: false, message: 'Bitte einen vorhandenen Server auswÃ¤hlen.' };
        }

        const accessCode = generateGuestAccessCode();
        const { salt, hash } = derivePasswordHash(accessCode);
        const guest = {
            id: crypto.randomBytes(8).toString('hex'),
            name: normalizedName,
            passwordHash: hash,
            passwordSalt: salt,
            serverIds: [normalizedServerId],
            createdAt: new Date().toISOString(),
            lastLoginAt: null,
            lastIp: '',
            lastAccessAt: null,
            auditLog: []
        };

        this.settings.auth.guests = [
            ...(Array.isArray(this.settings.auth.guests) ? this.settings.auth.guests : []),
            guest
        ];
        await this.save();

        return {
            ok: true,
            guest: {
                id: guest.id,
                name: guest.name,
                serverIds: guest.serverIds,
                createdAt: guest.createdAt,
                lastLoginAt: guest.lastLoginAt,
                lastIp: guest.lastIp,
                lastAccessAt: guest.lastAccessAt,
                auditLog: guest.auditLog
            },
            accessCode
        };
    }

    async deleteGuestAccess(guestId) {
        const guests = Array.isArray(this.settings.auth.guests) ? this.settings.auth.guests : [];
        const nextGuests = guests.filter((guest) => guest.id !== guestId);
        if (nextGuests.length === guests.length) {
            return { ok: false, message: 'Gastzugang nicht gefunden.' };
        }

        this.settings.auth.guests = nextGuests;
        await this.save();

        for (const [token, session] of activeSessionTokens.entries()) {
            if (session?.role === 'guest' && session.guestId === guestId) {
                activeSessionTokens.delete(token);
            }
        }

        return { ok: true, message: 'Gastzugang entfernt.' };
    }

    async initialize({ password, curseforgeApiKey = '' }) {
        const { salt, hash } = derivePasswordHash(password);
        const now = new Date().toISOString();

        this.settings = this.normalizeSettings({
            ...this.settings,
            setupCompleted: true,
            auth: {
                passwordHash: hash,
                passwordSalt: salt,
                guests: []
            },
            integrations: {
                curseforgeApiKey: typeof curseforgeApiKey === 'string' ? curseforgeApiKey.trim() : ''
            },
            configuredAt: this.settings.configuredAt || now,
            updatedAt: now
        });

        await this.save();
    }

    async update({ newPassword = null, curseforgeApiKey = null, remoteAccess = null, powerGateway = null, hostPower = null }) {
        const nextAuth = newPassword
            ? (() => {
                const { salt, hash } = derivePasswordHash(newPassword);
            return {
                    passwordHash: hash,
                    passwordSalt: salt,
                    guests: this.settings.auth.guests || []
                };
            })()
            : this.settings.auth;

        const nextIntegrations = typeof curseforgeApiKey === 'string'
            ? {
                ...this.settings.integrations,
                curseforgeApiKey: curseforgeApiKey.trim()
            }
            : this.settings.integrations;

        const nextRemoteAccess = remoteAccess
            ? normalizeRemoteAccessConfig(remoteAccess)
            : this.getRemoteAccessConfig();
        const nextPowerGateway = powerGateway
            ? normalizePowerGatewayConfig(powerGateway)
            : this.getPowerGatewayConfig();
        const nextHostPower = hostPower
            ? normalizeHostPowerConfig(hostPower)
            : this.getHostPowerConfig();

        const now = new Date().toISOString();
        this.settings = this.normalizeSettings({
            ...this.settings,
            setupCompleted: true,
            auth: nextAuth,
            integrations: nextIntegrations,
            remoteAccess: nextRemoteAccess,
            powerGateway: nextPowerGateway,
            hostPower: nextHostPower,
            configuredAt: this.settings.configuredAt || now,
            updatedAt: now
        });

        await this.save();
    }
}

class ServerManager {
    constructor() {
        this.servers = {}; // id -> { config, process, logs }
        this.metricPollers = {};
        this.powerPollers = {};
        this.hostShutdownPending = false;
        this.loadConfigs();
    }

    createServerState(config) {
        const normalizedConfig = {
            ...config,
            type: normalizeServerType(config.type),
            playit: normalizePlayitConfig(config.playit),
            velocity: normalizeVelocityConfig(config.velocity),
            power: normalizePowerConfig(config.power)
        };

        return {
            config: normalizedConfig,
            process: null,
            logs: [],
            stats: {
                memoryUsedBytes: null,
                runtimeMemory: null,
                cpuPercent: null,
                startedAt: null,
                lastMetricAt: null
            },
            power: {
                lastPlayerCount: null,
                lastSeenPlayerAt: null,
                lastCheckedAt: null,
                lastListRequestAt: null,
                waitingForList: false,
                idleStopRequested: false
            }
        };
    }

    async loadConfigs() {
        if (await fs.exists(CONFIG_FILE)) {
            const data = await fs.readJson(CONFIG_FILE);
            for (const id in data) {
                this.servers[id] = this.createServerState(data[id]);
                this.servers[id].logs = this.loadLogs(id);
            }
        } else {
            // Start with empty servers list
            await this.saveConfigs();
        }
    }

    async saveConfigs() {
        const data = {};
        for (const id in this.servers) {
            data[id] = this.servers[id].config;
        }
        await fs.writeJson(CONFIG_FILE, data, { spaces: 2 });
    }

    isRunning(id) {
        const s = this.servers[id];
        return s && s.process !== null && s.process.pid !== undefined && !s.process.killed;
    }

    getLogFile(id) {
        const safeId = String(id || '').replace(/[^a-z0-9_-]/gi, '_');
        return path.join(LOGS_DIR, `${safeId}.log`);
    }

    loadLogs(id) {
        const logFile = this.getLogFile(id);
        if (!fs.existsSync(logFile)) return [];

        try {
            return fs.readFileSync(logFile, 'utf8')
                .split(/\r?\n/)
                .filter(Boolean)
                .slice(-MAX_SERVER_LOG_LINES);
        } catch (err) {
            console.error(`[PANEL] Konnte Logdatei fuer ${id} nicht laden:`, err);
            return [];
        }
    }

    saveLogs(id) {
        const s = this.servers[id];
        if (!s) return;

        try {
            fs.writeFileSync(this.getLogFile(id), `${s.logs.slice(-MAX_SERVER_LOG_LINES).join('\n')}\n`);
        } catch (err) {
            console.error(`[PANEL] Konnte Logdatei fuer ${id} nicht speichern:`, err);
        }
    }

    addLog(id, message) {
        const s = this.servers[id];
        if (!s) return;

        const logLine = `[${new Date().toLocaleTimeString()}] ${message}`;
        s.logs.push(logLine);
        if (s.logs.length > MAX_SERVER_LOG_LINES) s.logs.shift();
        this.saveLogs(id);
        
        io.to(`server:${id}`).emit('log', logLine);
    }

    getServerDirectory(id) {
        const s = this.servers[id];
        if (!s) return null;
        return path.join(SERVERS_DIR, s.config.dir);
    }

    getServerPort(id) {
        const s = this.servers[id];
        if (!s) return 25565;

        if (s.config.type === SERVER_TYPE_VELOCITY) {
            return parseVelocityBindPort(s.config.velocity?.bindAddress);
        }

        const serverDir = this.getServerDirectory(id);
        if (!serverDir) return 25565;

        const propertiesPath = path.join(serverDir, 'server.properties');
        if (!fs.existsSync(propertiesPath)) return 25565;

        try {
            const content = fs.readFileSync(propertiesPath, 'utf8');
            const portLine = content.split(/\r?\n/).find(line => line.startsWith('server-port='));
            const port = Number(portLine?.split('=')[1]);
            return Number.isFinite(port) && port > 0 ? port : 25565;
        } catch {
            return 25565;
        }
    }

    async getStatus(id) {
        const s = this.servers[id];
        if (!s) return null;

        const activeMemoryLimit = s.stats.runtimeMemory || s.config.memory;
        const memoryLimitBytes = parseMemoryToBytes(activeMemoryLimit);
        const memoryUsedBytes = s.stats.memoryUsedBytes;
        const uptimeMs = this.isRunning(id) && s.stats.startedAt
            ? Math.max(0, Date.now() - s.stats.startedAt)
            : null;
        const memoryPercent = memoryLimitBytes && memoryUsedBytes !== null
            ? Math.min(100, Math.round((memoryUsedBytes / memoryLimitBytes) * 100))
            : null;

        return {
            ...s.config,
            serverType: s.config.type,
            serverTypeLabel: s.config.type === SERVER_TYPE_VELOCITY ? 'Velocity Proxy' : 'Minecraft Server',
            online: this.isRunning(id),
            pid: s.process ? s.process.pid : '-',
            memoryLimit: activeMemoryLimit || '-',
            memoryLimitBytes,
            configuredMemory: s.config.memory || '-',
            memoryUsed: memoryUsedBytes === null ? '-' : formatBytes(memoryUsedBytes),
            memoryUsedBytes,
            memoryPercent,
            cpuPercent: s.stats.cpuPercent,
            uptimeMs,
            uptime: uptimeMs === null ? '-' : formatDuration(uptimeMs),
            lastMetricAt: s.stats.lastMetricAt,
            pendingMemoryRestart: Boolean(
                this.isRunning(id)
                && s.stats.runtimeMemory
                && s.config.memory
                && s.config.memory !== s.stats.runtimeMemory
            ),
            power: {
                ...s.config.power,
                lastPlayerCount: s.power.lastPlayerCount,
                lastSeenPlayerAt: s.power.lastSeenPlayerAt,
                lastCheckedAt: s.power.lastCheckedAt,
                lastListRequestAt: s.power.lastListRequestAt,
                idleStopRequested: s.power.idleStopRequested
            },
            velocity: {
                ...s.config.velocity,
                bindPort: this.getServerPort(id),
                backendServers: (s.config.velocity?.backendServerIds || [])
                    .map((backendId) => this.servers[backendId]?.config
                        ? {
                            id: backendId,
                            name: this.servers[backendId].config.name,
                            port: this.getServerPort(backendId),
                            online: this.isRunning(backendId)
                        }
                        : null)
                    .filter(Boolean)
            },
            playit: {
                localPort: this.getServerPort(id),
                publicAddress: s.config.playit?.publicAddress || ''
            }
        };
    }

    async getAllStatuses() {
        return Promise.all(Object.keys(this.servers).map(id => this.getStatus(id)));
    }

    getReferencingVelocityServers(id) {
        return Object.values(this.servers).filter((serverState) => (
            serverState.config.type === SERVER_TYPE_VELOCITY
            && (serverState.config.velocity?.backendServerIds || []).includes(id)
        ));
    }

    getVelocityBackendStatuses(id) {
        const s = this.servers[id];
        if (!s || s.config.type !== SERVER_TYPE_VELOCITY) return [];

        return (s.config.velocity?.backendServerIds || [])
            .map((backendId) => {
                const backend = this.servers[backendId];
                if (!backend) return null;

                return {
                    id: backendId,
                    name: backend.config.name,
                    port: this.getServerPort(backendId)
                };
            })
            .filter(Boolean);
    }

    ensureVelocityFilesSync(id) {
        const s = this.servers[id];
        if (!s || s.config.type !== SERVER_TYPE_VELOCITY) return { ok: false, message: 'Kein Velocity-Proxy.' };

        const serverDir = this.getServerDirectory(id);
        const backendServers = this.getVelocityBackendStatuses(id);

        if (!backendServers.length) {
            return { ok: false, message: 'Der Velocity-Proxy hat keine gültigen Zielserver mehr.' };
        }

        fs.ensureDirSync(serverDir);

        const forwardingSecretPath = path.join(serverDir, 'forwarding.secret');
        let forwardingSecret = '';

        if (fs.existsSync(forwardingSecretPath)) {
            forwardingSecret = String(fs.readFileSync(forwardingSecretPath, 'utf8')).trim();
        }

        if (!forwardingSecret) {
            forwardingSecret = generateForwardingSecret();
            fs.writeFileSync(forwardingSecretPath, `${forwardingSecret}\n`, 'utf8');
        }

        const serverEntries = backendServers
            .map((backend) => `${backend.id} = "127.0.0.1:${backend.port}"`)
            .join('\n');
        const tryList = backendServers.map((backend) => `"${backend.id}"`).join(', ');
        const velocityToml = `config-version = "2.7"
bind = "${escapeTomlString(s.config.velocity.bindAddress)}"
motd = "${escapeTomlString(s.config.velocity.motd)}"
show-max-players = 500
online-mode = true
force-key-authentication = true
prevent-client-proxy-connections = false
player-info-forwarding-mode = "${String(s.config.velocity.forwardingMode || 'modern').toUpperCase()}"
forwarding-secret-file = "forwarding.secret"
announce-forge = false
kick-existing-players = false
ping-passthrough = "DISABLED"
sample-players-in-ping = false
enable-player-address-logging = true

[servers]
${serverEntries}
try = [${tryList}]

[forced-hosts]

[advanced]
compression-threshold = 256
compression-level = -1
login-ratelimit = 3000
connection-timeout = 5000
read-timeout = 30000
haproxy-protocol = false
tcp-fast-open = false
bungee-plugin-message-channel = true
show-ping-requests = false
announce-proxy-commands = true
log-command-executions = false
log-player-connections = true
accepts-transfers = false
enable-reuse-port = false
`;

        fs.writeFileSync(path.join(serverDir, 'velocity.toml'), velocityToml, 'utf8');
        return { ok: true, message: `Velocity-Konfiguration für ${backendServers.length} Zielserver aktualisiert.` };
    }

    async getProcessTreeMemoryBytes(pid) {
        if (!pid) return null;

        return new Promise((resolve) => {
            if (process.platform === 'win32') {
                const script = `
                    $rootPid = ${Number(pid)}
                    $processes = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, WorkingSetSize
                    $pending = New-Object System.Collections.Generic.Queue[int]
                    $pending.Enqueue($rootPid)
                    $sum = [int64]0

                    while ($pending.Count -gt 0) {
                        $current = $pending.Dequeue()
                        foreach ($proc in ($processes | Where-Object { $_.ProcessId -eq $current })) {
                            if ($proc.WorkingSetSize) {
                                $sum += [int64]$proc.WorkingSetSize
                            }
                        }
                        foreach ($child in ($processes | Where-Object { $_.ParentProcessId -eq $current })) {
                            $pending.Enqueue([int]$child.ProcessId)
                        }
                    }

                    Write-Output $sum
                `;

                execFile('powershell.exe', ['-NoProfile', '-Command', script], (err, stdout) => {
                    if (err || !stdout) return resolve(null);

                    const bytes = Number(stdout.trim().split(/\r?\n/).pop());
                    resolve(Number.isFinite(bytes) ? bytes : null);
                });
                return;
            }

            execFile('ps', ['-e', '-o', 'pid=,ppid=,rss='], (err, stdout) => {
                if (err || !stdout) return resolve(null);

                const processes = new Map();
                stdout.split(/\r?\n/).forEach((line) => {
                    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)$/);
                    if (!match) return;
                    processes.set(Number(match[1]), {
                        parentPid: Number(match[2]),
                        rssKilobytes: Number(match[3])
                    });
                });

                if (!processes.has(pid)) return resolve(null);

                const pending = [pid];
                let sumKilobytes = 0;

                while (pending.length > 0) {
                    const currentPid = pending.shift();
                    const current = processes.get(currentPid);
                    if (!current) continue;

                    sumKilobytes += current.rssKilobytes;
                    for (const [childPid, proc] of processes.entries()) {
                        if (proc.parentPid === currentPid) pending.push(childPid);
                    }
                }

                resolve(sumKilobytes * 1024);
            });
        });
    }

    async getProcessTreeCpuPercent(pid) {
        if (!pid) return null;

        return new Promise((resolve) => {
            if (process.platform === 'win32') {
                const script = `
                    $rootPid = ${Number(pid)}
                    $processes = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
                    $cpuByPid = @{}
                    foreach ($perf in (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Select-Object IDProcess, PercentProcessorTime)) {
                        $cpuByPid[[int]$perf.IDProcess] = [double]$perf.PercentProcessorTime
                    }

                    $pending = New-Object System.Collections.Generic.Queue[int]
                    $pending.Enqueue($rootPid)
                    $sum = [double]0

                    while ($pending.Count -gt 0) {
                        $current = $pending.Dequeue()
                        if ($cpuByPid.ContainsKey($current)) {
                            $sum += $cpuByPid[$current]
                        }
                        foreach ($child in ($processes | Where-Object { $_.ParentProcessId -eq $current })) {
                            $pending.Enqueue([int]$child.ProcessId)
                        }
                    }

                    Write-Output $sum
                `;

                execFile('powershell.exe', ['-NoProfile', '-Command', script], (err, stdout) => {
                    if (err || !stdout) return resolve(null);

                    const rawPercent = Number(stdout.trim().split(/\r?\n/).pop());
                    resolve(normalizeCpuPercent(rawPercent));
                });
                return;
            }

            execFile('ps', ['-e', '-o', 'pid=,ppid=,pcpu='], (err, stdout) => {
                if (err || !stdout) return resolve(null);

                const processes = new Map();
                stdout.split(/\r?\n/).forEach((line) => {
                    const match = line.trim().match(/^(\d+)\s+(\d+)\s+([\d.]+)$/);
                    if (!match) return;
                    processes.set(Number(match[1]), {
                        parentPid: Number(match[2]),
                        cpuPercent: Number(match[3])
                    });
                });

                if (!processes.has(pid)) return resolve(null);

                const pending = [pid];
                let sumPercent = 0;

                while (pending.length > 0) {
                    const currentPid = pending.shift();
                    const current = processes.get(currentPid);
                    if (!current) continue;

                    sumPercent += current.cpuPercent;
                    for (const [childPid, proc] of processes.entries()) {
                        if (proc.parentPid === currentPid) pending.push(childPid);
                    }
                }

                resolve(normalizeCpuPercent(sumPercent));
            });
        });
    }

    async refreshMetrics(id) {
        const s = this.servers[id];
        if (!s || !this.isRunning(id) || !s.process?.pid) {
            if (s) {
                s.stats.memoryUsedBytes = null;
                s.stats.cpuPercent = null;
                s.stats.lastMetricAt = null;
            }
            return;
        }

        const [memoryUsedBytes, cpuPercent] = await Promise.all([
            this.getProcessTreeMemoryBytes(s.process.pid),
            this.getProcessTreeCpuPercent(s.process.pid)
        ]);

        s.stats.memoryUsedBytes = memoryUsedBytes;
        s.stats.cpuPercent = cpuPercent;
        s.stats.lastMetricAt = Date.now();
    }

    startMetricsPolling(id) {
        this.stopMetricsPolling(id);

        this.refreshMetrics(id)
            .then(async () => io.to(`server:${id}`).emit('status_update', await this.getStatus(id)))
            .catch(() => {});

        this.metricPollers[id] = setInterval(() => {
            this.refreshMetrics(id)
                .then(async () => io.to(`server:${id}`).emit('status_update', await this.getStatus(id)))
                .catch(() => {});
        }, METRICS_POLL_INTERVAL_MS);
    }

    stopMetricsPolling(id) {
        if (this.metricPollers[id]) {
            clearInterval(this.metricPollers[id]);
            delete this.metricPollers[id];
        }
    }

    startPowerPolling(id) {
        this.stopPowerPolling(id);

        const s = this.servers[id];
        if (!s || s.config.type === SERVER_TYPE_VELOCITY || !s.config.power?.idleShutdownEnabled) return;

        const now = Date.now();
        s.power.lastPlayerCount = null;
        s.power.lastSeenPlayerAt = now;
        s.power.lastCheckedAt = null;
        s.power.lastListRequestAt = null;
        s.power.waitingForList = false;
        s.power.idleStopRequested = false;

        const hostPower = settingsManager.getHostPowerConfig();
        const idleMinutes = hostPower.serverIdleShutdownMinutes || s.config.power.idleShutdownMinutes || DEFAULT_IDLE_SHUTDOWN_MINUTES;
        this.addLog(id, `[PANEL] Idle-Automatik aktiv: Stop nach ${idleMinutes} Minuten ohne Spieler.`);
        this.checkIdleShutdown(id).catch(() => {});
        this.powerPollers[id] = setInterval(() => {
            this.checkIdleShutdown(id).catch((err) => {
                this.addLog(id, `[PANEL] Idle-Pruefung fehlgeschlagen: ${err.message}`);
            });
        }, POWER_CHECK_INTERVAL_MS);
    }

    stopPowerPolling(id) {
        if (this.powerPollers?.[id]) {
            clearInterval(this.powerPollers[id]);
            delete this.powerPollers[id];
        }
    }

    handleServerOutputLine(id, line) {
        const s = this.servers[id];
        if (!s || !line) return;

        const listMatch = line.match(/There are\s+(\d+)\s+of\s+a\s+max\s+of\s+\d+\s+players online/i);
        if (!listMatch) return;

        const playerCount = Number(listMatch[1]);
        if (!Number.isFinite(playerCount)) return;

        const now = Date.now();
        s.power.lastPlayerCount = playerCount;
        s.power.lastCheckedAt = now;
        s.power.lastListRequestAt = null;
        s.power.waitingForList = false;

        if (playerCount > 0) {
            s.power.lastSeenPlayerAt = now;
            s.power.idleStopRequested = false;
        }
    }

    async checkIdleShutdown(id) {
        const s = this.servers[id];
        if (!s || !this.isRunning(id) || s.config.type === SERVER_TYPE_VELOCITY) return;
        if (!s.config.power?.idleShutdownEnabled || s.power.idleStopRequested) return;

        const now = Date.now();
        const hostPower = settingsManager.getHostPowerConfig();
        const idleMinutes = hostPower.serverIdleShutdownMinutes || s.config.power.idleShutdownMinutes || DEFAULT_IDLE_SHUTDOWN_MINUTES;
        const idleMs = idleMinutes * 60 * 1000;
        const lastSeenPlayerAt = s.power.lastSeenPlayerAt || s.stats.startedAt || now;

        if (s.power.waitingForList && s.power.lastListRequestAt && now - s.power.lastListRequestAt > 2 * POWER_CHECK_INTERVAL_MS) {
            s.power.waitingForList = false;
        }

        if (!s.power.waitingForList) {
            s.power.waitingForList = true;
            s.power.lastListRequestAt = now;
            s.process.stdin.write('list\n');
        }

        if (s.power.lastPlayerCount === 0 && now - lastSeenPlayerAt >= idleMs) {
            s.power.idleStopRequested = true;
            this.addLog(id, `[PANEL] Seit ${idleMinutes} Minuten keine Spieler online. Stoppe Server automatisch.`);
            this.stopServer(id);
        }
    }

    maybeShutdownHostAfterIdle(id) {
        const s = this.servers[id];
        if (!s?.power?.idleStopRequested) return;

        const hostPower = settingsManager.getHostPowerConfig();
        const shutdownEnabled = Boolean(hostPower.shutdownAfterIdle || s?.config.power?.shutdownHostWhenAllServersStopped);
        if (!shutdownEnabled) return;

        const anyRunning = Object.keys(this.servers).some((serverId) => this.isRunning(serverId));
        if (anyRunning) return;

        const command = hostPower.shutdownCommand || HOST_SHUTDOWN_COMMAND || getDefaultHostShutdownCommand();
        if (!command) {
            this.addLog(id, '[PANEL] PC-Shutdown ist aktiviert, aber kein Shutdown-Befehl ist gesetzt.');
            return;
        }

        this.addLog(id, `[PANEL] Alle verwalteten Server sind aus. Fahre Server-PC herunter: ${command}`);
        const child = spawn(command, {
            shell: true,
            detached: true,
            stdio: 'ignore'
        });
        this.hostShutdownPending = true;
        child.unref();
    }

    cancelPendingHostShutdown(reason = 'Server startet wieder') {
        const hostPower = settingsManager.getHostPowerConfig();
        const command = hostPower.shutdownCancelCommand || getDefaultHostShutdownCancelCommand();
        if (!command) return;

        const child = spawn(command, {
            shell: true,
            detached: true,
            stdio: 'ignore'
        });
        child.unref();
        this.hostShutdownPending = false;

        Object.keys(this.servers).forEach((serverId) => {
            this.addLog(serverId, `[PANEL] Geplanten PC-Shutdown abgebrochen: ${reason}.`);
        });
    }

    startServer(id) {
        if (this.isRunning(id)) return { ok: false, message: 'Server läuft bereits.' };
        
        const s = this.servers[id];
        const serverDir = path.join(SERVERS_DIR, s.config.dir);
        const jarPath = path.join(VERSIONS_DIR, s.config.jar);

        if (!fs.existsSync(jarPath)) {
            return { ok: false, message: `JAR-Datei ${s.config.jar} nicht gefunden.` };
        }

        if (this.hostShutdownPending || settingsManager.getHostPowerConfig().shutdownAfterIdle) {
            this.cancelPendingHostShutdown(`Server ${s.config.name} startet`);
        }

        fs.ensureDirSync(serverDir);

        if (s.config.type === SERVER_TYPE_VELOCITY) {
            const velocitySetup = this.ensureVelocityFilesSync(id);
            if (!velocitySetup.ok) {
                return velocitySetup;
            }
            this.addLog(id, `[PANEL] ${velocitySetup.message}`);
            this.addLog(id, '[PANEL] Hinweis: Backend-Server brauchen eigene Ports und passende Velocity-Forwarding-Einstellungen.');
        } else {
            const eulaPath = path.join(serverDir, 'eula.txt');
            fs.writeFileSync(eulaPath, 'eula=true\n');
            this.addLog(id, '[PANEL] EULA automatisch akzeptiert.');
        }

        this.addLog(id, `[PANEL] Starte Server ${s.config.name}...`);

        const launchArgs = [
            `-Xmx${s.config.memory}`,
            `-Xms${s.config.memory}`,
            '-jar',
            jarPath
        ];

        if (s.config.type !== SERVER_TYPE_VELOCITY) {
            launchArgs.push('nogui');
        }

        const p = spawn('java', launchArgs, {
            cwd: serverDir
        });

        s.process = p;
        s.stats.memoryUsedBytes = null;
        s.stats.cpuPercent = null;
        s.stats.runtimeMemory = s.config.memory;
        s.stats.startedAt = Date.now();
        s.stats.lastMetricAt = null;
        this.startMetricsPolling(id);
        this.startPowerPolling(id);

        p.stdout.on('data', (data) => {
            const lines = data.toString().split('\n');
            lines.forEach(line => {
                if (line.trim()) this.addLog(id, line.trim());
                if (line.trim()) this.handleServerOutputLine(id, line.trim());
            });
        });

        p.stderr.on('data', (data) => {
            this.addLog(id, `[ERROR] ${data.toString().trim()}`);
        });

        p.on('close', async (code) => {
            this.addLog(id, `[PANEL] Server beendet (Code ${code}).`);
            this.stopMetricsPolling(id);
            this.stopPowerPolling(id);
            s.process = null;
            s.stats.memoryUsedBytes = null;
            s.stats.cpuPercent = null;
            s.stats.runtimeMemory = null;
            s.stats.startedAt = null;
            s.stats.lastMetricAt = null;
            s.power.waitingForList = false;
            io.to(`server:${id}`).emit('status_update', await this.getStatus(id));
            this.maybeShutdownHostAfterIdle(id);
        });

        this.getStatus(id).then(status => io.to(`server:${id}`).emit('status_update', status));
        return { ok: true, message: 'Startvorgang eingeleitet.' };
    }

    stopServer(id) {
        if (!this.isRunning(id)) return { ok: false, message: 'Server ist nicht online.' };
        this.addLog(id, '[PANEL] Sende Stop-Befehl...');
        const stopCommand = this.servers[id].config.type === SERVER_TYPE_VELOCITY ? 'shutdown' : 'stop';
        this.servers[id].process.stdin.write(`${stopCommand}\n`);
        return { ok: true, message: 'Stop-Befehl gesendet.' };
    }

    sendCommand(id, command) {
        if (!this.isRunning(id)) return { ok: false, message: 'Server ist offline.' };
        this.addLog(id, `[COMMAND] > ${command}`);
        this.servers[id].process.stdin.write(`${command}\n`);
        return { ok: true, message: 'Befehl gesendet.' };
    }

    async updateServerMemory(id, memoryInput) {
        const s = this.servers[id];
        if (!s) return { ok: false, message: 'Server nicht gefunden.' };

        const normalizedMemory = normalizeMemoryValue(memoryInput);
        const memoryBytes = parseMemoryToBytes(normalizedMemory);

        if (!normalizedMemory || !memoryBytes) {
            return { ok: false, message: 'Ungültiges RAM-Format. Nutze z. B. 4G oder 4096M.' };
        }

        if (memoryBytes < 256 * 1024 * 1024) {
            return { ok: false, message: 'Bitte mindestens 256M einstellen.' };
        }

        s.config.memory = normalizedMemory;
        await this.saveConfigs();

        const message = this.isRunning(id)
            ? `RAM auf ${normalizedMemory} gespeichert. Änderung gilt nach dem Neustart des Servers.`
            : `RAM auf ${normalizedMemory} gespeichert.`;

        const status = await this.getStatus(id);
        io.to(`server:${id}`).emit('status_update', status);
        return { ok: true, message, status };
    }

    async updatePlayitSettings(id, updates) {
        const s = this.servers[id];
        if (!s) return { ok: false, message: 'Server nicht gefunden.' };

        s.config.playit = normalizePlayitConfig({
            ...s.config.playit,
            ...updates
        });

        await this.saveConfigs();
        const status = await this.getStatus(id);
        io.to(`server:${id}`).emit('status_update', status);
        return {
            ok: true,
            message: 'Playit-Einstellungen gespeichert.',
            status
        };
    }

    getDefaultPowerGatewayServerId(preferredId = '') {
        const normalizedPreferredId = String(preferredId || '').trim();
        if (normalizedPreferredId) {
            const preferred = this.servers[normalizedPreferredId];
            if (preferred && preferred.config.type !== SERVER_TYPE_VELOCITY) return normalizedPreferredId;
        }

        return Object.keys(this.servers).find((id) => this.servers[id]?.config.type !== SERVER_TYPE_VELOCITY) || '';
    }

    async deleteServer(id) {
        const s = this.servers[id];
        if (!s) return { ok: false, message: 'Server nicht gefunden.' };
        if (this.isRunning(id)) return { ok: false, message: 'Server läuft noch. Bitte erst stoppen.' };

        const referencingVelocityServers = this.getReferencingVelocityServers(id);
        if (referencingVelocityServers.length) {
            return {
                ok: false,
                message: `Server ist noch in Velocity eingebunden: ${referencingVelocityServers.map((entry) => entry.config.name).join(', ')}.`
            };
        }

        const serverDir = this.getServerDirectory(id);
        if (serverDir && fs.existsSync(serverDir)) {
            await fs.remove(serverDir);
        }

        const logFile = this.getLogFile(id);
        if (await fs.pathExists(logFile)) {
            await fs.remove(logFile);
        }

        this.stopMetricsPolling(id);
        this.stopPowerPolling(id);
        delete this.servers[id];
        await this.saveConfigs();

        return { ok: true, message: 'Server wurde gelöscht.' };
    }

    async createServer(name, jar, options = {}) {
        const type = normalizeServerType(options.type);
        const velocity = normalizeVelocityConfig(options.velocity);

        if (type === SERVER_TYPE_VELOCITY) {
            if (!velocity.backendServerIds.length) {
                return { ok: false, message: 'Bitte mindestens einen Zielserver für Velocity auswählen.' };
            }

            const invalidTarget = velocity.backendServerIds.find((backendId) => {
                const backend = this.servers[backendId];
                return !backend || backend.config.type === SERVER_TYPE_VELOCITY;
            });

            if (invalidTarget) {
                return { ok: false, message: 'Velocity darf nur bestehende Minecraft-Server als Zielserver nutzen.' };
            }
        }

        const id = name.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now();
        this.servers[id] = this.createServerState({
            id,
            name,
            jar,
            memory: '2G',
            dir: id,
            type,
            velocity
        });
        await this.saveConfigs();
        return { ok: true, status: await this.getStatus(id) };
    }
}

const manager = new ServerManager();
const settingsManager = new PanelSettingsManager();

function getPanelAccessInfo() {
    const address = server.listening ? server.address() : null;
    const currentHost = typeof address === 'object' && address ? address.address : '';
    const currentPort = typeof address === 'object' && address ? address.port : null;
    const networkAddresses = getLocalNetworkAddresses();
    const isLanReachable = isLanReachableHost(currentHost);

    return {
        listening: server.listening,
        currentHost,
        currentPort,
        localUrl: currentPort ? buildPanelUrl('127.0.0.1', currentPort) : '',
        lanUrls: currentPort && isLanReachable
            ? networkAddresses.map((entry) => buildPanelUrl(entry, currentPort)).filter(Boolean)
            : [],
        networkAddresses,
        isLanReachable
    };
}

function getCurseForgeApiKey() {
    return settingsManager.getCurseForgeApiKey();
}

function sanitizeDownloadFilename(filename, fallback = 'download.bin') {
    const base = (filename || fallback).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim();
    return base || fallback;
}

async function downloadToFile(downloadUrl, targetPath) {
    const response = await fetch(downloadUrl, {
        headers: {
            'User-Agent': 'mc-panel/1.0'
        }
    });

    if (!response.ok || !response.body) {
        throw new Error(`Download fehlgeschlagen (${response.status} ${response.statusText})`);
    }

    await fs.ensureDir(path.dirname(targetPath));

    const tempPath = `${targetPath}.download`;

    try {
        await fs.remove(tempPath);
        await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(tempPath));

        const stat = await fs.stat(tempPath);
        if (!stat.size) {
            throw new Error('Download war leer.');
        }

        await fs.move(tempPath, targetPath, { overwrite: true });
    } catch (err) {
        await fs.remove(tempPath).catch(() => {});
        throw err;
    }
}

function buildDownloadedFileMessage(filename) {
    const extension = path.extname(filename).toLowerCase();
    if (extension === '.jar') {
        return `${filename} erfolgreich heruntergeladen und als Start-JAR verfügbar.`;
    }

    if (extension === '.zip') {
        return `${filename} erfolgreich heruntergeladen. Hinweis: ZIP-Serverpacks muessen entpackt und mit passender Start-JAR eingerichtet werden.`;
    }

    return `${filename} erfolgreich heruntergeladen. Hinweis: Archive muessen meist noch manuell als Serverpack eingerichtet werden.`;
}

function classifyModrinthServerFile(file) {
    const filename = (file?.filename || '').toLowerCase();
    const extension = path.extname(filename).toLowerCase();
    const hasServerHint = /server(?:pack)?|dedicated/.test(filename);
    const hasClientHint = /client|clientpack/.test(filename);

    if (!file?.url || !file?.filename) return null;
    if (extension === '.mrpack') return null;
    if (hasClientHint) return null;
    if (!hasServerHint && extension !== '.jar') return null;
    if (extension !== '.jar' && extension !== '.zip') return null;

    let score = 0;

    if (hasServerHint) score += 120;
    if (extension === '.jar') score += 90;
    else if (extension === '.zip') score += 70;

    if (file?.primary) score += 5;

    let kind = 'Server-Datei';
    if (extension === '.jar') kind = 'Server-JAR';
    else if (extension === '.zip') kind = 'Serverpack';

    return { score, kind };
}

function pickBestModrinthVersion(versions = []) {
    let fallback = null;

    for (const version of versions) {
        const candidates = (version.files || [])
            .map(file => {
                const rating = classifyModrinthServerFile(file);
                if (!rating) return null;

                return {
                    file,
                    score: rating.score,
                    kind: rating.kind
                };
            })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score);

        if (!candidates.length) continue;

        const best = candidates[0];
        const candidate = {
            version,
            file: best.file,
            score: best.score,
            kind: best.kind
        };

        if (!fallback || candidate.score > fallback.score) {
            fallback = candidate;
        }

        if (candidate.score >= 120) {
            return candidate;
        }
    }

    return fallback;
}

async function getPaperCatalog(query = '') {
    const response = await fetch('https://api.papermc.io/v2/projects/paper');
    if (!response.ok) throw new Error('PaperMC konnte nicht geladen werden.');

    const data = await response.json();
    const filteredVersions = data.versions
        .slice()
        .reverse()
        .filter(version => !query || version.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 20);

    return {
        source: 'paper',
        items: filteredVersions.map(version => ({
            id: `paper:${version}`,
            source: 'paper',
            title: `Paper ${version}`,
            subtitle: 'Vanilla-/Plugin-Server',
            description: 'Lädt die aktuelle Paper-Build als startbare JAR herunter.',
            tags: [version, 'paper', 'jar'],
            filename: `paper-${version}.jar`,
            payload: { version }
        }))
    };
}

async function getModrinthCatalog(query = '') {
    const facets = encodeURIComponent(JSON.stringify([
        ['project_type:modpack'],
        ['server_side:required', 'server_side:optional', 'server_side:unknown']
    ]));
    const url = `https://api.modrinth.com/v2/search?limit=8&index=downloads&query=${encodeURIComponent(query || '')}&facets=${facets}`;
    const response = await fetch(url, {
        headers: {
            'User-Agent': 'mc-panel/1.0'
        }
    });

    if (!response.ok) throw new Error('Modrinth konnte nicht geladen werden.');

    const searchData = await response.json();
    const versionLists = await Promise.all(
        (searchData.hits || []).map(async (hit) => {
            const versionsRes = await fetch(`https://api.modrinth.com/v2/project/${hit.project_id}/version`, {
                headers: {
                    'User-Agent': 'mc-panel/1.0'
                }
            });

            if (!versionsRes.ok) return null;
            const versions = await versionsRes.json();
            const selected = pickBestModrinthVersion(versions);
            if (!selected?.version || !selected.file?.url) return null;
            const version = selected.version;
            const primaryFile = selected.file;

            return {
                id: `modrinth:${hit.project_id}:${version.id}`,
                source: 'modrinth',
                title: hit.title,
                subtitle: `${version.version_number} · ${(version.game_versions || []).slice(0, 2).join(', ') || 'Minecraft-Version unbekannt'}`,
                description: hit.description || 'Modrinth-Modpack',
                tags: [selected.kind, ...(version.loaders || []).slice(0, 3), ...(version.game_versions || []).slice(0, 2)],
                filename: primaryFile.filename,
                payload: {
                    projectId: hit.project_id,
                    versionId: version.id,
                    fileUrl: primaryFile.url,
                    filename: primaryFile.filename
                }
            };
        })
    );

    return {
        source: 'modrinth',
        items: versionLists.filter(Boolean),
        message: 'Modrinth liefert oft nur .mrpack-Launcherpakete. Das Panel zeigt hier nur Versionen an, die eine echte Server-Datei oder ein Serverpack enthalten.'
    };
}

async function fetchCurseForgeJson(url) {
    const apiKey = getCurseForgeApiKey();

    const response = await fetch(url, {
        headers: {
            Accept: 'application/json',
            'x-api-key': apiKey
        }
    });

    if (!response.ok) {
        throw new Error(`CurseForge-Antwort ${response.status}`);
    }

    return response.json();
}

async function getCurseForgeCatalog(query = '') {
    if (!getCurseForgeApiKey()) {
        return {
            source: 'curseforge',
            requiresApiKey: true,
            message: 'CurseForge-API-Key fehlt. Hinterlege ihn im Einrichtungsassistenten oder in der .env, damit Modpacks direkt durchsucht werden können.'
        };
    }

    const searchUrl = `https://api.curseforge.com/v1/mods/search?gameId=${CURSEFORGE_GAME_ID}&classId=4471&pageSize=8&searchFilter=${encodeURIComponent(query || '')}`;
    const searchData = await fetchCurseForgeJson(searchUrl);

    const items = await Promise.all(
        (searchData.data || []).map(async (modpack) => {
            const filesData = await fetchCurseForgeJson(`https://api.curseforge.com/v1/mods/${modpack.id}/files?pageSize=20`);
            const preferredFile = (filesData.data || []).find(file => file.serverPackFileId || file.isServerPack)
                || (filesData.data || []).find(file => (file.fileName || '').toLowerCase().includes('server'))
                || filesData.data?.[0];

            if (!preferredFile) return null;

            let downloadFile = preferredFile;
            if (preferredFile.serverPackFileId) {
                const serverPackData = await fetchCurseForgeJson(
                    `https://api.curseforge.com/v1/mods/${modpack.id}/files/${preferredFile.serverPackFileId}`
                );
                downloadFile = serverPackData.data || preferredFile;
            }

            if (!downloadFile.downloadUrl) return null;

            return {
                id: `curseforge:${modpack.id}:${downloadFile.id}`,
                source: 'curseforge',
                title: modpack.name,
                subtitle: `${downloadFile.displayName || downloadFile.fileName} · CurseForge`,
                description: modpack.summary || 'CurseForge-Modpack',
                tags: (downloadFile.gameVersions || []).slice(0, 3),
                filename: downloadFile.fileName,
                payload: {
                    modId: modpack.id,
                    fileId: downloadFile.id,
                    downloadUrl: downloadFile.downloadUrl,
                    filename: downloadFile.fileName
                }
            };
        })
    );

    return {
        source: 'curseforge',
        items: items.filter(Boolean)
    };
}

app.disable('x-powered-by');
app.use(applySecurityHeaders);
app.use(express.json({ limit: '256kb' }));
app.use(express.static(STATIC_DIR));

app.get('/api/setup/status', async (_req, res) => {
    await settingsManager.ensureLoaded();
    res.json(settingsManager.getSetupStatus());
});

app.post('/api/setup', async (req, res) => {
    await settingsManager.ensureLoaded();

    if (!settingsManager.requiresSetup()) {
        return res.status(409).json({ ok: false, message: 'Die Ersteinrichtung wurde bereits abgeschlossen.' });
    }

    const { password, confirmPassword, curseforgeApiKey } = req.body || {};

    if (!isPasswordStrongEnough(password)) {
        return res.status(400).json({ ok: false, message: 'Bitte ein starkes Passwort mit mindestens 10 Zeichen festlegen.' });
    }

    if (password !== confirmPassword) {
        return res.status(400).json({ ok: false, message: 'Die Passwörter stimmen nicht überein.' });
    }

    await settingsManager.initialize({
        password: password.trim(),
        curseforgeApiKey
    });

    const token = createSessionTokenForPrincipal({ role: 'admin' });
    res.json({
        ok: true,
        token,
        session: { role: 'admin', serverIds: null },
        message: 'Einrichtung abgeschlossen.',
        setup: settingsManager.getSetupStatus()
    });
});

app.post('/api/login', async (req, res) => {
    await settingsManager.ensureLoaded();

    if (settingsManager.requiresSetup()) {
        return res.status(409).json({ ok: false, message: 'Bitte zuerst die Ersteinrichtung abschließen.' });
    }

    if (isLoginLocked(req)) {
        return res.status(429).json({ ok: false, message: 'Zu viele Fehlversuche. Bitte in einigen Minuten erneut versuchen.' });
    }

    const { password } = req.body || {};
    if (settingsManager.verifyPassword(password)) {
        clearLoginFailures(req);
        return res.json({
            ok: true,
            token: createSessionTokenForPrincipal({ role: 'admin' }),
            session: { role: 'admin', serverIds: null }
        });
    }

    const guest = settingsManager.verifyGuestAccessCode(password);
    if (guest) {
        clearLoginFailures(req);
        await settingsManager.recordGuestLogin(guest.id, getClientAddress(req));
        return res.json({
            ok: true,
            token: createSessionTokenForPrincipal({ role: 'guest', guestId: guest.id, serverIds: guest.serverIds }),
            session: { role: 'guest', name: guest.name, serverIds: guest.serverIds }
        });
    }

    recordLoginFailure(req);
    res.status(401).json({ ok: false, message: 'Falsches Passwort.' });
});

app.post('/api/logout', requireApiAuth, (req, res) => {
    revokeSessionToken(req.sessionToken);
    res.json({ ok: true });
});

function requireApiAuth(req, res, next) {
    const token = extractBearerToken(req.headers.authorization);
    const session = getSession(token);

    if (!session) {
        return res.status(401).json({ ok: false, message: 'Nicht autorisiert. Bitte erneut einloggen.' });
    }

    req.sessionToken = token;
    req.authSession = session;
    next();
}

function requireAdmin(req, res, next) {
    if (req.authSession?.role !== 'admin') {
        return res.status(403).json({ ok: false, message: 'Nur Admins duerfen diese Aktion ausfuehren.' });
    }

    next();
}

function canAccessServer(req, serverId) {
    if (req.authSession?.role === 'admin') return true;
    const allowed = Array.isArray(req.authSession?.serverIds) ? req.authSession.serverIds : [];
    return allowed.includes(String(serverId || ''));
}

function requireServerAccess(req, res, next) {
    if (!canAccessServer(req, req.params.id)) {
        return res.status(403).json({ ok: false, message: 'Dieser Gastzugang hat keinen Zugriff auf diesen Server.' });
    }

    next();
}

function auditGuestAction(req, action, detail = '') {
    if (req.authSession?.role !== 'guest') return;
    settingsManager.recordGuestAudit(req.authSession.guestId, {
        ip: getClientAddress(req),
        serverId: req.params?.id || '',
        action,
        detail
    }).catch((err) => console.error('[PANEL] Konnte Gast-Audit nicht speichern:', err));
}

app.use('/api', requireApiAuth);

function buildAppSettingsResponse() {
    return {
        settings: settingsManager.getSettingsSnapshot(),
        network: getPanelAccessInfo(),
        paths: {
            appHome: APP_HOME,
            dataDir: DATA_DIR,
            serversDir: SERVERS_DIR,
            versionsDir: VERSIONS_DIR
        }
    };
}

app.get('/api/app-settings', requireAdmin, async (_req, res) => {
    await settingsManager.ensureLoaded();
    res.json(buildAppSettingsResponse());
});

app.post('/api/app-settings', requireAdmin, async (req, res) => {
    await settingsManager.ensureLoaded();

    const {
        currentPassword,
        newPassword,
        confirmPassword,
        curseforgeApiKey,
        remoteAccessEnabled,
        remoteAccessPort,
        powerGatewayDefaultStartServerId,
        hostShutdownAfterIdle,
        hostServerIdleShutdownMinutes,
        hostShutdownDelayMinutes,
        hostShutdownCommand
    } = req.body || {};

    const normalizedNewPassword = typeof newPassword === 'string' ? newPassword.trim() : '';
    const wantsPasswordChange = normalizedNewPassword.length > 0;

    if (wantsPasswordChange) {
        if (!settingsManager.verifyPassword(currentPassword)) {
            return res.status(400).json({ ok: false, message: 'Aktuelles Passwort ist falsch.' });
        }

        if (!isPasswordStrongEnough(normalizedNewPassword)) {
            return res.status(400).json({ ok: false, message: 'Das neue Passwort muss mindestens 10 Zeichen lang und darf kein haeufiges Passwort sein.' });
        }

        if (normalizedNewPassword !== String(confirmPassword || '').trim()) {
            return res.status(400).json({ ok: false, message: 'Die neuen Passwörter stimmen nicht überein.' });
        }
    }

    const previousRemoteAccess = settingsManager.getRemoteAccessConfig();

    await settingsManager.update({
        newPassword: wantsPasswordChange ? normalizedNewPassword : null,
        curseforgeApiKey: typeof curseforgeApiKey === 'string' ? curseforgeApiKey : null,
        remoteAccess: {
            enabled: Boolean(remoteAccessEnabled),
            port: remoteAccessPort
        },
        powerGateway: {
            defaultStartServerId: powerGatewayDefaultStartServerId
        },
        hostPower: {
            shutdownAfterIdle: Boolean(hostShutdownAfterIdle),
            serverIdleShutdownMinutes: hostServerIdleShutdownMinutes,
            shutdownDelayMinutes: hostShutdownDelayMinutes,
            shutdownCommand: hostShutdownCommand
        }
    });

    if (wantsPasswordChange) {
        revokeOtherSessionTokens(req.sessionToken);
    }

    const nextRemoteAccess = settingsManager.getRemoteAccessConfig();
    const requiresAppRestart = previousRemoteAccess.enabled !== nextRemoteAccess.enabled
        || previousRemoteAccess.port !== nextRemoteAccess.port;

    res.json({
        ok: true,
        message: requiresAppRestart
            ? 'Einstellungen gespeichert. Starte die App auf dem Server-PC neu, damit die LAN-Freigabe uebernommen wird.'
            : 'Einstellungen gespeichert.',
        requiresAppRestart,
        ...buildAppSettingsResponse()
    });
});

app.get('/api/guest-access', requireAdmin, async (_req, res) => {
    await settingsManager.ensureLoaded();
    const guests = settingsManager.listGuestAccess().map((guest) => ({
        ...guest,
        servers: guest.serverIds.map((id) => ({
            id,
            name: manager.servers[id]?.config?.name || id
        }))
    }));
    res.json({ ok: true, guests });
});

app.post('/api/guest-access', requireAdmin, async (req, res) => {
    await settingsManager.ensureLoaded();
    const result = await settingsManager.createGuestAccess({
        name: req.body?.name,
        serverId: req.body?.serverId
    });

    if (!result.ok) return res.status(400).json(result);
    res.json(result);
});

app.delete('/api/guest-access/:id', requireAdmin, async (req, res) => {
    await settingsManager.ensureLoaded();
    const result = await settingsManager.deleteGuestAccess(req.params.id);
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
});

app.get('/api/servers', async (req, res) => {
    const servers = await manager.getAllStatuses();
    if (req.authSession?.role === 'admin') return res.json(servers);

    const allowed = Array.isArray(req.authSession?.serverIds) ? req.authSession.serverIds : [];
    res.json(servers.filter((serverStatus) => allowed.includes(serverStatus.id)));
});

app.post('/api/servers', requireAdmin, async (req, res) => {
    const { name, jar, type, velocity } = req.body;
    if (!name || !jar) return res.status(400).json({ ok: false, message: 'Name und JAR erforderlich.' });
    const result = await manager.createServer(name, jar, { type, velocity });
    if (!result.ok) return res.status(400).json(result);
    io.emit('server_created');
    res.json(result);
});

app.post('/api/servers/:id/memory', requireServerAccess, async (req, res) => {
    const { memory } = req.body;
    const result = await manager.updateServerMemory(req.params.id, memory);
    auditGuestAction(req, 'memory:update', `RAM gesetzt: ${memory}`);
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
});

app.post('/api/servers/:id/playit', requireServerAccess, async (req, res) => {
    const { publicAddress } = req.body;
    const result = await manager.updatePlayitSettings(req.params.id, { publicAddress });
    auditGuestAction(req, 'playit:update', `Adresse gesetzt: ${publicAddress || 'leer'}`);
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
});

app.delete('/api/servers/:id', requireAdmin, async (req, res) => {
    const result = await manager.deleteServer(req.params.id);
    if (!result.ok) return res.status(400).json(result);
    io.emit('server_deleted', { id: req.params.id });
    res.json(result);
});

app.get('/api/remote/catalog', requireAdmin, async (req, res) => {
    const source = String(req.query.source || 'paper');
    const query = String(req.query.query || '');

    try {
        let result;

        if (source === 'paper') result = await getPaperCatalog(query);
        else if (source === 'modrinth') result = await getModrinthCatalog(query);
        else if (source === 'curseforge') result = await getCurseForgeCatalog(query);
        else return res.status(400).json({ ok: false, message: 'Unbekannte Quelle.' });

        res.json({ ok: true, ...result });
    } catch (err) {
        console.error(err);
        res.status(500).json({ ok: false, message: `Katalog konnte nicht geladen werden: ${err.message}` });
    }
});

app.get('/api/remote/versions', requireAdmin, async (req, res) => {
    try {
        const result = await getPaperCatalog(String(req.query.query || ''));
        res.json(result.items.map(item => item.payload.version));
    } catch (err) {
        res.status(500).json({ ok: false, message: 'Fehler beim Laden von PaperMC.' });
    }
});

app.post('/api/remote/download', requireAdmin, async (req, res) => {
    const { source, payload } = req.body;
    if (!source || !payload) {
        return res.status(400).json({ ok: false, message: 'Quelle und Download-Daten erforderlich.' });
    }

    try {
        let downloadUrl = '';
        let targetFilename = '';

        if (source === 'paper') {
            const version = payload.version;
            if (!version) return res.status(400).json({ ok: false, message: 'Paper-Version erforderlich.' });

            const buildsRes = await fetch(`https://api.papermc.io/v2/projects/paper/versions/${version}`);
            const buildsData = await buildsRes.json();
            const latestBuild = buildsData.builds[buildsData.builds.length - 1];

            const infoRes = await fetch(`https://api.papermc.io/v2/projects/paper/versions/${version}/builds/${latestBuild}`);
            const infoData = await infoRes.json();
            const filename = infoData.downloads.application.name;

            downloadUrl = `https://api.papermc.io/v2/projects/paper/versions/${version}/builds/${latestBuild}/downloads/${filename}`;
            targetFilename = `paper-${version}.jar`;
        } else if (source === 'modrinth') {
            if (!payload.fileUrl || !payload.filename) {
                return res.status(400).json({ ok: false, message: 'Modrinth-Datei unvollständig.' });
            }

            if (path.extname(String(payload.filename || '')).toLowerCase() === '.mrpack') {
                return res.status(400).json({ ok: false, message: 'Modrinth-.mrpack-Dateien sind Launcherpakete und keine startbaren Serverpacks.' });
            }

            downloadUrl = payload.fileUrl;
            targetFilename = payload.filename;
        } else if (source === 'curseforge') {
            if (!payload.downloadUrl || !payload.filename) {
                return res.status(400).json({ ok: false, message: 'CurseForge-Datei unvollständig.' });
            }

            downloadUrl = payload.downloadUrl;
            targetFilename = payload.filename;
        } else {
            return res.status(400).json({ ok: false, message: 'Unbekannte Quelle.' });
        }

        const safeFilename = sanitizeDownloadFilename(targetFilename);
        const targetPath = path.join(VERSIONS_DIR, safeFilename);

        console.log(`[PANEL] Downloade ${safeFilename} von ${downloadUrl}...`);
        await downloadToFile(downloadUrl, targetPath);

        res.json({
            ok: true,
            message: buildDownloadedFileMessage(safeFilename),
            filename: safeFilename
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ ok: false, message: `Download fehlgeschlagen: ${err.message}` });
    }
});

app.get('/api/versions', requireAdmin, async (req, res) => {
    try {
        const files = await fs.readdir(VERSIONS_DIR);
        const jars = files.filter(f => f.endsWith('.jar'));
        res.json(jars);
    } catch (err) {
        res.status(500).json([]);
    }
});

const versionsStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, VERSIONS_DIR),
    filename: (_req, file, cb) => cb(null, sanitizeDownloadFilename(file.originalname, 'server.jar'))
});

const versionUpload = multer({
    storage: versionsStorage,
    limits: { fileSize: 200 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (!file.originalname.toLowerCase().endsWith('.jar')) {
            return cb(new Error('Es sind nur .jar-Dateien erlaubt.'));
        }

        cb(null, true);
    }
});

app.post('/api/versions/upload', requireAdmin, (req, res) => {
    versionUpload.single('jar')(req, res, (err) => {
        if (err) {
            return res.status(400).json({ ok: false, message: err.message });
        }

        if (!req.file) {
            return res.status(400).json({ ok: false, message: 'Keine JAR-Datei erhalten.' });
        }

        res.json({
            ok: true,
            filename: req.file.filename,
            message: `${req.file.filename} erfolgreich hochgeladen und als Start-JAR verfügbar.`
        });
    });
});

app.get('/api/servers/:id/status', requireServerAccess, async (req, res) => res.json(await manager.getStatus(req.params.id)));
app.get('/api/servers/:id/logs', requireServerAccess, (req, res) => res.json({ logs: manager.servers[req.params.id]?.logs || [] }));

app.post('/api/power/start-default', requireAdmin, (req, res) => {
    const powerGateway = settingsManager.getPowerGatewayConfig();
    const id = manager.getDefaultPowerGatewayServerId(powerGateway.defaultStartServerId);

    if (!id) {
        return res.status(400).json({ ok: false, message: 'Kein Wake-Server im Panel vorhanden.' });
    }

    res.json({
        ...manager.startServer(id),
        id
    });
});

app.post('/api/servers/:id/start', requireServerAccess, (req, res) => {
    const result = manager.startServer(req.params.id);
    auditGuestAction(req, 'server:start', result.message);
    res.json(result);
});

app.post('/api/servers/:id/stop', requireServerAccess, (req, res) => {
    const result = manager.stopServer(req.params.id);
    auditGuestAction(req, 'server:stop', result.message);
    res.json(result);
});

app.post('/api/servers/:id/restart', requireServerAccess, (req, res) => {
    const id = req.params.id;
    if (manager.isRunning(id)) {
        manager.stopServer(id);
        const check = setInterval(() => {
            if (!manager.isRunning(id)) {
                clearInterval(check);
                manager.startServer(id);
            }
        }, 1000);
        auditGuestAction(req, 'server:restart', 'Neustart eingeleitet.');
        res.json({ ok: true, message: 'Neustart eingeleitet.' });
    } else {
        const result = manager.startServer(id);
        auditGuestAction(req, 'server:restart', result.message);
        res.json(result);
    }
});

app.post('/api/servers/:id/command', requireServerAccess, (req, res) => {
    const { command } = req.body;
    auditGuestAction(req, 'command', command);
    res.json(manager.sendCommand(req.params.id, command));
});

// File Manager API
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const id = req.params.id;
        const relativePath = req.query.path || '';
        const resolved = resolveServerPath(id, relativePath);

        if (!resolved) return cb(new Error('Path traversal detected'));
        fs.ensureDirSync(resolved.targetPath);
        cb(null, resolved.targetPath);
    },
    filename: (req, file, cb) => {
        const safeName = path.basename(String(file.originalname || 'upload.bin')).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
        cb(null, safeName || 'upload.bin');
    }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

app.get('/api/servers/:id/files', requireServerAccess, async (req, res) => {
    const id = req.params.id;
    const relativePath = req.query.path || '';
    const resolved = resolveServerPath(id, relativePath);

    if (!resolved) return res.status(403).json({ ok: false, message: 'Forbidden' });

    try {
        const files = await fs.readdir(resolved.targetPath, { withFileTypes: true });
        const list = files.map(f => ({
            name: f.name,
            isDir: f.isDirectory(),
            size: f.isDirectory() ? 0 : fs.statSync(path.join(resolved.targetPath, f.name)).size,
            mtime: fs.statSync(path.join(resolved.targetPath, f.name)).mtime
        }));
        res.json(list);
    } catch (err) {
        res.status(500).json([]);
    }
});

app.get('/api/servers/:id/files/content', requireServerAccess, async (req, res) => {
    const id = req.params.id;
    const filePath = req.query.path;
    const resolved = resolveServerPath(id, filePath);

    if (!resolved) return res.status(403).json({ ok: false, message: 'Forbidden' });

    try {
        const content = await fs.readFile(resolved.targetPath, 'utf-8');
        res.json({ content });
    } catch (err) {
        res.status(500).json({ ok: false, message: err.message });
    }
});

app.post('/api/servers/:id/files/save', requireServerAccess, async (req, res) => {
    const id = req.params.id;
    const { path: filePath, content } = req.body;
    const resolved = resolveServerPath(id, filePath);

    if (!resolved) return res.status(403).json({ ok: false, message: 'Forbidden' });

    try {
        await fs.writeFile(resolved.targetPath, content);
        auditGuestAction(req, 'file:save', filePath);
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ ok: false, message: err.message });
    }
});

app.post('/api/servers/:id/files/upload', requireServerAccess, upload.array('files'), (req, res) => {
    const names = (req.files || []).map((file) => file.originalname || file.filename).filter(Boolean).join(', ');
    auditGuestAction(req, 'file:upload', names || 'Dateien hochgeladen');
    res.json({ ok: true, message: 'Upload erfolgreich.' });
});

app.delete('/api/servers/:id/files', requireServerAccess, async (req, res) => {
    const id = req.params.id;
    const filePath = req.query.path;
    const resolved = resolveServerPath(id, filePath);

    if (!resolved) return res.status(403).json({ ok: false, message: 'Forbidden' });

    try {
        await fs.remove(resolved.targetPath);
        auditGuestAction(req, 'file:delete', filePath);
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ ok: false, message: err.message });
    }
});

io.use((socket, next) => {
    const authToken = extractBearerToken(socket.handshake.auth?.token || socket.handshake.headers.authorization);
    const session = getSession(authToken);

    if (!session) {
        return next(new Error('Nicht autorisiert.'));
    }

    socket.sessionToken = authToken;
    socket.authSession = session;
    next();
});

io.on('connection', (socket) => {
    socket.on('join_server', (id) => {
        const allowed = socket.authSession?.role === 'admin'
            || (Array.isArray(socket.authSession?.serverIds) && socket.authSession.serverIds.includes(String(id || '')));
        if (!allowed) {
            socket.emit('error', 'Dieser Gastzugang hat keinen Zugriff auf diesen Server.');
            return;
        }

        socket.join(`server:${id}`);
        const s = manager.servers[id];
        if (s) {
            socket.emit('logs', { id, logs: s.logs });
            manager.getStatus(id).then(status => socket.emit('status', status));
        }
    });

    socket.on('leave_server', (id) => {
        socket.leave(`server:${id}`);
    });
});

let startPromise = null;

function startPanelServer(options = {}) {
    if (server.listening) return Promise.resolve(server);
    if (startPromise) return startPromise;

    const { port = PORT, host = PANEL_BIND_HOST } = options;

    startPromise = new Promise((resolve, reject) => {
        const handleError = (err) => {
            server.off('listening', handleListening);
            startPromise = null;
            reject(err);
        };

        const handleListening = () => {
            server.off('error', handleError);
            const address = server.address();
            const activePort = typeof address === 'object' && address ? address.port : port;
            console.log(`\x1b[32m[PANEL] Multi-Server-Proxy auf Port ${activePort}\x1b[0m`);
            resolve(server);
        };

        server.once('error', handleError);
        server.once('listening', handleListening);

        if (host) {
            server.listen(port, host);
            return;
        }

        server.listen(port);
    });

    return startPromise;
}

if (require.main === module) {
    startPanelServer().catch((err) => {
        console.error('[PANEL] Start fehlgeschlagen:', err);
        process.exit(1);
    });
}

module.exports = {
    app,
    io,
    manager,
    settingsManager,
    server,
    startPanelServer,
    paths: {
        APP_HOME,
        BASE_DIR,
        CONFIG_FILE,
        DATA_DIR,
        PANEL_SETTINGS_FILE,
        SERVERS_DIR,
        STATIC_DIR,
        VERSIONS_DIR
    }
};
