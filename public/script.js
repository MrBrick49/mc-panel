let socket;
let currentServerId = null;
let loggedIn = false;
let authToken = '';
let currentSession = { role: 'admin', serverIds: null };

// DOM Elements
const setupScreen = document.getElementById('setupScreen');
const setupPasswordInput = document.getElementById('setupPasswordInput');
const setupPasswordConfirmInput = document.getElementById('setupPasswordConfirmInput');
const setupCurseForgeInput = document.getElementById('setupCurseForgeInput');
const setupBtn = document.getElementById('setupBtn');
const setupMessage = document.getElementById('setupMessage');
const loginScreen = document.getElementById('loginScreen');
const mainContainer = document.querySelector('.main-container');
const app = document.getElementById('app');
const sidebar = document.getElementById('sidebar');
const passwordInput = document.getElementById('passwordInput');
const loginBtn = document.getElementById('loginBtn');
const loginMessage = document.getElementById('loginMessage');

const serverList = document.getElementById('serverList');
const addServerBtn = document.getElementById('addServerBtn');
const addServerModal = document.getElementById('addServerModal');
const cancelAddServer = document.getElementById('cancelAddServer');
const confirmAddServer = document.getElementById('confirmAddServer');
const newServerName = document.getElementById('newServerName');
const newServerType = document.getElementById('newServerType');
const serverTypeHelp = document.getElementById('serverTypeHelp');
const velocityConfig = document.getElementById('velocityConfig');
const newVelocityPort = document.getElementById('newVelocityPort');
const velocityTargets = document.getElementById('velocityTargets');
const newServerJar = document.getElementById('newServerJar');
const uploadJarBtn = document.getElementById('uploadJarBtn');
const jarUploadInput = document.getElementById('jarUploadInput');
const addServerMessage = document.getElementById('addServerMessage');

const currentServerName = document.getElementById('currentServerName');
const statusBox = document.getElementById('statusBox');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const serverCountValue = document.getElementById('serverCountValue');
const serverSelectionValue = document.getElementById('serverSelectionValue');
const overviewServerValue = document.getElementById('overviewServerValue');
const overviewServerHint = document.getElementById('overviewServerHint');
const overviewJarValue = document.getElementById('overviewJarValue');
const overviewJarHint = document.getElementById('overviewJarHint');
const overviewLiveValue = document.getElementById('overviewLiveValue');
const overviewLiveHint = document.getElementById('overviewLiveHint');
const pidValue = document.getElementById('pidValue');
const memoryValue = document.getElementById('memoryValue');
const cpuUsageValue = document.getElementById('cpuUsageValue');
const cpuPercentValue = document.getElementById('cpuPercentValue');
const cpuBarFill = document.getElementById('cpuBarFill');
const memoryUsageValue = document.getElementById('memoryUsageValue');
const memoryLimitValue = document.getElementById('memoryLimitValue');
const memoryPercentValue = document.getElementById('memoryPercentValue');
const memoryBarFill = document.getElementById('memoryBarFill');
const uptimeValue = document.getElementById('uptimeValue');
const metricsUpdatedValue = document.getElementById('metricsUpdatedValue');
const metricStatusValue = document.getElementById('metricStatusValue');
const metricHintValue = document.getElementById('metricHintValue');
const heroCpuValue = document.getElementById('heroCpuValue');
const heroCpuHint = document.getElementById('heroCpuHint');
const heroMemoryValue = document.getElementById('heroMemoryValue');
const heroMemoryHint = document.getElementById('heroMemoryHint');
const heroUptimeValue = document.getElementById('heroUptimeValue');
const heroUptimeHint = document.getElementById('heroUptimeHint');
const ramInput = document.getElementById('ramInput');
const saveRamBtn = document.getElementById('saveRamBtn');
const ramApplyInfo = document.getElementById('ramApplyInfo');
const settingsMessage = document.getElementById('settingsMessage');
const playitPortValue = document.getElementById('playitPortValue');
const playitPublicValue = document.getElementById('playitPublicValue');
const playitPublicInput = document.getElementById('playitPublicInput');
const playitHelpText = document.getElementById('playitHelpText');
const playitMessage = document.getElementById('playitMessage');
const savePlayitBtn = document.getElementById('savePlayitBtn');
const sidebarSettingsBtn = document.getElementById('sidebarSettingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsModal = document.getElementById('closeSettingsModal');
const settingsCurrentPassword = document.getElementById('settingsCurrentPassword');
const settingsNewPassword = document.getElementById('settingsNewPassword');
const settingsConfirmPassword = document.getElementById('settingsConfirmPassword');
const settingsCurseForgeInput = document.getElementById('settingsCurseForgeInput');
const settingsPasswordStatus = document.getElementById('settingsPasswordStatus');
const settingsCurseForgeStatus = document.getElementById('settingsCurseForgeStatus');
const settingsRemoteAccessEnabled = document.getElementById('settingsRemoteAccessEnabled');
const settingsRemoteAccessPort = document.getElementById('settingsRemoteAccessPort');
const settingsRemoteAccessStatus = document.getElementById('settingsRemoteAccessStatus');
const settingsRemoteLocalUrl = document.getElementById('settingsRemoteLocalUrl');
const settingsRemoteLanUrls = document.getElementById('settingsRemoteLanUrls');
const settingsPowerGatewayServer = document.getElementById('settingsPowerGatewayServer');
const settingsHostShutdownAfterIdle = document.getElementById('settingsHostShutdownAfterIdle');
const settingsServerIdleMinutes = document.getElementById('settingsServerIdleMinutes');
const settingsHostShutdownDelayMinutes = document.getElementById('settingsHostShutdownDelayMinutes');
const settingsHostShutdownCommand = document.getElementById('settingsHostShutdownCommand');
const settingsAppHome = document.getElementById('settingsAppHome');
const settingsDataDir = document.getElementById('settingsDataDir');
const settingsVersionsDir = document.getElementById('settingsVersionsDir');
const saveAppSettingsBtn = document.getElementById('saveAppSettingsBtn');
const appSettingsMessage = document.getElementById('appSettingsMessage');
const guestAccessName = document.getElementById('guestAccessName');
const guestAccessServer = document.getElementById('guestAccessServer');
const createGuestAccessBtn = document.getElementById('createGuestAccessBtn');
const guestAccessResult = document.getElementById('guestAccessResult');
const guestAccessList = document.getElementById('guestAccessList');
const jarValue = document.getElementById('jarValue');
const idValue = document.getElementById('idValue');
const serverTypeValue = document.getElementById('serverTypeValue');
const networkTargetValue = document.getElementById('networkTargetValue');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const restartBtn = document.getElementById('restartBtn');
const deleteServerBtn = document.getElementById('deleteServerBtn');
const commandInput = document.getElementById('commandInput');
const sendCommandBtn = document.getElementById('sendCommandBtn');
const commandMessage = document.getElementById('commandMessage');
const clearLogsBtn = document.getElementById('clearLogsBtn');
const logOutput = document.getElementById('logOutput');

const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

const breadcrumbs = document.getElementById('breadcrumbs');
const fileListBody = document.getElementById('fileListBody');
const refreshFilesBtn = document.getElementById('refreshFilesBtn');
const uploadFilesBtn = document.getElementById('uploadFilesBtn');
const fileUploadInput = document.getElementById('fileUploadInput');

const fileEditorModal = document.getElementById('fileEditorModal');
const editorFileName = document.getElementById('editorFileName');
const fileContentEditor = document.getElementById('fileContentEditor');
const cancelEditFile = document.getElementById('cancelEditFile');
const saveFileContent = document.getElementById('saveFileContent');
const editorMessage = document.getElementById('editorMessage');

let currentFilePath = '';
let editingPath = '';
let lastStatusSnapshot = null;
let activeTab = document.querySelector('.tab-btn.active')?.dataset.tab || 'dashboard';
let cachedServers = [];
const messageTimeouts = new WeakMap();

function buildPanelUrl(host, port) {
    if (!host || !port) return '';
    return `http://${host}:${port}`;
}

function formatPercent(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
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

function formatRelativeUpdate(ts) {
    if (!ts) return 'Noch keine Live-Daten';

    const seconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (seconds < 2) return 'Gerade eben aktualisiert';
    if (seconds < 60) return `Vor ${seconds}s aktualisiert`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `Vor ${minutes} min aktualisiert`;

    const hours = Math.floor(minutes / 60);
    return `Vor ${hours}h aktualisiert`;
}

function describeCpuLoad(cpuPercent, online) {
    if (!online) return 'Server ist aktuell offline';
    if (typeof cpuPercent !== 'number') return 'CPU-Daten werden gesammelt';
    if (cpuPercent >= 85) return 'Hohe Last erkannt';
    if (cpuPercent >= 55) return 'Konstante Live-Last';
    if (cpuPercent >= 15) return 'Moderate Aktivitaet';
    return 'Leerlauf oder kurze Pausen';
}

function formatServerSelectionLabel(name) {
    if (!name) return 'Kein Server';
    return name.length > 22 ? `${name.slice(0, 21)}...` : name;
}

function getVelocityBackendSummary(data) {
    const backendServers = data?.velocity?.backendServers || [];
    if (data?.serverType !== 'velocity') return 'Einzelserver';
    if (!backendServers.length) return 'Keine Zielserver';
    return backendServers.map((server) => server.name).join(', ');
}

function getSelectedVelocityTargetIds() {
    return Array.from(velocityTargets.querySelectorAll('input[type="checkbox"]:checked'))
        .map((input) => input.value);
}

function renderVelocityTargets() {
    velocityTargets.textContent = '';

    const availableBackends = cachedServers.filter((server) => server.serverType !== 'velocity');
    if (!availableBackends.length) {
        const emptyState = document.createElement('div');
        emptyState.className = 'velocity-target-empty';
        emptyState.textContent = 'Noch keine normalen Minecraft-Server vorhanden.';
        velocityTargets.appendChild(emptyState);
        return;
    }

    availableBackends.forEach((server) => {
        const label = document.createElement('label');
        label.className = 'velocity-target-option';
        label.innerHTML = `
            <input type="checkbox" value="${server.id}" />
            <span class="velocity-target-copy">
                <strong>${server.name}</strong>
                <small>Port ${server.playit?.localPort || '-'} | ${server.online ? 'online' : 'offline'}</small>
            </span>
        `;
        velocityTargets.appendChild(label);
    });
}

function updateCreateServerTypeUI() {
    const isVelocity = newServerType.value === 'velocity';
    velocityConfig.classList.toggle('hidden', !isVelocity);
    serverTypeHelp.textContent = isVelocity
        ? 'Ein Velocity Proxy verbindet mehrere vorhandene Minecraft-Server über eine gemeinsame Adresse. Dafür brauchst du eine Velocity-JAR in /versions und Backend-Server mit eigener Port-/Forwarding-Konfiguration.'
        : 'Standardmäßig wird ein normaler Minecraft-Server mit Start-JAR erstellt.';
}

function resetCreateServerModal() {
    newServerName.value = '';
    newServerType.value = 'minecraft';
    newVelocityPort.value = '25565';
    addServerMessage.textContent = '';
    addServerMessage.classList.remove('error', 'success');
    renderVelocityTargets();
    updateCreateServerTypeUI();
}

function pulseElements(...elements) {
    elements.filter(Boolean).forEach((element) => {
        element.classList.remove('is-pulsing');
        void element.offsetWidth;
        element.classList.add('is-pulsing');
    });
}

function animateTabSurface(container) {
    if (!container) return;

    const targets = container.querySelectorAll('[data-animate]');
    targets.forEach((element, index) => {
        element.style.setProperty('--stagger-index', String(index));
        element.classList.remove('is-visible');
    });

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            targets.forEach((element) => element.classList.add('is-visible'));
        });
    });
}

