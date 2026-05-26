const fs = require('fs');
const net = require('net');
const dgram = require('dgram');
const path = require('path');
const http = require('http');
const https = require('https');

const DEFAULT_CONFIG = {
    listenHost: '0.0.0.0',
    listenPort: 25565,
    targetHost: '192.168.178.50',
    targetPort: 25565,
    wakeMac: 'AA:BB:CC:DD:EE:FF',
    broadcastAddress: '255.255.255.255',
    wolPort: 9,
    panelBaseUrl: 'http://192.168.178.50:3210',
    panelPassword: '',
    panelServerId: '',
    panelStartEnabled: true,
    panelRetryDelayMs: 5000,
    connectTimeoutMs: 2500,
    retryDelayMs: 3000,
    maxWaitMs: 180000
};

function loadConfig() {
    const configPath = process.argv[2] || process.env.MC_POWER_GATEWAY_CONFIG || path.join(__dirname, 'config.json');
    const raw = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf8')) : {};
    return { ...DEFAULT_CONFIG, ...raw, configPath };
}

function createMagicPacket(mac) {
    const normalized = String(mac || '').replace(/[^a-fA-F0-9]/g, '');
    if (!/^[a-fA-F0-9]{12}$/.test(normalized)) {
        throw new Error(`Ungueltige Wake-on-LAN-MAC-Adresse: ${mac}`);
    }

    const macBytes = Buffer.from(normalized, 'hex');
    const packet = Buffer.alloc(6 + 16 * macBytes.length, 0xff);

    for (let i = 0; i < 16; i += 1) {
        macBytes.copy(packet, 6 + i * macBytes.length);
    }

    return packet;
}

function sendWakeOnLan(config) {
    return new Promise((resolve, reject) => {
        const socket = dgram.createSocket('udp4');
        const packet = createMagicPacket(config.wakeMac);

        socket.once('error', (err) => {
            socket.close();
            reject(err);
        });

        socket.bind(() => {
            socket.setBroadcast(true);
            socket.send(packet, 0, packet.length, config.wolPort, config.broadcastAddress, (err) => {
                socket.close();
                if (err) reject(err);
                else resolve();
            });
        });
    });
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function requestJson(method, url, body = null, headers = {}, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
        const target = new URL(url);
        const payload = body === null ? null : JSON.stringify(body);
        const client = target.protocol === 'https:' ? https : http;

        const req = client.request({
            method,
            hostname: target.hostname,
            port: target.port || (target.protocol === 'https:' ? 443 : 80),
            path: `${target.pathname}${target.search}`,
            headers: {
                ...(payload ? {
                    'content-type': 'application/json',
                    'content-length': Buffer.byteLength(payload)
                } : {}),
                ...headers
            },
            timeout: timeoutMs
        }, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
                const text = Buffer.concat(chunks).toString('utf8');
                let data = null;

                try {
                    data = text ? JSON.parse(text) : null;
                } catch {
                    data = { ok: false, message: text };
                }

                if (res.statusCode >= 200 && res.statusCode < 300) {
                    resolve(data);
                } else {
                    reject(new Error(data?.message || `HTTP ${res.statusCode}`));
                }
            });
        });

        req.once('timeout', () => req.destroy(new Error('timeout')));
        req.once('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

async function loginToPanel(config) {
    if (!config.panelPassword) {
        throw new Error('panelPassword fehlt in config.json');
    }

    const result = await requestJson('POST', `${config.panelBaseUrl}/api/login`, {
        password: config.panelPassword
    });

    if (!result?.token) {
        throw new Error('Panel hat keinen Login-Token geliefert.');
    }

    return result.token;
}

async function startPanelServer(config) {
    if (!config.panelStartEnabled) return;

    const token = await loginToPanel(config);
    const startPath = config.panelServerId
        ? `/api/servers/${encodeURIComponent(config.panelServerId)}/start`
        : '/api/power/start-default';
    const result = await requestJson('POST', `${config.panelBaseUrl}${startPath}`, null, {
        authorization: `Bearer ${token}`
    });

    log(`Panel-Start fuer Server ${result?.id || config.panelServerId || 'Wake-Auswahl'}: ${result?.message || 'angefragt'}`);
}

function tryConnect(config) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({
            host: config.targetHost,
            port: config.targetPort
        });

        const timer = setTimeout(() => {
            socket.destroy(new Error('timeout'));
        }, config.connectTimeoutMs);

        socket.once('connect', () => {
            clearTimeout(timer);
            resolve(socket);
        });

        socket.once('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
    });
}

async function waitForTarget(config) {
    const deadline = Date.now() + config.maxWaitMs;
    let lastError = null;
    let lastPanelStartAt = 0;

    while (Date.now() < deadline) {
        try {
            return await tryConnect(config);
        } catch (err) {
            lastError = err;
            const shouldTryPanelStart = config.panelStartEnabled
                && config.panelBaseUrl
                && Date.now() - lastPanelStartAt >= config.panelRetryDelayMs;

            if (shouldTryPanelStart) {
                lastPanelStartAt = Date.now();
                try {
                    await startPanelServer(config);
                } catch (startErr) {
                    log(`Panel-Start noch nicht moeglich: ${startErr.message}`);
                }
            }

            await sleep(config.retryDelayMs);
        }
    }

    throw lastError || new Error('Zielserver wurde nicht erreichbar.');
}

function log(message) {
    console.log(`[${new Date().toISOString()}] ${message}`);
}

async function handleClient(client, config) {
    const remote = `${client.remoteAddress}:${client.remotePort}`;
    log(`Verbindung von ${remote}; sende Wake-on-LAN.`);

    client.pause();

    try {
        await sendWakeOnLan(config);
        await startPanelServer(config).catch((err) => {
            log(`Panel-Start noch nicht moeglich: ${err.message}`);
        });
        const target = await waitForTarget(config);
        log(`Ziel ${config.targetHost}:${config.targetPort} erreichbar; leite ${remote} weiter.`);

        client.pipe(target);
        target.pipe(client);
        client.resume();

        target.on('error', () => client.destroy());
        client.on('error', () => target.destroy());
    } catch (err) {
        log(`Verbindung von ${remote} abgebrochen: ${err.message}`);
        client.destroy();
    }
}

const config = loadConfig();

const server = net.createServer((client) => {
    handleClient(client, config).catch((err) => {
        log(`Gateway-Fehler: ${err.message}`);
        client.destroy();
    });
});

server.listen(config.listenPort, config.listenHost, () => {
    log(`Minecraft Power Gateway lauscht auf ${config.listenHost}:${config.listenPort}`);
    log(`Ziel: ${config.targetHost}:${config.targetPort}; Config: ${config.configPath}`);
});
