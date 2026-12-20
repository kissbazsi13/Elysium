document.addEventListener("DOMContentLoaded", () => {
    // Register ScrollTrigger
    gsap.registerPlugin(ScrollTrigger);

    // ==========================================
    // 1. MARQUEE SETUP
    // ==========================================
    const marquees = document.querySelectorAll('.marquee');
    marquees.forEach(marquee => {
        const span = marquee.querySelector('span');
        const clone = span.cloneNode(true);
        marquee.appendChild(clone);
    });

    // Initial marquee and logo positions
    gsap.set(".marquee-bold span", { xPercent: 0 });
    gsap.set(".marquee-red span", { xPercent: -50 });
    if (document.querySelector(".centered-logo")) {
        gsap.set(".centered-logo", { xPercent: -50, yPercent: -50, y: 150, opacity: 0 });
    }

    // Endless marquee loops (independent of scroll)
    gsap.to(".marquee-bold span", {
        xPercent: -50,
        repeat: -1,
        duration: 15,
        ease: "none"
    });

    gsap.to(".marquee-red span", {
        xPercent: 0,
        repeat: -1,
        duration: 15,
        ease: "none"
    });

    // ==========================================
    // 2. MAIN SCROLL TIMELINE (teljes kepernyos hero -> logo felcsuszas -> kartya racsuszas)
    // ==========================================
    const heroSection = document.querySelector(".hero-section");
    const heroContainer = document.querySelector(".hero-container");
    const heroBgLayer = document.querySelector(".hero-bg-layer");
    const heroSpacer = document.querySelector(".hero-card-spacer");

    if (heroSection) {
        heroSection.style.position = "relative";
        heroSection.style.width = "100vw";
        heroSection.style.height = "100vh";
    }
    if (heroContainer) {
        heroContainer.style.position = "absolute";
    }
    if (heroBgLayer) {
        heroBgLayer.style.position = "absolute";
        heroBgLayer.style.top = "0";
        heroBgLayer.style.left = "0";
        heroBgLayer.style.width = "100%";
        heroBgLayer.style.height = "100%";
    }
    if (heroSpacer) {
        heroSpacer.style.height = "120vh";
    }

    const shapeState = { smooth: 0 };
    function buildHeroPath(smooth) {
        const el = document.querySelector(".hero-bg-layer");
        const margin = 40 * (1 - smooth);
        const w = (el && el.offsetWidth > 400) ? el.offsetWidth : (window.innerWidth - margin);
        const h = (el && el.offsetHeight > 400) ? el.offsetHeight : (window.innerHeight - margin);
        const r = 5 * (1 - smooth);
        const cx = w / 2;
        const narrow = window.innerWidth <= 1200;
        const baseT = narrow ? { o: 120, i: 90, d: 40 } : { o: 500, i: 440, d: 70 };
        const baseB = narrow ? { h: 70, o: 180, i: 140 } : { h: 100, o: 220, i: 160 };
        const k = 1 - smooth;
        const t = { o: baseT.o, i: baseT.i, d: baseT.d * k };
        const b = { h: baseB.h * k, o: baseB.o, i: baseB.i };
        const yb = h - b.h;
        return `path('M 0 ${r} A ${r} ${r} 0 0 1 ${r} 0 ` +
            `L ${cx - t.o} 0 L ${cx - t.i} ${t.d} L ${cx + t.i} ${t.d} L ${cx + t.o} 0 ` +
            `L ${w - r} 0 A ${r} ${r} 0 0 1 ${w} ${r} ` +
            `L ${w} ${yb - r} A ${r} ${r} 0 0 1 ${w - r} ${yb} ` +
            `L ${cx + b.o} ${yb} L ${cx + b.i} ${h} L ${cx - b.i} ${h} L ${cx - b.o} ${yb} ` +
            `L ${r} ${yb} A ${r} ${r} 0 0 1 0 ${yb - r} Z')`;
    }
    function applyHeroShape() {
        const el = document.querySelector(".hero-bg-layer");
        if (!el) return;
        const p = buildHeroPath(shapeState.smooth);
        el.style.clipPath = p;
        el.style.webkitClipPath = p;
    }
    applyHeroShape();
    window.addEventListener("resize", applyHeroShape);
    window.addEventListener("load", () => {
        applyHeroShape();
        ScrollTrigger.refresh();
    });

    if (heroSection) {
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: ".hero-section",
                start: "top top",
                end: () => "+=" + ((heroSpacer && heroSpacer.offsetHeight > 400 ? heroSpacer.offsetHeight : window.innerHeight * 1.2) + window.innerHeight),
                scrub: 1,
                pin: true,
                pinSpacing: false,
                anticipatePin: 1,
                invalidateOnRefresh: true,
                onRefresh: applyHeroShape
            }
        });

        // Step 1: Slide out hero elements (text, buttons, and nav links)
        tl.to(".hero-section .hero-content, .hero-tab-button, .navbar", {
            y: -100, opacity: 0, duration: 0.10, ease: "power2.inOut", stagger: 0.03
        }, 0);

        // Step 1b: Fixed header slides into flush position
        tl.to("#fixed-header", { y: -20, duration: 0.08, ease: "power2.out" }, 0);

        // Step 2: A hero-container teljes kepernyossé no, a polygon egyszerre elsimul
        tl.to(".hero-container", {
            top: 0, left: 0, right: 0, bottom: 0, duration: 0.20, ease: "power2.inOut"
        }, 0.07);
        tl.to(shapeState, { smooth: 1, duration: 0.20, ease: "power2.inOut", onUpdate: applyHeroShape }, 0.07);

        // Step 3: A logo felcsuszik a helyere
        tl.to(".centered-logo", { y: 0, opacity: 1, duration: 0.22, ease: "power2.out" }, 0.25);

        // HOLD - amig ezt gorgetjuk, a logo mar nyugalmi allapotban van, mielott a kovetkezo szekcio racsuszna
        tl.to({}, { duration: 0.455 }, 0.545);
    }

    // ==========================================
    // 4. RESIDENT DJ SECTION ANIMATIONS
    // ==========================================
    const residentCards = gsap.utils.toArray(".resident-card");

    if (document.querySelector(".resident-title")) {
        gsap.from(".resident-title", {
            scrollTrigger: {
                trigger: ".resident-section",
                start: "top 90%",
                end: "top 50%",
                scrub: 1
            },
            y: 80,
            opacity: 0,
            scale: 0.95,
            ease: "none"
        });
    }

    // Stagger fade-up the resident cards
    if (residentCards.length > 0) {
        gsap.from(residentCards, {
            scrollTrigger: {
                trigger: ".resident-grid",
                start: "top 80%",
            },
            y: 50,
            opacity: 0,
            duration: 0.8,
            stagger: 0.2,
            ease: "power2.out"
        });
    }

    // ==========================================
    // 5. HAMBURGER MENU LOGIC (identical to main page)
    // ==========================================
    const hamburgerBtn = document.querySelector('.hamburger-btn');
    const menuLinks = document.querySelectorAll('.menu-nav-links a');
    
    function closeMenu() {
        if (!document.body.classList.contains('menu-open')) return;
        
        document.body.classList.add('menu-closing');
        document.body.classList.remove('menu-open');
        gsap.to(menuLinks, {
            x: -50,
            opacity: 0,
            duration: 0.3,
            stagger: -0.05,
            ease: "power2.in"
        });
        setTimeout(() => {
            document.body.classList.remove('menu-closing');
        }, 420);
    }

    if (hamburgerBtn) {
        hamburgerBtn.addEventListener('click', () => {
            const isOpen = document.body.classList.contains('menu-open');

            if (!isOpen) {
                document.body.classList.remove('menu-closing');
                document.body.classList.add('menu-open');
                gsap.to(menuLinks, {
                    x: 0,
                    opacity: 1,
                    duration: 0.6,
                    stagger: 0.1,
                    ease: "power3.out",
                    delay: 0.1
                });
            } else {
                closeMenu();
            }
        });
    }

    // Close menu when a link is clicked
    menuLinks.forEach(link => {
        link.addEventListener('click', closeMenu);
    });

    // ==========================================
    // 6. RESIDENT NAVIGATION & STANDALONE DJ PAGES
    // ==========================================
    const residentPages = [
        "alvkard.html",
        "h9x.html",
        "miguel.html",
        "satellite84.html",
        "pekker.html",
        "riasss.html"
    ];

    // Card click handlers -> navigate to dedicated DJ page
    document.querySelectorAll('.resident-card[data-resident-index]').forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.closest('.resident-card-socials a')) return;
            const index = parseInt(card.dataset.residentIndex, 10);
            const targetUrl = card.dataset.residentUrl || residentPages[index];
            if (targetUrl) {
                window.location.href = targetUrl;
            }
        });
    });

    // Standalone DJ page animations & keyboard navigation
    const djPageSection = document.querySelector('.dj-page-section');
    if (djPageSection) {
        const djTl = gsap.timeline({ delay: 0.15 });
        djTl.fromTo('.dj-back-link', { y: -15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power2.out' }, 0);
        djTl.fromTo('.dj-page-image-wrap', { x: -50, opacity: 0 }, { x: 0, opacity: 1, duration: 0.65, ease: 'power3.out' }, 0.1);
        djTl.fromTo('.dj-page-badge, .dj-page-name', { y: 35, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: 'power3.out' }, 0.2);
        djTl.fromTo('.overlay-red-line', { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1, duration: 0.4, ease: 'power2.out' }, 0.35);
        djTl.fromTo('.dj-page-highlight', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.4);
        djTl.fromTo('.dj-page-description', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.45);
        djTl.fromTo('.overlay-dj-socials', { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.5);
        djTl.fromTo('.dj-page-nav-bar', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.55);

        // DJ -> DJ lapozásnál a következő oldalon ne legyen töltőképernyő (lásd loader.js)
        const skipNextLoader = () => {
            try { sessionStorage.setItem('ely_skip_ld', '1'); } catch (err) {}
        };

        document.querySelectorAll('.dj-page-arrow, .dj-page-dot').forEach(link => {
            link.addEventListener('click', (e) => {
                // új lapon / ablakban nyitásnál maradjon a töltő
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                skipNextLoader();
            });
        });

        document.addEventListener('keydown', (e) => {
            if (document.body.classList.contains('menu-open')) return;
            if (e.key === 'ArrowLeft') {
                const prevLink = document.querySelector('.dj-page-arrow-prev');
                if (prevLink) {
                    skipNextLoader();
                    window.location.href = prevLink.getAttribute('href');
                }
            } else if (e.key === 'ArrowRight') {
                const nextLink = document.querySelector('.dj-page-arrow-next');
                if (nextLink) {
                    skipNextLoader();
                    window.location.href = nextLink.getAttribute('href');
                }
            }
        });
    }

});