function setActiveTab(tab) {
    activeTab = tab;
    tabBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
    sidebarSettingsBtn?.classList.remove('active');
    tabContents.forEach((content) => {
        const isActive = content.id === `tab-${tab}`;
        content.classList.toggle('hidden', !isActive);
        content.classList.toggle('tab-active', isActive);
    });

    const activePanel = document.getElementById(`tab-${tab}`);
    animateTabSurface(activePanel);

    if (tab === 'files') refreshFiles();
    if (tab === 'playit') refreshCurrentStatus();
}

async function openSettingsWindow() {
    if (!isAdminSession()) return;
    sidebarSettingsBtn?.classList.add('active');
    settingsModal.classList.remove('hidden');
    animateTabSurface(settingsModal);
    await loadAppSettings();
    await loadGuestAccess();
}

function closeSettingsWindow() {
    settingsModal.classList.add('hidden');
    sidebarSettingsBtn?.classList.remove('active');
}

function updateSidebarSummary(servers = null, selectedName = currentServerName.textContent) {
    if (Array.isArray(servers)) {
        serverCountValue.textContent = String(servers.length);
    }
    serverSelectionValue.textContent = formatServerSelectionLabel(selectedName);
    serverSelectionValue.title = selectedName || 'Kein Server';
}

function updateOverview(data = {}) {
    overviewServerValue.textContent = data.name || '-';
    overviewServerHint.textContent = data.serverHint || 'Wähle links einen Server.';
    overviewJarValue.textContent = data.jar || '-';
    overviewJarHint.textContent = data.jarHint || 'Noch keine JAR aktiv.';
    overviewLiveValue.textContent = data.liveLabel || 'Offline';
    overviewLiveHint.textContent = data.liveHint || 'Logs und Telemetrie erscheinen nach dem Start.';
}

function updateLiveDerivedFields() {
    if (!lastStatusSnapshot) return;

    const {
        online,
        uptimeMs: baseUptimeMs,
        receivedAt,
        lastMetricAt
    } = lastStatusSnapshot;

    const uptimeMs = online && typeof baseUptimeMs === 'number'
        ? baseUptimeMs + (Date.now() - receivedAt)
        : baseUptimeMs;
    const uptimeLabel = online ? formatDuration(uptimeMs) : '-';

    uptimeValue.textContent = uptimeLabel;
    heroUptimeValue.textContent = uptimeLabel;
    heroUptimeHint.textContent = online
        ? formatRelativeUpdate(lastMetricAt)
        : 'Server ist aktuell offline';
    metricsUpdatedValue.textContent = online
        ? formatRelativeUpdate(lastMetricAt)
        : 'Noch keine Live-Daten';
}

// API Helper
async function api(url, method = 'GET', body = null) {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const options = {
        method,
        headers: {}
    };

    if (!isFormData) {
        options.headers['Content-Type'] = 'application/json';
    }

    if (authToken) {
        options.headers.Authorization = `Bearer ${authToken}`;
    }

    if (body) {
        options.body = isFormData ? body : JSON.stringify(body);
    }

    const response = await fetch(url, options);
    const contentType = response.headers.get('content-type') || '';
    let data = null;

    if (contentType.includes('application/json')) {
        data = await response.json();
    } else {
        const text = await response.text();

        if (!response.ok && response.status === 404 && (url.includes('/memory') || url.includes('/playit'))) {
            throw new Error('Der Panel-Server muss neu gestartet werden, damit diese Funktion verfügbar ist.');
        }

        throw new Error(
            !response.ok
                ? `Unerwartete Server-Antwort (${response.status}).`
                : 'Unerwartete Server-Antwort erhalten.'
        );
    }

    if (!response.ok) {
        throw new Error(data.message || 'Ein Fehler ist aufgetreten.');
    }
    return data;
}

