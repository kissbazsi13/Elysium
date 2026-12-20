// Logó töltőképernyő: kirajzolódik a két keresztvonal, megjelenik a négy ujjlenyomat-negyed,
// majd az ELYSIUM felirat és a szlogen; végül a logó a fejlécbe repül.
// A .loader-overlay után, a body elején töltődik be, hogy rögtön indulhasson.
// A negyedek a valódi töltés ütemében jelennek meg: betűtípusok, a logó képei és a hero
// videó/kép betöltése, alsó (lassú kúszás) és felső határral, és pár mp után mindenképp továbblép.
(function () {
    // --- Háttérbeli előtöltés (a főoldali loader lefutása után indul, hogy a főoldalt ne lassítsa) ---
    function warmupOtherPages(excludeSrcs) {
        try {
            if (sessionStorage.getItem('ely_warmed') === '1') return;
            sessionStorage.setItem('ely_warmed', '1');
        } catch (e) {}

        var pagesAndAssets = [
            'management.html',
            'festival.html',
            'contact.html',
            'hazirend.html',
            'adatkezeles.html',
            'alvkard.html',
            'h9x.html',
            'miguel.html',
            'satellite84.html',
            'pekker.html',
            'riasss.html',
            'management.css?v=29',
            'management.js?v=23',
            'festival.css?v=13',
            'festival.js?v=15',
            'contact.css?v=19',
            'contact.js?v=17'
        ];

        pagesAndAssets.forEach(function (href) {
            var link = document.createElement('link');
            link.rel = 'prefetch';
            link.href = href;
            document.head.appendChild(link);
        });

        // Ha a felhasználó nincs adatforgalom-csökkentő módban, sorban előtöltjük a többi hero videót is
        var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (conn && conn.saveData) return;

        var currentSrcs = excludeSrcs || [];
        var allVideos = [
            'assets/ALVKARD-16_9-5.mp4',
            'assets/E78_aftermovie_16_9.mp4',
            'assets/Elysium-intro-1080p.mp4',
            'assets/5-1080p.mp4'
        ].filter(function (src) {
            return currentSrcs.indexOf(src) === -1;
        });

        function preloadNextVideo(idx) {
            if (idx >= allVideos.length || !window.fetch) return;
            fetch(allVideos[idx], { credentials: 'same-origin' })
                .then(function (res) { return res.blob(); })
                .then(function () { preloadNextVideo(idx + 1); })
                .catch(function () { preloadNextVideo(idx + 1); });
        }

        setTimeout(function () {
            preloadNextVideo(0);
        }, 800);
    }

    var overlay = document.querySelector('.loader-overlay');
    var path = (window.location.pathname || '').toLowerCase();
    var isMainPage = (overlay && overlay.hasAttribute('data-main-loader')) ||
        path === '' || path === '/' || /(^|\/)index\.html?$/.test(path);

    // Csak a főoldalon (index.html) fusson a töltőképernyő; minden aloldalon azonnal indul az oldal
    if (!overlay || !isMainPage) {
        if (overlay) overlay.remove();
        window.addEventListener('load', function () {
            setTimeout(function () { warmupOtherPages([]); }, 1000);
        }, { once: true });
        return;
    }

    var html = document.documentElement;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
        overlay.remove();
        warmupOtherPages([]);
        return;
    }

    // Egy munkameneten belül a második betöltéstől rövidebb a szkennelés
    var quick = false;
    try { quick = sessionStorage.getItem('ely_ld') === '1'; } catch (e) {}

    html.classList.add('is-loading');

    // --- A hero videók azonnal induljanak és folyamatosan puffereljenek a töltő alatt is ---
    var heroVideos = [];
    function holdVideo(v) {
        if (heroVideos.indexOf(v) !== -1) return;
        heroVideos.push(v);
        v.muted = true;
        v.defaultMuted = true;
        v.playsInline = true;
        v.preload = 'auto';
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
    }
    function findVideos(node) {
        if (node.matches && node.matches('.hero-section video')) holdVideo(node);
        if (node.querySelectorAll) Array.prototype.forEach.call(node.querySelectorAll('.hero-section video'), holdVideo);
    }
    var videoWatch = new MutationObserver(function (records) {
        records.forEach(function (r) {
            Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) findVideos(n); });
        });
    });
    videoWatch.observe(html, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', function () {
        findVideos(document);
        videoWatch.disconnect();
    });
    function startVideos() {
        heroVideos.forEach(function (v) {
            var playing = v.play();
            if (playing && playing.catch) playing.catch(function () {});
        });
    }

    // --- Jelenet felépítése ---
    var FP = 'assets/logo-finger.png';
    var stage = document.createElement('div');
    stage.className = 'ld-stage';
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML =
        '<div class="ld-fp">' +
            '<img class="ld-full" src="' + FP + '" alt="">' +
            '<img class="ld-q tl" src="' + FP + '" alt="">' +
            '<img class="ld-q tr" src="' + FP + '" alt="">' +
            '<img class="ld-q br" src="' + FP + '" alt="">' +
            '<img class="ld-q bl" src="' + FP + '" alt="">' +
            '<span class="ld-line t"></span><span class="ld-line b"></span>' +
            '<span class="ld-line r"></span><span class="ld-line l"></span>' +
        '</div>' +
        '<div class="ld-word"><div class="ld-wipe"><div class="ld-wipe-in"><img src="assets/logo.png" alt=""></div></div></div>' +
        '<div class="ld-slogan"><b>“</b>IT’S ALL LOVE<b>”</b></div>';
    overlay.appendChild(stage);

    var fp = stage.querySelector('.ld-fp');
    var word = stage.querySelector('.ld-word');
    var quads = stage.querySelectorAll('.ld-q'); // sorrend: bal fent, jobb fent, jobb lent, bal lent

    // --- Görgetés tiltása a töltés alatt (overflow:hidden nélkül, hogy ne ugorjon a szélesség) ---
    var scrollKeys = { 32: 1, 33: 1, 34: 1, 35: 1, 36: 1, 37: 1, 38: 1, 39: 1, 40: 1 };
    function blockScroll(e) { e.preventDefault(); }
    function blockKeys(e) { if (scrollKeys[e.keyCode]) e.preventDefault(); }
    window.addEventListener('wheel', blockScroll, { passive: false });
    window.addEventListener('touchmove', blockScroll, { passive: false });
    window.addEventListener('keydown', blockKeys);
    function releaseScroll() {
        window.removeEventListener('wheel', blockScroll);
        window.removeEventListener('touchmove', blockScroll);
        window.removeEventListener('keydown', blockKeys);
    }

    // --- Valódi töltési kapuk ---
    function decodeImg(img) {
        if (!img) return Promise.resolve();
        if (img.decode) return img.decode().catch(function () {});
        return new Promise(function (res) {
            if (img.complete) return res();
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
        });
    }
    function heroMedia() {
        return new Promise(function (res) {
            function go() {
                var m = document.querySelector('.hero-section video, .hero-section img.hero-bg-img');
                if (!m) return res();
                if (m.tagName === 'VIDEO') {
                    if (m.readyState >= 2) return res();
                    m.addEventListener('loadeddata', res, { once: true });
                    m.addEventListener('error', res, { once: true });
                    // iPhone-on lejátszás nélkül nem tölt előre: ott ne várjunk rá sokáig
                    setTimeout(res, 1500);
                } else {
                    decodeImg(m).then(res, res);
                }
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
            else go();
        });
    }
    var gates = [
        document.fonts ? document.fonts.ready : Promise.resolve(),
        decodeImg(stage.querySelector('.ld-full')),
        decodeImg(word.querySelector('img')),
        heroMedia()
    ];
    var passed = 0;
    gates.forEach(function (g) { g.then(function () { passed++; }, function () { passed++; }); });

    var CREEP = quick ? 800 : 1500;         // ennyi idő alatt kúszna fel az alsó határ (0,94-ig)
    var CEIL_START = quick ? 150 : 250;     // ennyi ideig nem indul a felső határ
    var CEIL_LEN = quick ? 550 : 850;       // a felső határ ennyi idő alatt ér 1-re
    var RELEASE = quick ? 3000 : 4500;      // ennyi után mindenképp kész
    var LINES = quick ? 450 : 600;          // a negyedek csak a vonalak kirajzolódása közben indulnak
    var QGAP = quick ? 130 : 200;           // ennyi idő telik el két negyed között
    var QFADE = quick ? 400 : 500;          // az utolsó negyed ennyi idő alatt áll be
    var HOLD = quick ? 1150 : 1400;         // a felirat és a szlogen beúszása + egy kis nyugalom
    var FLIGHT = 1100;

    var t0 = performance.now();
    var last = t0;
    var p = 0;
    var shownQ = 0;
    var lastQAt = 0;
    var done = false;

    function tick(now) {
        var el = now - t0;
        var dt = Math.min(64, now - last);
        last = now;
        var gate = passed / gates.length;
        var floor = Math.min(0.94, el / CREEP);
        var ceil = Math.max(0, Math.min(1, (el - CEIL_START) / CEIL_LEN));
        var target = el >= RELEASE ? 1 : Math.min(ceil, Math.max(floor, gate));
        p += (target - p) * (1 - Math.pow(1 - 0.12, dt / 16.67));
        if (target === 1 && p > 0.996) p = 1;
        // a négy negyed egyenletes ütemben jelenik meg; a valódi betöltésre csak utánuk,
        // az ELYSIUM felirat előtt várunk (különben az utolsó negyed lemaradna a többitől)
        if (shownQ < 4 && el >= LINES + shownQ * QGAP) {
            quads[shownQ].classList.add('on');
            shownQ++;
            lastQAt = el;
        }
        if (shownQ === 4 && el - lastQAt >= QFADE && p === 1) return identified();
        requestAnimationFrame(tick);
    }

    function identified() {
        if (done) return;
        done = true;
        try { sessionStorage.setItem('ely_ld', '1'); } catch (e) {}
        html.classList.add('ld-done');
        setTimeout(exit, HOLD);
    }

    // A töltő példányai pontosan a fejléc logóinak helyére repülnek
    function flyTo(el, target) {
        if (!target || !el.animate) return;
        var a = el.getBoundingClientRect();
        var b = target.getBoundingClientRect();
        if (!a.width || !b.width) return;
        var s = b.width / a.width;
        el.animate([
            { transform: 'translate3d(0,0,0) scale(1)' },
            { transform: 'translate3d(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px,0) scale(' + s + ')' }
        ], { duration: FLIGHT, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
    }

    function exit() {
        overlay.classList.add('is-out');
        startVideos(); // a blokkok felcsúszásával együtt indul, így az elejétől látszik
        flyTo(fp, document.querySelector('#fixed-header .fp-image'));
        // Landoláskor előbb a valódi fejléc ikonja jelenik meg, egy képkockával később tűnik el a töltő
        setTimeout(function () {
            html.classList.remove('is-loading');
            releaseScroll();
            requestAnimationFrame(function () {
                requestAnimationFrame(function () {
                    setTimeout(function () {
                        overlay.remove();
                        html.classList.remove('ld-on', 'ld-done');
                        var currentSrcs = heroVideos.map(function (v) { return v.getAttribute('src') || ''; });
                        warmupOtherPages(currentSrcs);
                    }, 260);
                });
            });
        }, FLIGHT + 20);
    }

    // A kezdőállapot előbb kirajzolódik, utána indulnak az átmenetek
    requestAnimationFrame(function () {
        requestAnimationFrame(function () {
            html.classList.add('ld-on');
            requestAnimationFrame(tick);
        });
    });
})();
