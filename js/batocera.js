// Batocera Multi-System Player for Nexus Retro Arcade
// Powered by vendored WebAssembly cores via EmulatorJS (60 FPS)
//
// Fast loading: the game file is downloaded by us (not EmulatorJS) so we can
//  1. split big discs (PS1) into parallel ranged downloads — several connections
//     are much faster than one over Wi-Fi / tunnels / mobile data,
//  2. keep the file on this device (IndexedDB) so every later launch is instant,
//  3. show real progress, speed and time left while it downloads.
(function () {
    'use strict';

    const CONSOLE_CORES = {
        'snes': { core: 'snes', name: 'Super Nintendo', color: '#a78bfa', dir: 'snes', exts: '.smc, .sfc' },
        'genesis': { core: 'segaMD', name: 'Sega Genesis / Mega Drive', color: '#38bdf8', dir: 'genesis', exts: '.md, .gen, .bin' },
        'gba': { core: 'gba', name: 'Game Boy Advance', color: '#c084fc', dir: 'gba', exts: '.gba' },
        'mastersystem': { core: 'segaMD', name: 'Sega Master System', color: '#38bdf8', dir: 'mastersystem', exts: '.sms' },
        'gamegear': { core: 'segaGG', name: 'Sega Game Gear', color: '#34d399', dir: 'gamegear', exts: '.gg' },
        'atari2600': { core: 'atari2600', name: 'Atari 2600', color: '#f59e0b', dir: 'atari2600', exts: '.a26, .bin' },
        'pce': { core: 'pce', name: 'PC Engine / TurboGrafx-16', color: '#fb923c', dir: 'pce', exts: '.pce' },
        'ps1': { core: 'psx', name: 'PlayStation', color: '#60a5fa', dir: 'ps1', exts: '.chd, .pbp, .iso, .bin' }
    };

    const VALID_PATH_RE = /^roms\/(?:(?:snes|genesis|gba|mastersystem|gamegear|atari2600|pce|ps1|nes|gb|gbc)\/)?[A-Za-z0-9 _()\[\].!,'&+-]+\.(?:nes|gb|gbc|smc|sfc|md|gen|gba|sms|gg|a26|pce|chd|pbp|iso|bin|img|zip|7z)$/i;

    const MB = 1024 * 1024;
    const params = new URLSearchParams(window.location.search);
    const rom = (params.get('rom') || '').trim();
    let consoleKey = (params.get('console') || '').toLowerCase().trim();
    const title = (params.get('title') || 'Retro Game').slice(0, 80);

    // Auto-detect console from rom path if not explicitly provided
    if (!consoleKey && rom.startsWith('roms/')) {
        const parts = rom.split('/');
        if (parts.length > 2 && CONSOLE_CORES[parts[1].toLowerCase()]) {
            consoleKey = parts[1].toLowerCase();
        } else {
            const ext = rom.slice(rom.lastIndexOf('.')).toLowerCase();
            if (['.smc', '.sfc'].includes(ext)) consoleKey = 'snes';
            else if (['.md', '.gen'].includes(ext)) consoleKey = 'genesis';
            else if (['.gba'].includes(ext)) consoleKey = 'gba';
            else if (['.sms'].includes(ext)) consoleKey = 'mastersystem';
            else if (['.gg'].includes(ext)) consoleKey = 'gamegear';
            else if (['.a26'].includes(ext)) consoleKey = 'atari2600';
            else if (['.pce'].includes(ext)) consoleKey = 'pce';
            else if (['.chd', '.pbp', '.iso', '.img'].includes(ext)) consoleKey = 'ps1';
        }
    }

    const cfg = CONSOLE_CORES[consoleKey] || { core: 'snes', name: 'Batocera System', color: '#00f0ff', dir: 'snes', exts: '.rom' };
    const $ = (id) => document.getElementById(id);

    document.title = `${title} • ${cfg.name} • Nexus Retro Arcade`;
    document.documentElement.style.setProperty('--accent', cfg.color);
    if ($('headerTitle')) $('headerTitle').textContent = title;
    if ($('headerSystem')) $('headerSystem').textContent = cfg.name;
    if ($('bootSystem')) $('bootSystem').textContent = cfg.name;
    if ($('bootTitle')) $('bootTitle').textContent = title;

    // Inside the arcade's cinema frame the back button closes the frame instead
    // of loading the whole arcade inside the game window.
    const backLink = $('backLink');
    if (backLink && window.NexusPlayLock && NexusPlayLock.embedded) {
        backLink.addEventListener('click', (e) => { e.preventDefault(); NexusPlayLock.close(); });
    }
    if (window.NexusPlayLock) {
        // F is not bound by EmulatorJS's default keymaps, so it is safe as a fullscreen key.
        NexusPlayLock.mount($('topBar'), { buttonClass: 'bar-btn' });
    }

    const isLegacy = params.get('legacy') === '1' || params.get('core') === 'legacy';
    const toggleBtn = $('toggleVideoMode');
    if (toggleBtn) {
        toggleBtn.innerHTML = isLegacy ? '⚡ <span class="lbl">GL2 VIDEO</span>' : '📺 <span class="lbl">SAFE VIDEO</span>';
        toggleBtn.title = isLegacy ? 'Switch back to default WebGL2 video engine' : 'Switch to safe 2D video engine if black screen occurs';
        toggleBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const u = new URL(window.location.href);
            if (isLegacy) {
                u.searchParams.delete('legacy');
                u.searchParams.delete('core');
            } else {
                u.searchParams.set('legacy', '1');
            }
            window.location.replace(u.toString());
        });
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function showNotice(heading, html) {
        if ($('bootScreen')) $('bootScreen').classList.add('hidden');
        if ($('batoceraNoticeTitle')) $('batoceraNoticeTitle').textContent = heading;
        if ($('batoceraNoticeBody')) $('batoceraNoticeBody').innerHTML = html;
        if ($('batoceraNotice')) $('batoceraNotice').classList.add('show');
    }

    function notFoundNotice() {
        showNotice(`🎮 INSERT ${cfg.name.toUpperCase()} CARTRIDGE`,
            `<p><b>${escapeHtml(title)}</b> is not present on disk yet.</p>` +
            `<p>Place your <code>${cfg.name}</code> ROM into:</p>` +
            `<p><code>${escapeHtml(rom)}</code></p>` +
            `<p>Supported formats: <code>${cfg.exts}</code>. The arcade will detect it automatically.</p>`);
    }

    if (!rom || rom.includes('..') || rom.includes('\\') || !VALID_PATH_RE.test(rom)) {
        const hint = params.get('hint') || `roms/${cfg.dir}/${title}.rom`;
        showNotice(`🎮 INSERT ${cfg.name.toUpperCase()} CARTRIDGE`,
            `<p><b>${escapeHtml(title)}</b> is not present in your library yet.</p>` +
            `<p>Copy your own game cartridge file into <code>roms/${cfg.dir}/</code>` +
            (hint ? `<br>Target: <code>${escapeHtml(hint)}</code>` : '') +
            `</p><p>Supported formats: <code>${cfg.exts}</code>. The arcade updates automatically.</p>`);
        return;
    }

    const romUrl = rom.split('/').map(encodeURIComponent).join('/');
    const romFileName = rom.split('/').pop();

    // =====================================================================
    // On-device game cache (IndexedDB stores the Blob on disk, not in RAM).
    // =====================================================================
    const DB_NAME = 'nexus-rom-cache';
    const STORE = 'roms';

    function openDb() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    async function cacheOp(mode, fn) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            const req = fn(tx.objectStore(STORE));
            tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined); };
            tx.onerror = () => { db.close(); reject(tx.error); };
            tx.onabort = () => { db.close(); reject(tx.error); };
        });
    }
    const cacheGet = (key) => cacheOp('readonly', s => s.get(key)).catch(() => null);
    const cachePut = (key, val) => cacheOp('readwrite', s => s.put(val, key));
    const cacheDelete = (key) => cacheOp('readwrite', s => s.delete(key)).catch(() => {});

    async function hasRoomFor(bytes) {
        try {
            if (!navigator.storage || !navigator.storage.estimate) return true;
            const { quota = 0, usage = 0 } = await navigator.storage.estimate();
            return quota - usage > bytes * 1.15;
        } catch (_) { return true; }
    }

    // =====================================================================
    // Parallel ranged downloader with resume + retry per part.
    // =====================================================================
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const FLUSH_BYTES = 8 * MB; // fold network chunks into Blobs so RAM stays low

    async function fetchPart(url, start, end, useRange, onBytes, signal) {
        const blobs = [];
        let offset = start;
        let attempt = 0;
        while (offset <= end) {
            let pending = [];
            let pendingBytes = 0;
            try {
                const headers = useRange ? { Range: `bytes=${offset}-${end}` } : {};
                const res = await fetch(url, { headers, signal, cache: 'no-store' });
                if (useRange && res.status !== 206) throw Object.assign(new Error('no-range'), { noRange: true });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const reader = res.body.getReader();
                for (;;) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    pending.push(value);
                    pendingBytes += value.byteLength;
                    offset += value.byteLength;
                    onBytes(value.byteLength);
                    if (pendingBytes >= FLUSH_BYTES) {
                        blobs.push(new Blob(pending));
                        pending = [];
                        pendingBytes = 0;
                    }
                }
                if (pending.length) blobs.push(new Blob(pending));
                pending = [];
                if (offset <= end) throw new Error('connection closed early');
            } catch (err) {
                if (pending.length) blobs.push(new Blob(pending)); // keep what arrived, resume after it
                if (signal && signal.aborted) throw err;
                if (err.noRange) throw err;
                if (++attempt > 5) throw err;
                if (!useRange) { // cannot resume without ranges: start over
                    blobs.length = 0;
                    onBytes(-(offset - start));
                    offset = start;
                }
                await sleep(600 * attempt);
            }
        }
        return new Blob(blobs);
    }

    async function downloadGame(url, size, onBytes) {
        const controller = new AbortController();
        window.addEventListener('pagehide', () => controller.abort(), { once: true });
        const parts = size >= 96 * MB ? 4 : size >= 16 * MB ? 2 : 1;
        if (parts === 1 || !size) {
            return fetchPart(url, 0, Math.max(0, size - 1), false, onBytes, controller.signal);
        }
        const partSize = Math.ceil(size / parts);
        const ranges = [];
        for (let i = 0; i < parts; i++) {
            const s = i * partSize;
            ranges.push([s, Math.min(size - 1, s + partSize - 1)]);
        }
        try {
            const blobs = await Promise.all(ranges.map(([s, e]) => fetchPart(url, s, e, true, onBytes, controller.signal)));
            return new Blob(blobs);
        } catch (err) {
            if (!err.noRange) throw err;
            controller.abort();
            onBytes(null); // reset progress
            const single = new AbortController();
            window.addEventListener('pagehide', () => single.abort(), { once: true });
            return fetchPart(url, 0, size - 1, false, onBytes, single.signal);
        }
    }

    // =====================================================================
    // Boot screen UI
    // =====================================================================
    const ui = {
        screen: $('bootScreen'),
        status: $('bootStatus'),
        bar: $('bootProgress'),
        fill: $('bootFill'),
        bytes: $('bootBytes'),
        eta: $('bootEta'),
        play: $('bootPlay'),
        foot: $('bootFoot')
    };
    const fmtMB = (b) => b >= 1024 * MB ? (b / (1024 * MB)).toFixed(2) + ' GB' : b >= 10 * MB ? Math.round(b / MB) + ' MB' : (b / MB).toFixed(1) + ' MB';
    const fmtTime = (s) => !isFinite(s) || s <= 0 ? '' : s < 60 ? `${Math.ceil(s)}s left` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s left`;

    function setProgress(fraction) {
        if (fraction == null) { ui.bar.classList.add('indeterminate'); return; }
        ui.bar.classList.remove('indeterminate');
        ui.fill.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
    }

    let gameFile = null;
    let wantStart = false;
    let started = false;

    function setReady(file) {
        gameFile = file;
        ui.play.classList.remove('waiting');
        ui.play.textContent = '▶ PLAY';
        if (wantStart) startEmulator();
    }

    let lastPointerType = '';
    ui.play.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType; });
    ui.play.addEventListener('click', () => {
        if (gameFile) { startEmulator(); return; }
        wantStart = true;
        ui.play.textContent = '⏳ STARTS WHEN READY';
    });

    function showCachedFoot(sizeBytes) {
        ui.foot.innerHTML = `<span class="boot-cached">⚡ Saved on this device (${fmtMB(sizeBytes)}) — starts instantly.</span><br>`;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.textContent = 'Remove from device';
        rm.addEventListener('click', async () => {
            await cacheDelete(rom);
            ui.foot.textContent = 'Removed. It will download again next time.';
        });
        ui.foot.appendChild(rm);
    }

    // =====================================================================
    // Load the game: device cache first, then fast network download.
    // =====================================================================
    async function prepareGame() {
        ui.screen.classList.remove('hidden');
        setProgress(null);
        ui.status.textContent = 'Checking cartridge…';

        let size = 0;
        let online = true;
        try {
            const head = await fetch(romUrl, { method: 'HEAD', cache: 'no-store' });
            if (head.status === 404 || head.status === 403) { notFoundNotice(); return null; }
            size = parseInt(head.headers.get('content-length') || '0', 10) || 0;
        } catch (_) {
            online = false;
        }

        const cached = await cacheGet(rom);
        if (cached && cached.blob && (!online || !size || cached.size === size)) {
            setProgress(1);
            ui.status.textContent = '⚡ Loaded from this device';
            ui.bytes.textContent = fmtMB(cached.size);
            ui.eta.textContent = '';
            showCachedFoot(cached.size);
            return new File([cached.blob], romFileName);
        }
        if (!online) {
            showNotice('📡 OFFLINE', '<p>This game is not saved on this device yet. Connect to the internet and try again.</p>');
            return null;
        }

        const big = size >= 32 * MB;
        ui.foot.textContent = big
            ? 'First launch downloads the game once. After that it is saved on this device and starts instantly.'
            : '';
        ui.status.textContent = big ? `Downloading ${cfg.name} disc…` : 'Loading cartridge…';

        let received = 0;
        const t0 = performance.now();
        let lastPaint = 0;
        const paint = (force) => {
            const now = performance.now();
            if (!force && now - lastPaint < 150) return;
            lastPaint = now;
            const secs = (now - t0) / 1000;
            const speed = secs > 0.3 ? received / secs : 0;
            setProgress(size ? received / size : null);
            ui.bytes.textContent = size ? `${fmtMB(received)} / ${fmtMB(size)}` : fmtMB(received);
            ui.eta.textContent = speed > 0 && size
                ? `${(speed / MB).toFixed(1)} MB/s · ${fmtTime((size - received) / speed)}`
                : '';
        };
        const blob = await downloadGame(romUrl, size, (n) => {
            if (n === null) received = 0; else received += n;
            paint(false);
        });
        paint(true);
        ui.eta.textContent = '';

        // Keep it on the device for instant replays — in the background, so PLAY is never delayed.
        (async () => {
            if (!(await hasRoomFor(blob.size))) {
                if (big) ui.foot.textContent = 'Not enough free space to keep this game offline — it will download again next time.';
                return;
            }
            try {
                if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
                await cachePut(rom, { blob, size: blob.size, title, console: consoleKey, savedAt: Date.now() });
                showCachedFoot(blob.size);
            } catch (_) {
                ui.foot.textContent = '';
            }
        })();
        ui.status.textContent = '✅ Ready to play';
        return new File([blob], romFileName);
    }

    // =====================================================================
    // EmulatorJS
    // =====================================================================
    let bios = '';

    // Non-blocking status pill shown while the core boots. PS1 discs (no real BIOS → no boot logo)
    // stay black for 10-20 s before the intro fades in, which otherwise looks like a broken game.
    let bootingTimer = null;
    function showBooting(titleText, subText) {
        const el = $('bootingHint');
        if (!el) return;
        $('bootingTitle').textContent = titleText;
        $('bootingSub').textContent = subText;
        clearTimeout(bootingTimer);
        el.classList.remove('fade');
        el.classList.add('show');
    }
    function hideBooting(afterMs) {
        const el = $('bootingHint');
        if (!el) return;
        clearTimeout(bootingTimer);
        bootingTimer = setTimeout(() => {
            el.classList.add('fade');
            bootingTimer = setTimeout(() => el.classList.remove('show', 'fade'), 700);
        }, afterMs);
    }

    function startEmulator() {
        if (started || !gameFile) return;
        started = true;
        ui.screen.classList.add('hidden');
        showBooting(`Starting ${cfg.name}…`,
            consoleKey === 'ps1' ? 'PlayStation games take 10–20 seconds to show a picture.' : 'Loading the console core…');

        window.EJS_player = '#game';
        window.EJS_core = cfg.core;
        window.EJS_gameName = title;
        window.EJS_gameUrl = gameFile;
        window.EJS_biosUrl = bios;
        window.EJS_pathtodata = '/emulatorjs/data/';
        window.EJS_color = cfg.color;
        window.EJS_backgroundColor = '#06080e';
        window.EJS_language = 'en-US';
        window.EJS_disableAutoLang = false;
        window.EJS_threads = false;
        // The PLAY tap above is the user gesture, so start straight away (no second "Start" tap).
        window.EJS_startOnLoaded = true;
        // Databases ON: the emulator core is cached on the device and in-game saves persist.
        // The game file itself is cached by our own loader above, so EmulatorJS must not store a second copy.
        window.EJS_disableDatabases = false;
        window.EJS_disableLocalStorage = false;
        window.EJS_CacheLimit = 0;

        if (isLegacy) {
            window.EJS_forceLegacyCores = true;
        }

        if (consoleKey === 'ps1') {
            window.EJS_disableCue = true;
            if (bios) {
                const cleanBios = '/' + bios.replace(/^\/+/, '');
                window.EJS_externalFiles = {
                    '/scph5501.bin': cleanBios,
                    '/SCPH5501.BIN': cleanBios,
                    '/scph1001.bin': cleanBios,
                    '/SCPH1001.BIN': cleanBios,
                    '/system/scph5501.bin': cleanBios,
                    '/system/SCPH5501.BIN': cleanBios,
                    '/system/scph1001.bin': cleanBios,
                    '/system/SCPH1001.BIN': cleanBios,
                    '/retroarch/userdata/system/scph5501.bin': cleanBios,
                    '/retroarch/userdata/system/SCPH5501.BIN': cleanBios,
                    '/home/web_user/retroarch/userdata/system/scph5501.bin': cleanBios,
                    '/home/web_user/retroarch/userdata/system/SCPH5501.BIN': cleanBios,
                    '/home/web_user/.config/retroarch/system/scph5501.bin': cleanBios,
                    '/home/web_user/.config/retroarch/system/SCPH5501.BIN': cleanBios
                };
                window.EJS_retroarchOpts = [
                    { name: 'system_directory', default: '/system', isString: true },
                    { name: 'systemfiles_in_content_dir', default: 'true', isString: false },
                    { name: 'video_gpu_screenshot', default: 'false', isString: false },
                    { name: 'audio_latency', default: '128', isString: false },
                    { name: 'video_vsync', default: 'false', isString: false }
                ];
                window.EJS_defaultOptions = {
                    'pcsx_rearmed_bios': 'auto',
                    'pcsx_rearmed_show_bios_bootlogo': 'disabled',
                    'pcsx_rearmed_frameskip': '0',
                    'pcsx_rearmed_dithering': 'disabled'
                };
            }
        }

        // Touch screens (incl. iPads that report a desktop user-agent) get the on-screen pad by default.
        if (lastPointerType === 'touch' || window.matchMedia('(pointer: coarse)').matches) {
            window.EJS_defaultOptions = Object.assign({ 'virtual-gamepad': 'enabled' }, window.EJS_defaultOptions || {});
        }

        // EmulatorJS only shows its on-screen gamepad when its own Start button was touched.
        // We start it for the player, so tell it this is a touch device.
        window.EJS_ready = () => {
            if (window.EJS_emulator && (lastPointerType === 'touch' || window.matchMedia('(pointer: coarse)').matches)) {
                window.EJS_emulator.touch = true;
            }
        };

        window.EJS_onGameStart = () => {
            if (consoleKey === 'ps1') {
                showBooting('💿 Booting disc…', 'The intro starts dark — give it about 15 seconds. Still black after 30 s? Tap 📺 SAFE VIDEO at the top.');
                hideBooting(16000);
            } else {
                hideBooting(0);
            }
            try {
                const emu = window.EJS_emulator;
                const touchUser = lastPointerType === 'touch' || window.matchMedia('(pointer: coarse)').matches;
                const userDisabled = emu && typeof emu.getSettingValue === 'function' && emu.getSettingValue('virtual-gamepad') === 'disabled';
                if (emu && emu.virtualGamepad && touchUser && !userDisabled) {
                    emu.touch = true;
                    emu.virtualGamepad.style.display = '';
                    if (typeof emu.handleResize === 'function') emu.handleResize();
                }
            } catch (_) {}
            const hint = $('batoceraBiosHint');
            if (hint) hint.classList.remove('show');
            unlockAudio();
            try {
                fetch('/api/event', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ event: 'game_start', game_id: title, console: consoleKey }),
                    keepalive: true
                }).catch(() => {});
            } catch (_) {}
            setTimeout(unlockAudio, 2000);
            setTimeout(unlockAudio, 5000);
        };

        const s = document.createElement('script');
        s.src = '/emulatorjs/data/loader.js?v=4.2.3';
        s.onerror = () => showNotice('⚠️ EMULATOR MISSING',
            '<p>Could not load <code>/emulatorjs/data/loader.js</code>. Ensure the emulatorjs directory is intact.</p>');
        document.body.appendChild(s);
    }

    // iOS AudioSession & WebAudio unlocking
    if (window.navigator && window.navigator.audioSession) {
        try { window.navigator.audioSession.type = 'playback'; } catch (_) {}
    }
    function unlockAudio() {
        try {
            if (window.EJS_emulator && window.EJS_emulator.audioContext) {
                const ctx = window.EJS_emulator.audioContext;
                if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume();
            }
        } catch (_) {}
    }
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('touchend', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') unlockAudio();
    });

    // Client log forwarder for mobile WebAssembly diagnostics
    function sendClientLog(type, msg) {
        try {
            fetch('/api/event', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: 'client_error', message: `[${type}] ${String(msg).slice(0, 150)}`, game_id: title, console: consoleKey }),
                keepalive: true
            }).catch(() => {});
        } catch (_) {}
    }
    window.addEventListener('error', (e) => sendClientLog('ERR', e.message || String(e)));
    const origWarn = console.warn;
    const origErr = console.error;
    console.warn = function (...args) {
        origWarn.apply(console, args);
        const str = args.join(' ');
        if (str.includes('pcsx') || str.includes('WebGL') || str.includes('AudioContext') || str.includes('Failed')) sendClientLog('WARN', str);
    };
    console.error = function (...args) {
        origErr.apply(console, args);
        sendClientLog('ERR', args.join(' '));
    };

    async function boot() {
        const biosReady = (async () => {
            if (consoleKey !== 'ps1') return;
            try {
                const res = await fetch('/api/ps1', { cache: 'no-store' });
                if (res.ok) bios = (await res.json()).bios || '';
            } catch (_) {}
            if (!bios && $('batoceraBiosHint')) $('batoceraBiosHint').classList.add('show');
        })();
        // Warm the emulator scripts while the game downloads.
        ['/emulatorjs/data/loader.js?v=4.2.3', '/emulatorjs/data/emulator.min.js?v=4.2.3'].forEach(href => {
            const l = document.createElement('link');
            l.rel = 'prefetch';
            l.href = href;
            document.head.appendChild(l);
        });
        try {
            const file = await prepareGame();
            await biosReady;
            if (file) setReady(file);
        } catch (err) {
            showNotice('⚠️ DOWNLOAD FAILED',
                `<p>Could not download <b>${escapeHtml(title)}</b>.</p><p>${escapeHtml(err && err.message || err)}</p>` +
                '<p>Check your connection and reload to resume.</p>');
        }
    }

    boot();
})();