function setMessage(el, text, isError = false) {
    const existingTimeout = messageTimeouts.get(el);
    if (existingTimeout) clearTimeout(existingTimeout);

    el.textContent = text;
    el.classList.remove('error', 'success');
    if (text) {
        el.classList.add(isError ? 'error' : 'success');
    }

    const timeoutId = window.setTimeout(() => {
        el.textContent = '';
        el.classList.remove('error', 'success');
    }, 5000);
    messageTimeouts.set(el, timeoutId);
}

function updateRemoteAccessControls() {
    settingsRemoteAccessPort.disabled = !settingsRemoteAccessEnabled.checked;
}

function updateHostShutdownControls() {
    settingsServerIdleMinutes.disabled = !settingsHostShutdownAfterIdle.checked;
    settingsHostShutdownDelayMinutes.disabled = !settingsHostShutdownAfterIdle.checked;
    settingsHostShutdownCommand.disabled = !settingsHostShutdownAfterIdle.checked;
}

function updateHostShutdownCommandFromDelay() {
    const delayMinutes = Math.max(0, Math.round(Number(settingsHostShutdownDelayMinutes.value || 0)));
    settingsHostShutdownCommand.value = `shutdown /s /t ${delayMinutes * 60}`;
}

function isAdminSession() {
    return currentSession?.role !== 'guest';
}

function applySessionUi() {
    const isAdmin = isAdminSession();
    sidebarSettingsBtn.hidden = !isAdmin;
    addServerBtn.hidden = !isAdmin;
    deleteServerBtn.hidden = !isAdmin;

    document.querySelectorAll('[data-admin-only]').forEach((element) => {
        element.hidden = !isAdmin;
    });

    if (!isAdmin && !settingsModal.classList.contains('hidden')) {
        closeSettingsWindow();
    }
}

function renderGuestAccessServerOptions() {
    if (!guestAccessServer) return;
    guestAccessServer.textContent = '';

    const servers = cachedServers.filter((server) => server.serverType !== 'velocity');
    if (!servers.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'Kein Server vorhanden';
        guestAccessServer.appendChild(option);
        guestAccessServer.disabled = true;
        return;
    }

    guestAccessServer.disabled = false;
    servers.forEach((server) => {
        const option = document.createElement('option');
        option.value = server.id;
        option.textContent = server.name || server.id;
        guestAccessServer.appendChild(option);
    });
}

function renderPowerGatewayServerOptions(selectedId = '') {
    settingsPowerGatewayServer.textContent = '';

    const minecraftServers = cachedServers.filter((server) => server.serverType !== 'velocity');
    if (!minecraftServers.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'Kein Minecraft-Server vorhanden';
        settingsPowerGatewayServer.appendChild(option);
        settingsPowerGatewayServer.disabled = true;
        return;
    }

    settingsPowerGatewayServer.disabled = false;
    minecraftServers.forEach((server) => {
        const option = document.createElement('option');
        option.value = server.id;
        option.textContent = `${server.name} (${server.id})`;
        settingsPowerGatewayServer.appendChild(option);
    });

    settingsPowerGatewayServer.value = minecraftServers.some((server) => server.id === selectedId)
        ? selectedId
        : minecraftServers[0].id;
}

function renderAddressList(container, urls = []) {
    container.textContent = '';

    if (!urls.length) {
        container.textContent = '-';
        return;
    }

    urls.forEach((url) => {
        const code = document.createElement('code');
        code.textContent = url;
        container.appendChild(code);
    });
}

function showSetupScreen() {
    setupScreen.classList.remove('hidden');
    loginScreen.classList.add('hidden');
    mainContainer.style.display = 'none';
}

function showLoginScreen() {
    setupScreen.classList.add('hidden');
    loginScreen.classList.remove('hidden');
    mainContainer.style.display = 'none';
}

function showAuthenticatedApp() {
    setupScreen.classList.add('hidden');
    loginScreen.classList.add('hidden');
    document.body.classList.add('is-authenticated');
    mainContainer.style.display = 'flex';
}

async function activateAuthenticatedView(token, session = { role: 'admin', serverIds: null }) {
    authToken = token;
    currentSession = session || { role: 'admin', serverIds: null };
    loggedIn = true;
    applySessionUi();
    showAuthenticatedApp();
    initSocket();
    await refreshServerList();
    if (isAdminSession()) await loadVersions();
    animateTabSurface(app);
    setActiveTab(activeTab);
}

async function bootstrapAuthFlow() {
    try {
        const status = await api('/api/setup/status');
        if (status.setupRequired) {
            showSetupScreen();
            setupPasswordInput.focus();
            return;
        }

        showLoginScreen();
        passwordInput.focus();
    } catch (err) {
        showLoginScreen();
        setMessage(loginMessage, `Startprüfung fehlgeschlagen: ${err.message}`, true);
    }
}

function appendLog(line) {
    const isAtBottom = logOutput.scrollHeight - logOutput.clientHeight <= logOutput.scrollTop + 2;

    const span = document.createElement('span');
    span.textContent = line + '\n';
    logOutput.appendChild(span);

    if (isAtBottom) {
        logOutput.scrollTop = logOutput.scrollHeight;
    }

    if (logOutput.childNodes.length > 1000) {
        logOutput.removeChild(logOutput.firstChild);
    }
}

