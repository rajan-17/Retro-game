// ReplayX Admin Analytics & Dashboard Controller
(function() {
    'use strict';

    let adminToken = localStorage.getItem('replayx_admin_token') || '';
    let autoRefreshTimer = null;

    const el = {
        authModal: document.getElementById('authModal'),
        inputToken: document.getElementById('inputToken'),
        btnUnlock: document.getElementById('btnUnlock'),
        authError: document.getElementById('authError'),
        btnRefresh: document.getElementById('btnRefresh'),
        btnExportCsv: document.getElementById('btnExportCsv'),
        btnLogout: document.getElementById('btnLogout'),
        valViewsToday: document.getElementById('valViewsToday'),
        valViews7d: document.getElementById('valViews7d'),
        valViewsTotal: document.getElementById('valViewsTotal'),
        valPlaysToday: document.getElementById('valPlaysToday'),
        valPlays7d: document.getElementById('valPlays7d'),
        valPlaysTotal: document.getElementById('valPlaysTotal'),
        valUniquesToday: document.getElementById('valUniquesToday'),
        valUniques7d: document.getElementById('valUniques7d'),
        valUniquesTotal: document.getElementById('valUniquesTotal'),
        valRevToday: document.getElementById('valRevToday'),
        valRev30d: document.getElementById('valRev30d'),
        valRevTotal: document.getElementById('valRevTotal'),
        payoutBalance: document.getElementById('payoutBalance'),
        payoutRemaining: document.getElementById('payoutRemaining'),
        payoutPercent: document.getElementById('payoutPercent'),
        payoutProgressBar: document.getElementById('payoutProgressBar'),
        trendSvg: document.getElementById('trendSvg'),
        topGamesTable: document.getElementById('topGamesTable'),
        consoleBreakdown: document.getElementById('consoleBreakdown'),
        recentEventsList: document.getElementById('recentEventsList')
    };

    function init() {
        if (!adminToken) {
            showAuthModal();
        } else {
            fetchStats();
        }

        el.btnUnlock.addEventListener('click', handleLogin);
        el.inputToken.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleLogin();
        });

        el.btnRefresh.addEventListener('click', () => {
            fetchStats(true);
        });

        el.btnExportCsv.addEventListener('click', exportCsv);

        el.btnLogout.addEventListener('click', () => {
            localStorage.removeItem('replayx_admin_token');
            adminToken = '';
            showAuthModal();
        });

        // Auto refresh every 30s
        autoRefreshTimer = setInterval(() => {
            if (adminToken && (!el.authModal || el.authModal.style.display === 'none')) {
                fetchStats(false);
            }
        }, 30000);
    }

    function showAuthModal() {
        el.authModal.style.display = 'flex';
        el.authError.style.display = 'none';
        el.inputToken.value = '';
        el.inputToken.focus();
    }

    async function handleLogin() {
        const val = el.inputToken.value.trim();
        if (!val) return;
        el.btnUnlock.disabled = true;
        el.btnUnlock.textContent = 'Verifying...';

        try {
            const res = await fetch('/api/analytics', {
                headers: { 'Authorization': 'Bearer ' + val }
            });
            if (res.ok) {
                adminToken = val;
                localStorage.setItem('replayx_admin_token', val);
                el.authModal.style.display = 'none';
                const data = await res.json();
                renderDashboard(data);
            } else {
                el.authError.style.display = 'block';
            }
        } catch (err) {
            el.authError.style.display = 'block';
        } finally {
            el.btnUnlock.disabled = false;
            el.btnUnlock.textContent = 'Authenticate';
        }
    }

    async function fetchStats(userTriggered = false) {
        if (!adminToken) return;
        if (userTriggered) el.btnRefresh.textContent = '⏳ Loading...';
        try {
            const res = await fetch('/api/analytics', {
                headers: { 'Authorization': 'Bearer ' + adminToken }
            });
            if (res.status === 401) {
                showAuthModal();
                return;
            }
            if (res.ok) {
                const data = await res.json();
                renderDashboard(data);
            }
        } catch (err) {
            console.error('Failed to load analytics:', err);
        } finally {
            if (userTriggered) el.btnRefresh.textContent = '🔄 Refresh';
        }
    }

    function renderDashboard(data) {
        const s = data.summary || {};
        el.valViewsToday.textContent = (s.views_today || 0).toLocaleString();
        el.valViews7d.textContent = (s.views_7d || 0).toLocaleString();
        el.valViewsTotal.textContent = (s.total_views || 0).toLocaleString();

        el.valPlaysToday.textContent = (s.plays_today || 0).toLocaleString();
        el.valPlays7d.textContent = (s.plays_7d || 0).toLocaleString();
        el.valPlaysTotal.textContent = (s.total_plays || 0).toLocaleString();

        el.valUniquesToday.textContent = (s.uniques_today || 0).toLocaleString();
        el.valUniques7d.textContent = (s.uniques_7d || 0).toLocaleString();
        el.valUniquesTotal.textContent = (s.uniques_all || 0).toLocaleString();

        el.valRevToday.textContent = '$' + (s.est_rev_today || 0).toFixed(2);
        el.valRev30d.textContent = '$' + (s.est_rev_30d || 0).toFixed(2);
        el.valRevTotal.textContent = '$' + (s.est_rev_total || 0).toFixed(2);

        // Google AdSense Payout Threshold Progress
        const totalRev = s.est_rev_total || 0;
        const threshold = 100.00;
        const pct = Math.min(100, Math.max(0, (totalRev / threshold) * 100));
        const rem = Math.max(0, threshold - totalRev);

        if (el.payoutBalance) el.payoutBalance.textContent = '$' + totalRev.toFixed(2) + ' / $' + threshold.toFixed(2);
        if (el.payoutRemaining) el.payoutRemaining.textContent = '$' + rem.toFixed(2) + ' needed for bank deposit';
        if (el.payoutPercent) el.payoutPercent.textContent = pct.toFixed(1) + '%';
        if (el.payoutProgressBar) el.payoutProgressBar.style.width = Math.max(0.5, pct) + '%';

        renderTrendChart(data.daily_stats || []);
        renderTopGames(data.top_games || []);
        renderConsoleBreakdown(data.console_stats || []);
        renderRecentActivity(data.recent_events || []);
    }

    function renderTrendChart(days) {
        if (!days.length) return;
        const maxVal = Math.max(10, ...days.map(d => Math.max(d.views || 0, d.plays || 0)));
        const w = 800;
        const h = 200;
        const padX = 40;
        const padY = 25;
        const chartW = w - padX * 2;
        const chartH = h - padY * 2;

        const stepX = chartW / (days.length - 1 || 1);

        const viewsPts = days.map((d, i) => {
            const x = padX + i * stepX;
            const y = padY + chartH - ((d.views || 0) / maxVal) * chartH;
            return { x, y, val: d.views, date: d.date };
        });

        const playsPts = days.map((d, i) => {
            const x = padX + i * stepX;
            const y = padY + chartH - ((d.plays || 0) / maxVal) * chartH;
            return { x, y, val: d.plays, date: d.date };
        });

        const vPath = viewsPts.reduce((acc, p, i) => acc + (i === 0 ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`), '');
        const pPath = playsPts.reduce((acc, p, i) => acc + (i === 0 ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`), '');

        // Generate SVG markup
        let svg = `
            <!-- Grid Lines -->
            <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="#1e293b" stroke-dasharray="4"/>
            <line x1="${padX}" y1="${padY + chartH / 2}" x2="${w - padX}" y2="${padY + chartH / 2}" stroke="#1e293b" stroke-dasharray="4"/>
            <line x1="${padX}" y1="${padY + chartH}" x2="${w - padX}" y2="${padY + chartH}" stroke="#334155"/>

            <!-- Trend Lines -->
            <path d="${vPath}" fill="none" stroke="#3b82f6" stroke-width="3" stroke-linecap="round"/>
            <path d="${pPath}" fill="none" stroke="#8b5cf6" stroke-width="3" stroke-linecap="round"/>
        `;

        // Points
        viewsPts.forEach(p => {
            svg += `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#3b82f6"><title>${p.date}: ${p.val} visits</title></circle>`;
        });
        playsPts.forEach(p => {
            svg += `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#8b5cf6"><title>${p.date}: ${p.val} plays</title></circle>`;
        });

        // Date labels (every 2-3 days)
        days.forEach((d, i) => {
            if (i % 2 === 0 || i === days.length - 1) {
                const x = padX + i * stepX;
                const shortDate = d.date.slice(5);
                svg += `<text x="${x}" y="${h - 5}" font-size="10" fill="#64748b" text-anchor="middle">${shortDate}</text>`;
            }
        });

        el.trendSvg.innerHTML = svg;
    }

    function renderTopGames(games) {
        if (!games.length) {
            el.topGamesTable.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-dim);">No game data logged yet</td></tr>';
            return;
        }
        let html = '';
        games.forEach((g, idx) => {
            const badgeClass = 'badge-' + (g.console || 'other').toLowerCase();
            const coverSrc = g.cover ? '/' + g.cover : 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 40 40%27%3E%3Crect width=%2740%27 height=%2740%27 fill=%27%231e293b%27/%3E%3Ctext x=%2720%27 y=%2725%27 font-size=%2718%27 text-anchor=%27middle%27%3E%F0%9F%8E%AE%3C/text%3E%3C/svg%3E';
            html += `
                <tr>
                    <td style="color: var(--text-dim); font-weight: bold;">${idx + 1}</td>
                    <td>
                        <div class="game-row">
                            <img src="${coverSrc}" class="game-thumb" alt="${g.title}" onerror="this.src='/icons/icon-192.png'">
                            <span style="font-weight: 600;">${g.title}</span>
                        </div>
                    </td>
                    <td><span class="badge ${badgeClass}">${g.console}</span></td>
                    <td style="text-align: right; font-weight: 700; color: #38bdf8;">${g.plays.toLocaleString()}</td>
                </tr>
            `;
        });
        el.topGamesTable.innerHTML = html;
    }

    function renderConsoleBreakdown(consoles) {
        if (!consoles.length) {
            el.consoleBreakdown.innerHTML = '<div style="color: var(--text-dim); font-size: 12px;">No console data logged yet</div>';
            return;
        }
        const total = consoles.reduce((acc, c) => acc + c.plays, 0) || 1;
        let html = '';
        consoles.slice(0, 8).forEach(c => {
            const pct = Math.round((c.plays / total) * 100);
            html += `
                <div class="bar-container">
                    <div class="bar-label">
                        <span style="text-transform: uppercase; font-weight: 600;">${c.console}</span>
                        <span>${c.plays.toLocaleString()} (${pct}%)</span>
                    </div>
                    <div class="bar-bg">
                        <div class="bar-fill" style="width: ${pct}%;"></div>
                    </div>
                </div>
            `;
        });
        el.consoleBreakdown.innerHTML = html;
    }

    function renderRecentActivity(events) {
        if (!events.length) {
            el.recentEventsList.innerHTML = '<div>No recent activity logged.</div>';
            return;
        }
        let html = '';
        events.forEach(e => {
            const action = e.event === 'game_start' ? '🎮 Played' : '👀 Viewed';
            const detail = e.game_id || e.event;
            const time = e.ts.slice(11, 19);
            html += `
                <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.03);">
                    <span>${action} <strong>${detail}</strong></span>
                    <span style="color: #64748b;">${time}</span>
                </div>
            `;
        });
        el.recentEventsList.innerHTML = html;
    }

    function exportCsv() {
        if (!adminToken) return;
        window.location.href = '/api/analytics/export?token=' + encodeURIComponent(adminToken);
    }

    document.addEventListener('DOMContentLoaded', init);
})();
