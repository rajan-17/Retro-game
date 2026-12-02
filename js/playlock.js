// Nexus in-game helpers shared by player.html and batocera.html:
//  - Mobile screen LOCK: hides every non-game button so stray touches can't exit,
//    reset or open menus. Unlock by pressing and holding the lock pill.
//  - Screen wake lock while playing (the phone won't dim mid-game).
//  - Fullscreen + close requests forwarded to the arcade's cinema frame.
(function () {
    'use strict';

    const embedded = window.parent !== window;
    const HOLD_MS = 700;
    let locked = false;

    function post(msg) {
        if (!embedded) return;
        try { window.parent.postMessage(msg, window.location.origin); } catch (_) {}
    }

    // ---------- Wake lock ----------
    let wakeLock = null;
    async function keepAwake() {
        if (wakeLock || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
        try {
            wakeLock = await navigator.wakeLock.request('screen');
            wakeLock.addEventListener('release', () => { wakeLock = null; });
        } catch (_) {}
    }
    document.addEventListener('visibilitychange', keepAwake);
    window.addEventListener('pointerdown', keepAwake, { passive: true });
    keepAwake();

    // ---------- Toast ----------
    let toastEl = null;
    let toastTimer = null;
    function toast(text) {
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.className = 'nexus-toast';
            document.body.appendChild(toastEl);
        }
        toastEl.textContent = text;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
    }

    // ---------- Fullscreen ----------
    function fullscreenElement() {
        return document.fullscreenElement || document.webkitFullscreenElement || null;
    }
    function toggleFullscreen() {
        if (embedded) { post({ type: 'nexus-fullscreen' }); return; }
        const root = document.documentElement;
        if (fullscreenElement()) {
            (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
        } else if (root.requestFullscreen) {
            root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
        } else if (root.webkitRequestFullscreen) {
            root.webkitRequestFullscreen();
        }
    }

    // ---------- Lock ----------
    const unlockPill = document.createElement('button');
    unlockPill.type = 'button';
    unlockPill.className = 'nexus-unlock-pill';
    unlockPill.setAttribute('aria-label', 'Screen locked. Press and hold to unlock');
    unlockPill.innerHTML = '<span class="nexus-unlock-fill"></span><span class="nexus-unlock-text">🔒 HOLD TO UNLOCK</span>';

    function setLocked(on) {
        locked = !!on;
        document.documentElement.classList.toggle('is-locked', locked);
        post({ type: 'nexus-lock', locked });
        try {
            if (locked && screen.orientation && screen.orientation.lock) {
                screen.orientation.lock(screen.orientation.type).catch(() => {});
            } else if (!locked && screen.orientation && screen.orientation.unlock) {
                screen.orientation.unlock();
            }
        } catch (_) {}
        if (navigator.vibrate) { try { navigator.vibrate(locked ? [12, 40, 12] : 20); } catch (_) {} }
        toast(locked ? '🔒 LOCKED — only game controls work' : '🔓 UNLOCKED');
        document.querySelectorAll('.nexus-lock-btn').forEach(b => b.setAttribute('aria-pressed', String(locked)));
        window.dispatchEvent(new CustomEvent('nexus-lock', { detail: { locked } }));
    }

    let holdTimer = null;
    const startHold = (e) => {
        e.preventDefault();
        unlockPill.classList.add('holding');
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => { unlockPill.classList.remove('holding'); setLocked(false); }, HOLD_MS);
    };
    const cancelHold = () => {
        clearTimeout(holdTimer);
        unlockPill.classList.remove('holding');
    };
    unlockPill.addEventListener('pointerdown', startHold);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => unlockPill.addEventListener(ev, cancelHold));
    unlockPill.addEventListener('contextmenu', e => e.preventDefault());
    unlockPill.addEventListener('click', () => { if (locked) toast('Press and HOLD to unlock'); });

    // While locked: no long-press menus, no pinch zoom, no accidental text selection.
    document.addEventListener('contextmenu', e => { if (locked) e.preventDefault(); });
    document.addEventListener('gesturestart', e => { if (locked) e.preventDefault(); });
    document.addEventListener('dblclick', e => { if (locked) e.preventDefault(); });

    function makeButton(className, html, label, onClick) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = className;
        b.innerHTML = html;
        b.setAttribute('aria-label', label);
        b.title = label;
        b.addEventListener('click', onClick);
        return b;
    }

    window.NexusPlayLock = {
        embedded,
        isLocked: () => locked,
        setLocked,
        toast,
        toggleFullscreen,
        // Insert the lock (+ standalone fullscreen) buttons into a page's own toolbar.
        mount(container, { buttonClass = '', fullscreenKey = true } = {}) {
            if (container) {
                container.appendChild(makeButton(`nexus-lock-btn ${buttonClass}`, '🔒 LOCK', 'Lock screen controls', () => setLocked(true)));
                if (!embedded) {
                    container.appendChild(makeButton(`nexus-fs-btn ${buttonClass}`, '⛶', 'Fullscreen (F)', toggleFullscreen));
                }
            }
            document.body.appendChild(unlockPill);
            if (fullscreenKey) {
                window.addEventListener('keydown', (e) => {
                    if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
                        const t = e.target;
                        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
                        toggleFullscreen();
                    }
                });
            }
        },
        close() { post({ type: 'nexus-close' }); }
    };

    // The arcade frame can ask us to unlock (e.g. when the game is closed).
    window.addEventListener('message', (e) => {
        if (e.origin !== window.location.origin || !e.data) return;
        if (e.data.type === 'nexus-unlock' && locked) setLocked(false);
    });
})();