function updateStatusUI(data) {
    if (!data || data.id !== currentServerId) return;
    const previousStatus = lastStatusSnapshot;
    const backendSummary = getVelocityBackendSummary(data);
    const backendCount = data.velocity?.backendServers?.length || 0;

    lastStatusSnapshot = {
        online: data.online,
        uptimeMs: typeof data.uptimeMs === 'number' ? data.uptimeMs : null,
        lastMetricAt: data.lastMetricAt || null,
        receivedAt: Date.now()
    };

    statusDot.className = 'status-dot ' + (data.online ? 'online' : 'offline');
    statusText.textContent = data.online ? 'Online' : 'Offline';
    metricStatusValue.textContent = data.online ? 'Online' : 'Offline';
    pidValue.textContent = data.pid;
    memoryValue.textContent = data.memoryLimit || data.memory || '-';
    memoryUsageValue.textContent = data.memoryUsed || '-';
    heroMemoryValue.textContent = data.memoryUsed || '-';
    memoryLimitValue.textContent = data.memoryLimit || '-';
    memoryPercentValue.textContent = typeof data.memoryPercent === 'number'
        ? formatPercent(data.memoryPercent)
        : (data.online ? 'Wird geladen...' : 'Offline');
    heroMemoryHint.textContent = typeof data.memoryPercent === 'number'
        ? `Limit ${data.memoryLimit || '-'} • ${formatPercent(data.memoryPercent)} belegt`
        : (data.online ? `Limit ${data.memoryLimit || '-'}` : 'Noch keine Messwerte');

    const usagePercent = typeof data.memoryPercent === 'number'
        ? Math.max(0, Math.min(data.memoryPercent, 100))
        : 0;
    memoryBarFill.style.width = `${usagePercent}%`;

    const cpuPercent = typeof data.cpuPercent === 'number'
        ? Math.max(0, Math.min(data.cpuPercent, 100))
        : null;
    cpuUsageValue.textContent = cpuPercent === null ? '-' : formatPercent(cpuPercent);
    cpuPercentValue.textContent = cpuPercent === null
        ? (data.online ? 'Wird geladen...' : 'Offline')
        : `${formatPercent(cpuPercent)} der Host-CPU`;
    cpuBarFill.style.width = `${cpuPercent || 0}%`;
    heroCpuValue.textContent = cpuPercent === null ? '-' : formatPercent(cpuPercent);
    heroCpuHint.textContent = describeCpuLoad(cpuPercent, data.online);
    metricHintValue.textContent = data.pendingMemoryRestart
        ? 'RAM-Änderung ist gespeichert und wird nach dem Neustart aktiv.'
        : 'CPU und RAM werden live aktualisiert.';

    if (document.activeElement !== ramInput) {
        ramInput.value = data.configuredMemory || data.memoryLimit || '';
    }
    ramApplyInfo.textContent = data.pendingMemoryRestart
        ? `Gespeichert für den nächsten Start: ${data.configuredMemory}. Aktuell aktiv: ${data.memoryLimit}.`
        : 'Format: z. B. 4G oder 4096M.';
    jarValue.textContent = data.jar;
    idValue.textContent = data.id;
    serverTypeValue.textContent = data.serverTypeLabel || '-';
    networkTargetValue.textContent = backendSummary;
    currentServerName.textContent = data.name;
    updateLiveDerivedFields();

    const playit = data.playit || {};
    playitPortValue.textContent = playit.localPort || '-';
    playitPublicValue.textContent = playit.publicAddress || 'Noch nicht hinterlegt';
    if (document.activeElement !== playitPublicInput) {
        playitPublicInput.value = playit.publicAddress || '';
    }
    playitHelpText.textContent = data.serverType === 'velocity'
        ? `Trage hier die externe Playit-Adresse für den Velocity-Proxy-Port ${playit.localPort || 25565} ein. Die gewählten Backend-Server laufen dahinter.`
        : `Trage hier einfach die externe Playit-Adresse für den lokalen Port ${playit.localPort || 25565} ein.`;

    updateOverview({
        name: data.name,
        serverHint: data.online
            ? `PID ${data.pid || '-'} | ID ${data.id}`
            : (data.serverType === 'velocity'
                ? `${backendCount} Zielserver | ID ${data.id}`
                : `ID ${data.id} | bereit zum Start`),
        jar: data.jar || '-',
        jarHint: data.serverType === 'velocity'
            ? `Proxy-Port ${playit.localPort || 25565} | ${backendCount} Zielserver`
            : (data.pendingMemoryRestart
                ? `RAM-Update wartet auf Neustart | aktiv ${data.memoryLimit || '-'}`
                : `RAM-Limit ${data.memoryLimit || '-'} | Playit-Port ${playit.localPort || 25565}`),
        liveLabel: data.online ? 'Online' : 'Offline',
        liveHint: data.online
            ? `${formatRelativeUpdate(data.lastMetricAt)} | Konsole verbunden`
            : 'Logs und Telemetrie erscheinen nach dem Start.'
    });
    updateSidebarSummary(null, data.name);

    startBtn.disabled = data.online;
    stopBtn.disabled = !data.online;
    restartBtn.disabled = false;
    deleteServerBtn.disabled = data.online;

    if (!previousStatus || previousStatus.online !== data.online) {
        pulseElements(statusBox, overviewLiveValue);
    }
    if (!previousStatus || previousStatus.uptimeMs !== lastStatusSnapshot.uptimeMs) {
        pulseElements(heroUptimeValue, uptimeValue);
    }
    if (typeof data.memoryPercent === 'number') {
        pulseElements(memoryBarFill, heroMemoryValue, memoryUsageValue);
    }
    if (typeof cpuPercent === 'number') {
        pulseElements(cpuBarFill, heroCpuValue, cpuUsageValue);
    }

    // Update sidebar item status
    const item = document.querySelector(`.server-item[data-id="${data.id}"]`);
    if (item) {
        const dot = item.querySelector('.status-dot');
        dot.className = 'status-dot ' + (data.online ? 'online' : 'offline');
    }
}

function clearServerUI() {
    currentServerId = null;
    lastStatusSnapshot = null;
    currentServerName.textContent = 'Minecraft Server Panel';
    statusDot.className = 'status-dot';
    statusText.textContent = 'Kein Server ausgewählt';
    metricStatusValue.textContent = 'Offline';
    metricHintValue.textContent = 'CPU und RAM werden live aktualisiert.';
    pidValue.textContent = '-';
    memoryValue.textContent = '-';
    cpuUsageValue.textContent = '-';
    cpuPercentValue.textContent = '-';
    cpuBarFill.style.width = '0%';
    memoryUsageValue.textContent = '-';
    memoryLimitValue.textContent = '-';
    memoryPercentValue.textContent = '-';
    memoryBarFill.style.width = '0%';
    uptimeValue.textContent = '-';
    metricsUpdatedValue.textContent = 'Noch keine Live-Daten';
    heroCpuValue.textContent = '-';
    heroCpuHint.textContent = 'Warte auf Lastdaten';
    heroMemoryValue.textContent = '-';
    heroMemoryHint.textContent = 'Noch keine Messwerte';
    heroUptimeValue.textContent = '-';
    heroUptimeHint.textContent = 'Server ist aktuell offline';
    jarValue.textContent = '-';
    idValue.textContent = '-';
    serverTypeValue.textContent = '-';
    networkTargetValue.textContent = '-';
    playitPortValue.textContent = '-';
    playitPublicValue.textContent = 'Noch nicht hinterlegt';
    playitPublicInput.value = '';
    logOutput.textContent = '';
    commandInput.value = '';
    startBtn.disabled = true;
    stopBtn.disabled = true;
    restartBtn.disabled = true;
    deleteServerBtn.disabled = true;
    updateOverview();
    updateSidebarSummary([], 'Kein Server');
}

async function switchServer(id) {
    if (currentServerId === id) return;

    if (currentServerId) {
        socket.emit('leave_server', currentServerId);
    }

    currentServerId = id;
    logOutput.textContent = '';
    commandMessage.textContent = '';
    settingsMessage.textContent = '';
    playitMessage.textContent = '';
    currentFilePath = ''; // Reset path on server switch

    // UI Update sidebar selection
    document.querySelectorAll('.server-item').forEach(el => {
        el.classList.toggle('active', el.dataset.id === id);
    });
    const selectedItem = document.querySelector(`.server-item[data-id="${id}"] .name`);
    updateSidebarSummary(Array.from(serverList.querySelectorAll('.server-item')), selectedItem?.textContent || 'Kein Server');

    socket.emit('join_server', id);
    app.classList.remove('hidden');
    animateTabSurface(document.getElementById(`tab-${activeTab}`));
    refreshFiles(); // Load files for new server
}

// File Manager Functions
async function refreshFiles() {
    if (!currentServerId) return;
    try {
        const files = await api(`/api/servers/${currentServerId}/files?path=${encodeURIComponent(currentFilePath)}`);
        renderFileList(files);
        renderBreadcrumbs();
    } catch (err) {
        console.error('Fehler beim Laden der Dateien:', err);
    }
}

