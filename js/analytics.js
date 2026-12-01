// ReplayX Production Analytics, SEO & Monetization Engine
(function() {
    'use strict';

    // PRODUCTION GOOGLE CREDENTIALS
    const GOOGLE_ANALYTICS_ID = 'G-FT7DYXPC7M';
    const GOOGLE_ADSENSE_ID   = 'ca-pub-1669896747253545';

    // 1. JSON-LD Structured Data Injection for Google Rich Results
    function injectStructuredData() {
        if (document.querySelector('script[type="application/ld+json"]')) return;
        const schema = {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": "ReplayX Retro Arcade",
            "url": "https://replayx.duckdns.org",
            "description": "Play 315+ classic retro video games instantly in your browser at 60 FPS. Free, zero installs.",
            "applicationCategory": "GameApplication",
            "operatingSystem": "All Web Browsers",
            "offers": {
                "@type": "Offer",
                "price": "0",
                "priceCurrency": "USD"
            },
            "aggregateRating": {
                "@type": "AggregateRating",
                "ratingValue": "4.9",
                "ratingCount": "240"
            }
        };
        const s = document.createElement('script');
        s.type = 'application/ld+json';
        s.textContent = JSON.stringify(schema);
        document.head.appendChild(s);
    }

    // 2. Google Analytics 4 Initializer
    function initGoogleAnalytics() {
        if (!GOOGLE_ANALYTICS_ID || GOOGLE_ANALYTICS_ID === 'YOUR_GA_ID') return;
        const s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GOOGLE_ANALYTICS_ID;
        document.head.appendChild(s);

        window.dataLayer = window.dataLayer || [];
        function gtag(){ window.dataLayer.push(arguments); }
        window.gtag = gtag;
        gtag('js', new Date());
        gtag('config', GOOGLE_ANALYTICS_ID);
    }

    // 3. Google AdSense Initializer
    function initGoogleAdSense() {
        renderAdSlot();
        if (!GOOGLE_ADSENSE_ID || GOOGLE_ADSENSE_ID === 'YOUR_ADSENSE_ID') return;
        if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
            const s = document.createElement('script');
            s.async = true;
            s.crossOrigin = 'anonymous';
            s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + GOOGLE_ADSENSE_ID;
            document.head.appendChild(s);
        }
    }

    // Render non-intrusive ad banner slot (Option A)
    function renderAdSlot() {
        const targetContainer = document.querySelector('.nexus-container') || document.body;
        if (!targetContainer || document.getElementById('replayxBottomAd')) return;

        const adWrapper = document.createElement('div');
        adWrapper.id = 'replayxBottomAd';
        adWrapper.style.cssText = 'text-align: center; margin: 30px auto; padding: 15px; max-width: 728px; background: rgba(16, 24, 40, 0.6); border: 1px dashed rgba(59, 130, 246, 0.3); border-radius: 8px; color: #94a3b8; font-family: monospace; font-size: 11px;';
        
        if (GOOGLE_ADSENSE_ID && GOOGLE_ADSENSE_ID !== 'YOUR_ADSENSE_ID') {
            adWrapper.innerHTML = `
                <div style="margin-bottom: 8px; font-weight: bold; color: #38bdf8;">📢 SPONSOR / ADVERTISEMENT</div>
                <ins class="adsbygoogle"
                     style="display:inline-block;width:728px;height:90px"
                     data-ad-client="${GOOGLE_ADSENSE_ID}"
                     data-ad-format="auto"
                     data-full-width-responsive="true"></ins>
            `;
            targetContainer.appendChild(adWrapper);
            try {
                (window.adsbygoogle = window.adsbygoogle || []).push({});
            } catch (_) {}
        } else {
            adWrapper.innerHTML = `
                <div style="margin-bottom: 8px; font-weight: bold; color: #38bdf8;">📢 SPONSOR / ADVERTISEMENT</div>
                <div style="height: 90px; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.3); border-radius: 4px; border: 1px solid rgba(255,255,255,0.05);">
                    <span>Ad Space (728x90 Banner) • ReplayX Free Arcade Monetization</span>
                </div>
            `;
            targetContainer.appendChild(adWrapper);
        }
    }

    // 4. Server-Side Analytics Logger
    function logEvent(event, data = {}) {
        try {
            const payload = {
                event: event,
                game_id: data.game_id || '',
                console: data.console || '',
                duration: data.duration || 0
            };
            fetch('/api/event', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                keepalive: true
            }).catch(() => {});
        } catch (_) {}

        // Forward to Google Analytics if configured
        if (window.gtag) {
            window.gtag('event', event, data);
        }
    }

    // Track initial page view
    logEvent('page_view', { page: window.location.pathname });

    // 5. Interstitial Pre-Roll Modal (Option A)
    window.ReplayXAds = {
        showInterstitial: function(gameTitle, onComplete) {
            const modal = document.createElement('div');
            modal.id = 'replayxInterstitialModal';
            modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.92); z-index: 99999; display: flex; align-items: center; justify-content: center; flex-direction: column; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace; color: #fff; text-align: center; padding: 20px;';
            
            let countdown = 3;
            modal.innerHTML = `
                <div style="max-width: 500px; width: 100%; background: #0f172a; border: 1px solid #3b82f6; border-radius: 12px; padding: 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
                    <div style="font-size: 13px; color: #38bdf8; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px;">🎮 LOADING GAME</div>
                    <h2 style="margin: 0 0 16px 0; font-size: 20px;">${gameTitle}</h2>
                    <div style="height: 120px; background: rgba(0,0,0,0.4); border: 1px dashed rgba(255,255,255,0.1); border-radius: 8px; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; font-size: 12px; color: #64748b;">
                        <span>📢 Pre-Roll Advertisement Slot</span>
                    </div>
                    <button id="btnSkipAd" style="background: #3b82f6; border: none; color: #fff; padding: 10px 24px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 14px;">
                        Starting in ${countdown}s...
                    </button>
                </div>
            `;
            document.body.appendChild(modal);

            const skipBtn = modal.querySelector('#btnSkipAd');
            const timer = setInterval(() => {
                countdown--;
                if (countdown > 0) {
                    skipBtn.textContent = `Starting in ${countdown}s...`;
                } else {
                    clearInterval(timer);
                    skipBtn.textContent = '▶ PLAY NOW';
                    skipBtn.style.background = '#10b981';
                }
            }, 1000);

            function closeAd() {
                clearInterval(timer);
                if (modal.parentNode) modal.parentNode.removeChild(modal);
                if (typeof onComplete === 'function') onComplete();
            }

            skipBtn.addEventListener('click', closeAd);

            // Auto-advance after 3.5 seconds
            setTimeout(() => {
                closeAd();
            }, 3500);
        },

        logGamePlay: function(gameId, consoleName) {
            logEvent('game_start', { game_id: gameId, console: consoleName });
        }
    };

    // Initialize all modules when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            injectStructuredData();
            initGoogleAnalytics();
            initGoogleAdSense();
        });
    } else {
        injectStructuredData();
        initGoogleAnalytics();
        initGoogleAdSense();
    }
})();
