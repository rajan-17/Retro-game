// Backward-compatibility shim for ps1.js -> batocera.js
(function() {
    const s = document.createElement('script');
    s.src = 'js/batocera.js';
    document.head.appendChild(s);
})();