function renderBreadcrumbs() {
    const parts = currentFilePath.split('/').filter(p => p);
    breadcrumbs.textContent = '';

    const rootLink = document.createElement('span');
    rootLink.textContent = '/';
    rootLink.addEventListener('click', () => navigateTo(''));
    breadcrumbs.appendChild(rootLink);

    let pathAcc = '';
    parts.forEach(p => {
        pathAcc += (pathAcc ? '/' : '') + p;
        const currentPath = pathAcc;
        breadcrumbs.appendChild(document.createTextNode(' '));
        const partLink = document.createElement('span');
        partLink.textContent = p;
        partLink.addEventListener('click', () => navigateTo(currentPath));
        breadcrumbs.appendChild(partLink);
        breadcrumbs.appendChild(document.createTextNode(' /'));
    });
}

window.navigateTo = (path) => {
    currentFilePath = path;
    refreshFiles();
};

function renderFileList(files) {
    fileListBody.innerHTML = '';

    // Parent folder link
    if (currentFilePath) {
        const parentPath = currentFilePath.split('/').slice(0, -1).join('/');
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 4;
        td.style.cursor = 'pointer';
        td.textContent = '.. (Zurueck)';
        td.addEventListener('click', () => navigateTo(parentPath));
        tr.appendChild(td);
        fileListBody.appendChild(tr);
    }

    files.sort((a, b) => b.isDir - a.isDir || a.name.localeCompare(b.name)).forEach(f => {
        const tr = document.createElement('tr');
        const size = f.isDir ? '-' : (f.size / 1024).toFixed(1) + ' KB';
        const date = new Date(f.mtime).toLocaleString();
        const fullPath = (currentFilePath ? currentFilePath + '/' : '') + f.name;

        const nameCell = document.createElement('td');
        nameCell.className = f.isDir ? 'dir' : 'file';
        nameCell.addEventListener('click', () => {
            if (f.isDir) navigateTo(fullPath);
            else openEditor(fullPath);
        });

        const icon = document.createElement('i');
        icon.dataset.lucide = f.isDir ? 'folder' : 'file-text';
        icon.style.width = '16px';
        icon.style.height = '16px';
        icon.style.display = 'inline-block';
        icon.style.verticalAlign = 'middle';
        icon.style.marginRight = '8px';
        nameCell.appendChild(icon);
        nameCell.appendChild(document.createTextNode(f.name));

        const sizeCell = document.createElement('td');
        sizeCell.textContent = size;
        const dateCell = document.createElement('td');
        dateCell.textContent = date;

        const actionsCell = document.createElement('td');
        actionsCell.className = 'actions';
        const deleteButton = document.createElement('button');
        deleteButton.className = 'delete-btn';
        deleteButton.addEventListener('click', () => deleteFile(fullPath));
        const deleteIcon = document.createElement('i');
        deleteIcon.dataset.lucide = 'trash-2';
        deleteButton.appendChild(deleteIcon);
        actionsCell.appendChild(deleteButton);

        tr.appendChild(nameCell);
        tr.appendChild(sizeCell);
        tr.appendChild(dateCell);
        tr.appendChild(actionsCell);
        fileListBody.appendChild(tr);
    });

    if (window.lucide) lucide.createIcons();
}

window.openEditor = async (path) => {
    editingPath = path;
    try {
        const { content } = await api(`/api/servers/${currentServerId}/files/content?path=${encodeURIComponent(path)}`);
        fileContentEditor.value = content;
        editorFileName.textContent = path.split('/').pop();
        fileEditorModal.classList.remove('hidden');
    } catch (err) {
        alert('Fehler beim Öffnen der Datei: ' + err.message);
    }
};

window.deleteFile = async (path) => {
    if (!confirm(`Datei/Ordner "${path}" wirklich löschen?`)) return;
    try {
        await api(`/api/servers/${currentServerId}/files?path=${encodeURIComponent(path)}`, 'DELETE');
        refreshFiles();
    } catch (err) {
        alert('Fehler beim Löschen: ' + err.message);
    }
};

async function handleFileUpload(files) {
    const formData = new FormData();
    for (const file of files) formData.append('files', file);

    try {
        await api(
            `/api/servers/${currentServerId}/files/upload?path=${encodeURIComponent(currentFilePath)}`,
            'POST',
            formData
        );
        refreshFiles();
    } catch (err) {
        alert('Upload fehlgeschlagen: ' + err.message);
    }
}

async function refreshServerList() {
    try {
        const servers = await api('/api/servers');
        cachedServers = servers;
        serverList.textContent = '';
        renderVelocityTargets();
        renderGuestAccessServerOptions();
        updateSidebarSummary(servers, servers.find((server) => server.id === currentServerId)?.name || 'Kein Server');

        if (servers.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'server-empty';
            emptyState.innerHTML = '<strong>Noch keine Server</strong><span>Lege links oben deinen ersten Server an.</span>';
            serverList.appendChild(emptyState);
        } else {
            servers.forEach((s, index) => {
                const div = document.createElement('div');
                div.className = `server-item ${s.id === currentServerId ? 'active' : ''}`;
                div.dataset.id = s.id;
                div.style.animationDelay = `${index * 70}ms`;
                div.innerHTML = `
                    <span class="status-dot ${s.online ? 'online' : 'offline'}"></span>
                    <div class="server-item-body">
                        <span class="name">${s.name}</span>
                        <span class="server-kind">${s.serverType === 'velocity' ? `Velocity | ${s.velocity?.backendServers?.length || 0} Ziele` : `Minecraft | Port ${s.playit?.localPort || '-'}`}</span>
                    </div>
                `;
                div.onclick = () => switchServer(s.id);
                serverList.appendChild(div);
            });
        }

        const currentStillExists = servers.some(s => s.id === currentServerId);
        if (currentServerId && !currentStillExists) {
            clearServerUI();
        }

        if (!currentServerId && servers.length > 0) {
            switchServer(servers[0].id);
        } else if (servers.length === 0) {
            clearServerUI();
            app.classList.add('hidden');
        } else if (currentServerId) {
            updateSidebarSummary(servers, servers.find((server) => server.id === currentServerId)?.name || currentServerName.textContent);
        }

        if (window.lucide) lucide.createIcons();
    } catch (err) {
        console.error('Fehler beim Laden der Serverliste:', err);
    }
}

const sourcePills = document.querySelectorAll('[data-remote-source]');
const remoteSourceLabel = document.getElementById('remoteSourceLabel');
const remoteSourceNote = document.getElementById('remoteSourceNote');
const remoteList = document.getElementById('remoteList');
const remoteSearch = document.getElementById('remoteSearch');
const refreshRemoteBtn = document.getElementById('refreshRemoteBtn');
const downloadProgress = document.getElementById('downloadProgress');
const downloadStatus = document.getElementById('downloadStatus');

let remoteCatalogItems = [];
let remoteSource = 'paper';

const REMOTE_SOURCE_META = {
    paper: {
        label: 'Paper',
        note: 'Lädt aktuelle Paper-Builds als startbare JAR.'
    },
    modrinth: {
        label: 'Modrinth',
        note: 'Zeigt nur Modrinth-Versionen mit echter Server-Datei oder Serverpack, keine .mrpack-Launcherpakete.'
    },
    curseforge: {
        label: 'CurseForge',
        note: 'CurseForge braucht einen API-Key im Backend. Modpack-Archive sind oft nicht direkt startbar.'
    }
};

function updateRemoteSourceUI() {
    const meta = REMOTE_SOURCE_META[remoteSource];
    remoteSourceLabel.textContent = `Quelle: ${meta.label}`;
    remoteSourceNote.textContent = meta.note;
    sourcePills.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.remoteSource === remoteSource);
    });
}

