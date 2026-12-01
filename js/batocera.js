// Batocera Multi-System Player for Nexus Retro Arcade
// Powered by vendored WebAssembly cores via EmulatorJS (60 FPS)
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

    document.title = `${title} • ${cfg.name} • Nexus Retro Arcade`;
    const headerTitle = document.getElementById('headerTitle');
    if (headerTitle) headerTitle.textContent = title;
    const headerSystem = document.getElementById('headerSystem');
    if (headerSystem) {
        headerSystem.textContent = `${cfg.name} • 60 FPS`;
        headerSystem.style.color = cfg.color;
        headerSystem.style.borderColor = cfg.color;
    }

    const toggleBtn = document.getElementById('toggleVideoMode');
    if (toggleBtn) {
        const isLegacy = params.get('legacy') === '1' || params.get('core') === 'legacy';
        toggleBtn.textContent = isLegacy ? '⚡ GL2 VIDEO' : '📺 SAFE VIDEO';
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
            window.location.href = u.toString();
        });
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function showNotice(heading, html) {
        const titleEl = document.getElementById('batoceraNoticeTitle');
        const bodyEl = document.getElementById('batoceraNoticeBody');
        const boxEl = document.getElementById('batoceraNotice');
        if (titleEl) titleEl.textContent = heading;
        if (bodyEl) bodyEl.innerHTML = html;
        if (boxEl) boxEl.classList.add('show');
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

    async function boot() {
        try {
            const check = await fetch(romUrl, { method: 'HEAD' });
            if (!check.ok) {
                showNotice(`🎮 INSERT ${cfg.name.toUpperCase()} CARTRIDGE`,
                    `<p><b>${escapeHtml(title)}</b> is not present on disk yet.</p>` +
                    `<p>Place your <code>${cfg.name}</code> ROM into:</p>` +
                    `<p><code>${escapeHtml(rom)}</code></p>` +
                    `<p>Supported formats: <code>${cfg.exts}</code>. The arcade will detect it automatically.</p>`);
                return;
            }
        } catch (_) {}

        let bios = '';
        if (consoleKey === 'ps1') {
            try {
                const res = await fetch('/api/ps1', { cache: 'no-store' });
                if (res.ok) bios = (await res.json()).bios || '';
            } catch (_) {}
            const biosHint = document.getElementById('batoceraBiosHint');
            if (biosHint && !bios) biosHint.classList.add('show');
        }

        window.EJS_player = '#game';
        window.EJS_core = cfg.core;
        window.EJS_gameName = title;
        window.EJS_gameUrl = romUrl;
        window.EJS_biosUrl = bios;
        window.EJS_pathtodata = '/emulatorjs/data/';
        window.EJS_color = cfg.color;
        window.EJS_backgroundColor = '#06080e';
        window.EJS_language = 'en-US';
        window.EJS_disableAutoLang = false;
        window.EJS_threads = false;
        window.EJS_startOnLoaded = false;
        window.EJS_disableDatabases = true;
        window.EJS_disableLocalStorage = true;
        window.EJS_CacheLimit = 0;

        if (params.get('legacy') === '1' || params.get('core') === 'legacy') {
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

        // iOS AudioSession & WebAudio unlocking
        if (window.navigator && window.navigator.audioSession) {
            try { window.navigator.audioSession.type = 'playback'; } catch (_) {}
        }

        function unlockAudio() {
            try {
                if (window.EJS_emulator && window.EJS_emulator.audioContext) {
                    const ctx = window.EJS_emulator.audioContext;
                    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
                        ctx.resume();
                    }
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
                    body: JSON.stringify({
                        event: 'client_error',
                        message: `[${type}] ${String(msg).slice(0, 150)}`,
                        game_id: title,
                        console: consoleKey
                    }),
                    keepalive: true
                }).catch(() => {});
            } catch (_) {}
        }

        window.addEventListener('error', (e) => {
            sendClientLog('ERR', e.message || String(e));
        });

        const origWarn = console.warn;
        const origErr = console.error;
        console.warn = function (...args) {
            origWarn.apply(console, args);
            const str = args.join(' ');
            if (str.includes('pcsx') || str.includes('WebGL') || str.includes('AudioContext') || str.includes('Failed')) {
                sendClientLog('WARN', str);
            }
        };
        console.error = function (...args) {
            origErr.apply(console, args);
            sendClientLog('ERR', args.join(' '));
        };

        window.EJS_onGameStart = () => {
            const hint = document.getElementById('batoceraBiosHint');
            if (hint) hint.classList.remove('show');
            unlockAudio();
            try {
                fetch('/api/event', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        event: 'game_start',
                        game_id: title,
                        console: consoleKey
                    }),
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

    boot();
})();