async function loadRemoteCatalog() {
    updateRemoteSourceUI();

    try {
        remoteList.innerHTML = '<div class="remote-empty">Lade Eintraege...</div>';
        const query = remoteSearch.value.trim();
        const result = await api(`/api/remote/catalog?source=${encodeURIComponent(remoteSource)}&query=${encodeURIComponent(query)}`);
        remoteCatalogItems = result.items || [];
        renderRemoteCatalog(result);
    } catch (err) {
        remoteList.textContent = '';
        const div = document.createElement('div');
        div.className = 'remote-empty';
        div.textContent = err.message;
        remoteList.appendChild(div);
    }
}

function renderRemoteCatalog(result) {
    remoteList.textContent = '';

    if (result.requiresApiKey) {
        const div = document.createElement('div');
        div.className = 'remote-empty';
        div.textContent = result.message;
        remoteList.appendChild(div);
        return;
    }

    if (!remoteCatalogItems.length) {
        const div = document.createElement('div');
        div.className = 'remote-empty';
        div.textContent = result.message || 'Keine passenden Eintraege gefunden.';
        remoteList.appendChild(div);
        return;
    }

    remoteCatalogItems.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'remote-item remote-card';
        const extension = (item.filename || '').split('.').pop()?.toUpperCase() || 'DATEI';

        const main = document.createElement('div');
        main.className = 'remote-card-main';
        const header = document.createElement('div');
        header.className = 'remote-card-header';
        const title = document.createElement('strong');
        title.textContent = item.title || 'Unbenannt';
        const badge = document.createElement('span');
        badge.className = 'remote-badge';
        badge.textContent = extension;
        header.appendChild(title);
        header.appendChild(badge);

        const subtitle = document.createElement('div');
        subtitle.className = 'remote-card-subtitle';
        subtitle.textContent = item.subtitle || '';
        const description = document.createElement('div');
        description.className = 'remote-card-description';
        description.textContent = item.description || '';
        const tags = document.createElement('div');
        tags.className = 'remote-tags';
        (item.tags || []).filter(Boolean).slice(0, 4).forEach((tag) => {
            const tagEl = document.createElement('span');
            tagEl.className = 'remote-tag';
            tagEl.textContent = tag;
            tags.appendChild(tagEl);
        });
        const filename = document.createElement('div');
        filename.className = 'remote-filename';
        filename.textContent = item.filename || '';

        main.appendChild(header);
        main.appendChild(subtitle);
        main.appendChild(description);
        main.appendChild(tags);
        main.appendChild(filename);

        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Download';
        button.addEventListener('click', () => handleRemoteDownload(index));

        div.appendChild(main);
        div.appendChild(button);
        remoteList.appendChild(div);
    });
}

window.handleRemoteDownload = async (index) => {
    const item = remoteCatalogItems[index];
    if (!item) return;

    downloadProgress.classList.remove('hidden');
    downloadStatus.textContent = `Downloade ${item.title}...`;

    try {
        const res = await api('/api/remote/download', 'POST', { source: item.source, payload: item.payload });
        setMessage(addServerMessage, res.message);
        await loadVersions();
        if (res.filename && res.filename.endsWith('.jar')) {
            newServerJar.value = res.filename;
        }
    } catch (err) {
        setMessage(addServerMessage, err.message, true);
    } finally {
        downloadProgress.classList.add('hidden');
    }
};

async function loadVersions() {
    try {
        const versions = await api('/api/versions');
        newServerJar.innerHTML = '';
        versions.forEach(v => {
            const opt = document.createElement('option');
            opt.value = v;
            opt.textContent = v;
            newServerJar.appendChild(opt);
        });

        if (versions.length === 0) {
            const opt = document.createElement('option');
            opt.disabled = true;
            opt.selected = true;
            opt.textContent = 'Keine JARs gefunden (.jar in /versions/ legen)';
            newServerJar.appendChild(opt);
        }
    } catch (err) {
        console.error('Fehler beim Laden der Versionen:', err);
    }
}

async function handleJarUpload(file) {
    if (!file) return;

    const isJar = file.name.toLowerCase().endsWith('.jar');
    if (!isJar) {
        setMessage(addServerMessage, 'Bitte nur eine .jar-Datei hochladen.', true);
        return;
    }

    const formData = new FormData();
    formData.append('jar', file);

    downloadProgress.classList.remove('hidden');
    downloadStatus.textContent = `Lade ${file.name} hoch...`;

    try {
        const result = await api('/api/versions/upload', 'POST', formData);

        await loadVersions();
        if (result.filename) {
            newServerJar.value = result.filename;
        }
        setMessage(addServerMessage, result.message);
    } catch (err) {
        setMessage(addServerMessage, err.message, true);
    } finally {
        jarUploadInput.value = '';
        downloadProgress.classList.add('hidden');
    }
}

function initSocket() {
    if (socket) {
        socket.disconnect();
    }

    socket = io({
        auth: {
            token: authToken
        }
    });

    socket.on('connect', () => {
        if (currentServerId) {
            socket.emit('join_server', currentServerId);
        }
    });

    socket.on('connect_error', (err) => {
        console.error('Socket-Verbindung fehlgeschlagen:', err);
    });

    socket.on('status', (data) => updateStatusUI(data));
    socket.on('status_update', (data) => updateStatusUI(data));

    socket.on('logs', (payload) => {
        const logs = Array.isArray(payload) ? payload : payload?.logs || [];
        if (!Array.isArray(payload) && payload?.id && payload.id !== currentServerId) return;
        logOutput.textContent = '';
        logs.forEach(appendLog);
    });

    socket.on('log', (line) => appendLog(line));

    socket.on('server_created', () => refreshServerList());
    socket.on('server_deleted', async ({ id }) => {
        if (currentServerId === id) {
            clearServerUI();
        }
        await refreshServerList();
    });
}

// Event Listeners
tabBtns.forEach(btn => {
    btn.onclick = () => {
        setActiveTab(btn.dataset.tab);
    };
});

sidebarSettingsBtn.onclick = openSettingsWindow;
closeSettingsModal.onclick = closeSettingsWindow;
settingsModal.addEventListener('click', (event) => {
    if (event.target === settingsModal) closeSettingsWindow();
});
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !settingsModal.classList.contains('hidden')) {
        closeSettingsWindow();
    }
});

refreshFilesBtn.onclick = refreshFiles;
uploadFilesBtn.onclick = () => fileUploadInput.click();
fileUploadInput.onchange = (e) => handleFileUpload(e.target.files);

cancelEditFile.onclick = () => fileEditorModal.classList.add('hidden');
saveFileContent.onclick = async () => {
    try {
        await api(`/api/servers/${currentServerId}/files/save`, 'POST', {
            path: editingPath,
            content: fileContentEditor.value
        });
        fileEditorModal.classList.add('hidden');
        refreshFiles();
    } catch (err) {
        setMessage(editorMessage, err.message, true);
    }
};

setupBtn.addEventListener('click', async () => {
    const password = setupPasswordInput.value.trim();
    const confirmPassword = setupPasswordConfirmInput.value.trim();
    const curseforgeApiKey = setupCurseForgeInput.value.trim();

    if (!password || !confirmPassword) {
        return setMessage(setupMessage, 'Bitte Passwort und Wiederholung ausfüllen.', true);
    }

    try {
        const response = await api('/api/setup', 'POST', {
            password,
            confirmPassword,
            curseforgeApiKey
        });
        setupPasswordInput.value = '';
        setupPasswordConfirmInput.value = '';
        setMessage(setupMessage, response.message || 'Einrichtung abgeschlossen.');
        await activateAuthenticatedView(response.token, response.session);
    } catch (err) {
        setMessage(setupMessage, err.message, true);
    }
});

loginBtn.addEventListener('click', async () => {
    const password = passwordInput.value;
    try {
        const response = await api('/api/login', 'POST', { password });
        await activateAuthenticatedView(response.token, response.session);
    } catch (err) {
        setMessage(loginMessage, err.message, true);
    }
});

setupPasswordInput.onkeypress = (e) => { if (e.key === 'Enter') setupBtn.click(); };
setupPasswordConfirmInput.onkeypress = (e) => { if (e.key === 'Enter') setupBtn.click(); };
setupCurseForgeInput.onkeypress = (e) => { if (e.key === 'Enter') setupBtn.click(); };
passwordInput.onkeypress = (e) => { if (e.key === 'Enter') loginBtn.click(); };

addServerBtn.onclick = async () => {
    await loadVersions();
    resetCreateServerModal();
    addServerModal.classList.remove('hidden');
    downloadProgress.classList.add('hidden');
    remoteSearch.value = '';
    remoteSource = 'paper';
    loadRemoteCatalog();
};

sourcePills.forEach(btn => {
    btn.onclick = () => {
        remoteSource = btn.dataset.remoteSource;
        loadRemoteCatalog();
    };
});

refreshRemoteBtn.onclick = () => loadRemoteCatalog();
remoteSearch.onkeypress = (e) => { if (e.key === 'Enter') loadRemoteCatalog(); };
uploadJarBtn.onclick = () => jarUploadInput.click();
jarUploadInput.onchange = (e) => handleJarUpload(e.target.files?.[0]);
newServerType.onchange = updateCreateServerTypeUI;

cancelAddServer.onclick = () => addServerModal.classList.add('hidden');
addServerModal.addEventListener('click', (event) => {
    if (event.target === addServerModal) addServerModal.classList.add('hidden');
});

confirmAddServer.onclick = async () => {
    const name = newServerName.value.trim();
    const jar = newServerJar.value;
    const type = newServerType.value;
    if (!name || !jar) return setMessage(addServerMessage, 'Bitte alles ausfüllen', true);

    const payload = { name, jar, type };
    if (type === 'velocity') {
        const backendServerIds = getSelectedVelocityTargetIds();
        if (!backendServerIds.length) {
            return setMessage(addServerMessage, 'Bitte mindestens einen Zielserver für Velocity auswählen.', true);
        }

        payload.velocity = {
            bindPort: Number(newVelocityPort.value) || 25565,
            backendServerIds
        };
    }

    try {
        await api('/api/servers', 'POST', payload);
        addServerModal.classList.add('hidden');
        resetCreateServerModal();
        await refreshServerList();
    } catch (err) {
        setMessage(addServerMessage, err.message, true);
    }
};

startBtn.onclick = async () => {
    try {
        const res = await api(`/api/servers/${currentServerId}/start`, 'POST');
        setMessage(commandMessage, res.message);
    } catch (err) { setMessage(commandMessage, err.message, true); }
};

stopBtn.onclick = async () => {
    try {
        const res = await api(`/api/servers/${currentServerId}/stop`, 'POST');
        setMessage(commandMessage, res.message);
    } catch (err) { setMessage(commandMessage, err.message, true); }
};

restartBtn.onclick = async () => {
    try {
        const res = await api(`/api/servers/${currentServerId}/restart`, 'POST');
        setMessage(commandMessage, res.message);
    } catch (err) { setMessage(commandMessage, err.message, true); }
};

async function saveMemorySetting() {
    const memory = ramInput.value.trim();
    if (!memory || !currentServerId) return;

    try {
        const res = await api(`/api/servers/${currentServerId}/memory`, 'POST', { memory });
        if (res.status) updateStatusUI(res.status);
        setMessage(settingsMessage, res.message);
    } catch (err) {
        setMessage(settingsMessage, err.message, true);
    }
}

async function refreshCurrentStatus() {
    if (!currentServerId) return;
    try {
        const status = await api(`/api/servers/${currentServerId}/status`);
        updateStatusUI(status);
    } catch (err) {
        console.error('Fehler beim Aktualisieren des Serverstatus:', err);
    }
}

async function loadAppSettings() {
    try {
        const response = await api('/api/app-settings');
        const settings = response.settings || {};
        const network = response.network || {};
        const paths = response.paths || {};

        settingsCurseForgeInput.value = settings.storedCurseForgeApiKey || '';
        settingsRemoteAccessEnabled.checked = Boolean(settings.remoteAccessEnabled);
        settingsRemoteAccessPort.value = String(settings.remoteAccessPort || 3210);
        renderPowerGatewayServerOptions(settings.powerGatewayDefaultStartServerId || '');
        settingsHostShutdownAfterIdle.checked = Boolean(settings.hostShutdownAfterIdle);
        settingsServerIdleMinutes.value = String(settings.hostServerIdleShutdownMinutes || 30);
        settingsHostShutdownDelayMinutes.value = String(settings.hostShutdownDelayMinutes ?? 1);
        settingsHostShutdownCommand.value = settings.hostShutdownCommand || 'shutdown /s /t 60';
        updateRemoteAccessControls();
        updateHostShutdownControls();
        settingsPasswordStatus.textContent = settings.hasStoredPassword
            ? 'Lokales Passwort gesetzt'
            : settings.hasEnvPassword
                ? 'Passwort kommt aus .env'
                : 'Nicht verfügbar';
        settingsCurseForgeStatus.textContent = settings.hasCurseForgeApiKey
            ? settings.hasStoredCurseForgeApiKey
                ? 'API-Key lokal gespeichert'
                : 'API-Key kommt aus .env'
            : 'Nicht gesetzt';
        const configuredRemotePort = Number(settings.remoteAccessPort || 3210);
        const activeLanUrls = Array.isArray(network.lanUrls) ? network.lanUrls : [];
        const fallbackLanUrls = Array.isArray(network.networkAddresses)
            ? network.networkAddresses.map((address) => buildPanelUrl(address, configuredRemotePort)).filter(Boolean)
            : [];
        const displayLanUrls = activeLanUrls.length
            ? activeLanUrls
            : settings.remoteAccessEnabled
                ? fallbackLanUrls
                : [];
        const currentPort = Number(network.currentPort || 0);
        const lanConfigured = Boolean(settings.remoteAccessEnabled);
        const lanActive = Boolean(network.isLanReachable);
        const restartPending = lanConfigured
            ? !lanActive || currentPort !== configuredRemotePort
            : lanActive;

        if (lanConfigured && !restartPending) {
            settingsRemoteAccessStatus.textContent = 'LAN aktiv';
        } else if (lanConfigured) {
            settingsRemoteAccessStatus.textContent = 'Gespeichert, Neustart noetig';
        } else if (lanActive) {
            settingsRemoteAccessStatus.textContent = 'Wird nach Neustart lokal';
        } else {
            settingsRemoteAccessStatus.textContent = 'Nur lokal';
        }

        settingsRemoteLocalUrl.textContent = network.localUrl || '-';
        renderAddressList(settingsRemoteLanUrls, displayLanUrls);
        settingsAppHome.textContent = paths.appHome || '-';
        settingsDataDir.textContent = paths.dataDir || '-';
        settingsVersionsDir.textContent = paths.versionsDir || '-';
    } catch (err) {
        setMessage(appSettingsMessage, err.message, true);
    }
}

async function saveAppSettings() {
    try {
        const response = await api('/api/app-settings', 'POST', {
            currentPassword: settingsCurrentPassword.value,
            newPassword: settingsNewPassword.value,
            confirmPassword: settingsConfirmPassword.value,
            curseforgeApiKey: settingsCurseForgeInput.value,
            remoteAccessEnabled: settingsRemoteAccessEnabled.checked,
            remoteAccessPort: settingsRemoteAccessPort.value,
            powerGatewayDefaultStartServerId: settingsPowerGatewayServer.value,
            hostShutdownAfterIdle: settingsHostShutdownAfterIdle.checked,
            hostServerIdleShutdownMinutes: settingsServerIdleMinutes.value,
            hostShutdownDelayMinutes: settingsHostShutdownDelayMinutes.value,
            hostShutdownCommand: settingsHostShutdownCommand.value
        });

        settingsCurrentPassword.value = '';
        settingsNewPassword.value = '';
        settingsConfirmPassword.value = '';
        setMessage(appSettingsMessage, response.message || 'Einstellungen gespeichert.');
        await loadAppSettings();
    } catch (err) {
        setMessage(appSettingsMessage, err.message, true);
    }
}

function renderGuestAccessList(guests = []) {
    guestAccessList.textContent = '';

    if (!guests.length) {
        const empty = document.createElement('div');
        empty.className = 'field-help';
        empty.textContent = 'Noch keine Gastzugaenge erstellt.';
        guestAccessList.appendChild(empty);
        return;
    }

    guests.forEach((guest) => {
        const row = document.createElement('div');
        row.className = 'guest-access-row';
        const copy = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = guest.name || 'Gast';
        const detail = document.createElement('small');
        const serverNames = Array.isArray(guest.servers)
            ? guest.servers.map((server) => server.name || server.id).join(', ')
            : (guest.serverIds || []).join(', ');
        const loginText = guest.lastLoginAt ? new Date(guest.lastLoginAt).toLocaleString() : 'noch nie';
        const accessText = guest.lastAccessAt ? new Date(guest.lastAccessAt).toLocaleString() : '-';
        detail.textContent = serverNames
            ? `Zugriff: ${serverNames} · Letzter Login: ${loginText} · IP: ${guest.lastIp || '-'} · Letzter Zugriff: ${accessText}`
            : 'Kein Server zugeordnet';
        copy.appendChild(title);
        copy.appendChild(detail);

        const audit = document.createElement('div');
        audit.className = 'guest-audit-list';
        const entries = Array.isArray(guest.auditLog) ? guest.auditLog.slice(0, 5) : [];
        if (entries.length) {
            entries.forEach((entry) => {
                const line = document.createElement('small');
                const at = entry.at ? new Date(entry.at).toLocaleString() : '-';
                const server = entry.serverId ? ` · ${entry.serverId}` : '';
                line.textContent = `${at} · ${entry.action || 'Aktion'}${server}: ${entry.detail || ''}`;
                audit.appendChild(line);
            });
        } else {
            const line = document.createElement('small');
            line.textContent = 'Noch keine Aktionen protokolliert.';
            audit.appendChild(line);
        }
        copy.appendChild(audit);

        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Entfernen';
        button.addEventListener('click', () => deleteGuestAccess(guest.id));

        row.appendChild(copy);
        row.appendChild(button);
        guestAccessList.appendChild(row);
    });
}

async function loadGuestAccess() {
    if (!isAdminSession()) return;
    try {
        renderGuestAccessServerOptions();
        const response = await api('/api/guest-access');
        renderGuestAccessList(response.guests || []);
    } catch (err) {
        guestAccessList.textContent = err.message;
    }
}

async function createGuestAccess() {
    try {
        const response = await api('/api/guest-access', 'POST', {
            name: guestAccessName.value,
            serverId: guestAccessServer.value
        });
        guestAccessName.value = '';
        guestAccessResult.classList.remove('hidden');
        guestAccessResult.textContent = `Zugangscode fuer ${response.guest.name}: ${response.accessCode}`;
        await loadGuestAccess();
    } catch (err) {
        guestAccessResult.classList.remove('hidden');
        guestAccessResult.textContent = err.message;
    }
}

async function deleteGuestAccess(guestId) {
    if (!confirm('Diesen Gastzugang wirklich entfernen?')) return;
    try {
        await api(`/api/guest-access/${encodeURIComponent(guestId)}`, 'DELETE');
        guestAccessResult.classList.add('hidden');
        await loadGuestAccess();
    } catch (err) {
        guestAccessResult.classList.remove('hidden');
        guestAccessResult.textContent = err.message;
    }
}

async function savePlayitSettings() {
    if (!currentServerId) return;

    try {
        const res = await api(`/api/servers/${currentServerId}/playit`, 'POST', {
            publicAddress: playitPublicInput.value.trim()
        });
        if (res.status) updateStatusUI(res.status);
        setMessage(playitMessage, res.message);
    } catch (err) {
        setMessage(playitMessage, err.message, true);
    }
}

async function deleteCurrentServer() {
    if (!currentServerId) return;

    const serverName = currentServerName.textContent;
    if (!confirm(`Server "${serverName}" wirklich löschen? Alle Serverdateien in data/servers werden entfernt.`)) {
        return;
    }

    try {
        const res = await api(`/api/servers/${currentServerId}`, 'DELETE');
        setMessage(commandMessage, res.message);
        clearServerUI();
        await refreshServerList();
    } catch (err) {
        setMessage(commandMessage, err.message, true);
    }
}

async function sendCurrentCommand() {
    const command = commandInput.value.trim();
    if (!command) return;
    try {
        const res = await api(`/api/servers/${currentServerId}/command`, 'POST', { command });
        commandInput.value = '';
        setMessage(commandMessage, res.message);
    } catch (err) { setMessage(commandMessage, err.message, true); }
}

sendCommandBtn.onclick = sendCurrentCommand;
saveRamBtn.onclick = saveMemorySetting;
savePlayitBtn.onclick = savePlayitSettings;
saveAppSettingsBtn.onclick = saveAppSettings;
createGuestAccessBtn.onclick = createGuestAccess;
deleteServerBtn.onclick = deleteCurrentServer;

commandInput.onkeypress = (e) => { if (e.key === 'Enter') sendCurrentCommand(); };
ramInput.onkeypress = (e) => { if (e.key === 'Enter') saveMemorySetting(); };
playitPublicInput.onkeypress = (e) => { if (e.key === 'Enter') savePlayitSettings(); };
settingsCurrentPassword.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsNewPassword.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsConfirmPassword.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsCurseForgeInput.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsRemoteAccessPort.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsServerIdleMinutes.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsHostShutdownDelayMinutes.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
settingsHostShutdownCommand.onkeypress = (e) => { if (e.key === 'Enter') saveAppSettings(); };
guestAccessName.onkeypress = (e) => { if (e.key === 'Enter') createGuestAccess(); };
settingsRemoteAccessEnabled.onchange = updateRemoteAccessControls;
settingsHostShutdownAfterIdle.onchange = updateHostShutdownControls;
settingsHostShutdownDelayMinutes.onchange = updateHostShutdownCommandFromDelay;

document.querySelectorAll('[data-cmd]').forEach(btn => {
    btn.onclick = async () => {
        const command = btn.getAttribute('data-cmd');
        try {
            const res = await api(`/api/servers/${currentServerId}/command`, 'POST', { command });
            setMessage(commandMessage, res.message);
        } catch (err) { setMessage(commandMessage, err.message, true); }
    };
});

clearLogsBtn.onclick = () => { logOutput.textContent = ''; };

clearServerUI();
setActiveTab(activeTab);
if (window.lucide) lucide.createIcons();
bootstrapAuthFlow();
window.setInterval(updateLiveDerivedFields, 1000);
