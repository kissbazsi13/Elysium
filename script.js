// Reload page on crossing the mobile breakpoint to reset DOM manipulation and GSAP
let initialIsMobile = window.innerWidth <= 768;
window.addEventListener('resize', () => {
    let currentIsMobile = window.innerWidth <= 768;
    if (initialIsMobile !== currentIsMobile) {
        location.reload();
    }
});

document.addEventListener("DOMContentLoaded", () => {
    // Register ScrollTrigger
    gsap.registerPlugin(ScrollTrigger);

    // Clone marquee spans to allow seamless scrolling
    const marquees = document.querySelectorAll('.marquee');
    marquees.forEach(marquee => {
        const span = marquee.querySelector('span');
        const clone = span.cloneNode(true);
        marquee.appendChild(clone);
    });

    // Set initial states for elements that GSAP will control
    gsap.set(".centered-logo", { xPercent: -50, yPercent: -50, y: 150, opacity: 0 });

    // --- HERO → RÓLUNK: keret kisimul teljes képernyősre, majd a logó felúszik, ---
    // --- utána "rácsúszó kártyaként" jön a Rólunk (pin, pinSpacing nélkül) ---
    // A hero elemei kicsúsznak, a bevágott polygon (a notch-ok és a lekerekített
    // sarkok) fokozatosan elsimul egy sima téglalappá, a keret pedig 20px-es
    // margóról kitölti a teljes képernyőt. Csak EZUTÁN úszik fel a logó a videó
    // közepébe. A Rólunk szekció csak azután kezd rácsúszni kártyaként, hogy a
    // logó már teljesen, nyugalmi állapotban a helyén van — ezt egy szándékos
    // "hold" szakasz és a spacer mérete garantálja.

    // A hero keret bevágott polygonját JS építi fel, hogy sima animációval el tudjon
    // tűnni: "smooth" = 0 → jelenlegi bevágott forma, "smooth" = 1 → sima téglalap.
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
        const r = 5 * (1 - smooth); // a lekerekített sarkok is elsimulnak
        const cx = w / 2;
        const narrow = window.innerWidth <= 1200;
        const baseT = narrow ? { o: 120, i: 90, d: 40 } : { o: 500, i: 440, d: 70 };
        const baseB = narrow ? { h: 70, o: 180, i: 140 } : { h: 100, o: 220, i: 160 };
        const k = 1 - smooth; // a bevágások mélysége nullára simul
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

    const tl = gsap.timeline({
        scrollTrigger: {
            trigger: ".hero-section",
            start: "top top",
            end: () => "+=" + ((heroSpacer && heroSpacer.offsetHeight > 400 ? heroSpacer.offsetHeight : window.innerHeight * 1.2) + window.innerHeight),
            scrub: 1,
            pin: true,
            pinSpacing: false,     // így a Rólunk szekció ténylegesen rácsúszik a hero-ra
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onRefresh: applyHeroShape
        }
    });

    // --- 1. FÁZIS (t: 0 → ~0.47) — a hero saját reveal-je, védetten ---
    // A .hero-card-spacer (120vh) pontosan akkora, hogy a Rólunk szekció csak
    // jóval azután kezdjen rácsúszni, hogy a logó már teljesen megérkezett és egy
    // pillanatra nyugalomban van — nem lehet "átgörgetni" a logó beérkezése előtt.

    // A hero tartalma (szöveg, gomb, menü) kicsúszik a képből
    tl.to(".hero-section .hero-content, .hero-tab-button, .navbar", {
        y: -100,
        opacity: 0,
        duration: 0.10,
        ease: "power2.inOut",
        stagger: 0.03
    }, 0);

    // A fix fejléc a végleges, felső helyére csúszik
    tl.to("#fixed-header", {
        y: -20,
        duration: 0.08,
        ease: "power2.out"
    }, 0);

    // A keret 20px margóról teljes képernyőre nyílik, a polygon pedig elsimul —
    // a kettő szinkronban fut, hogy a bevágás és a margó egyszerre tűnjön el.
    tl.to(".hero-container", {
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        duration: 0.20,
        ease: "power2.inOut"
    }, 0.07);

    tl.to(shapeState, {
        smooth: 1,
        duration: 0.20,
        ease: "power2.inOut",
        onUpdate: applyHeroShape
    }, 0.07);

    // A logó szépen, lassan felúszik alulról a most már teljes képernyős videó közepébe
    tl.to(".centered-logo", {
        y: 0,
        opacity: 1,
        duration: 0.22,
        ease: "power2.out"
    }, 0.25);

    // --- HOLD (t: ~0.47 → ~0.545) — a logó egy pillanatra nyugalomban marad ---
    // Ez idő alatt szándékosan nem történik semmi: ez adja a "megvárja, míg a logó
    // teljesen a helyére ér" érzetet, mielőtt a Rólunk egyáltalán megjelenhetne.

    // --- 2. FÁZIS (t: ~0.545 → 1) — a Rólunk kártya rácsúszik ---
    // Maga a felcsúszás természetes görgetéssel történik (pinSpacing:false), a hero
    // eközben teljesen mozdulatlan/statikus marad. Ez az üres tween csak azért kell,
    // hogy a timeline teljes hossza (és ezzel a fenti időzítés) pontosan kijöjjön.
    tl.to({}, { duration: 0.455 }, 0.545);

    // --- ABOUT SECTION SCROLL ANIMATIONS (PINNED DECK) ---
    // 1. On mobile, we split text and images into separate slide rows
    const isMobile = window.innerWidth <= 768;
    if (isMobile) {
        const aboutRowsContainer = document.querySelector('.about-rows');
        const originalRows = Array.from(document.querySelectorAll('.about-row'));
        
        originalRows.forEach(row => {
            const textContent = row.querySelector('.about-text');
            const imageContent = row.querySelector('.about-image-wrapper');
            const twoCol = row.querySelector('.two-column-text');
            
            if (twoCol) {
                // Mobilon a kéthasábos dia minden bekezdése külön diára kerül,
                // különben nem fér ki a képernyőre (fent-lent levágódik)
                twoCol.querySelectorAll('p').forEach(p => {
                    const textRow = document.createElement('div');
                    textRow.className = 'about-row';
                    const colText = document.createElement('div');
                    colText.className = 'about-text text-left';
                    colText.appendChild(p);
                    textRow.appendChild(colText);
                    aboutRowsContainer.insertBefore(textRow, row);
                });
            } else if (textContent) {
                const textRow = document.createElement('div');
                textRow.className = 'about-row';
                textRow.appendChild(textContent);
                aboutRowsContainer.insertBefore(textRow, row);
            }
            if (imageContent) {
                const imageRow = document.createElement('div');
                imageRow.className = 'about-row';
                imageRow.appendChild(imageContent);
                aboutRowsContainer.insertBefore(imageRow, row);
            }
            row.remove(); // Remove the original combined row
        });

        // Ha egy dia szövege így sem fér ki (alacsony kijelző, nyitott Safari-sávok),
        // fél pixelenként csökkentjük a betűméretet, amíg be nem fér
        const fitAboutText = () => {
            aboutRowsContainer.querySelectorAll('.about-text').forEach(text => {
                const row = text.closest('.about-row');
                let size = 16;
                text.style.fontSize = size + 'px';
                while (text.offsetHeight > row.clientHeight && size > 12) {
                    size -= 0.5;
                    text.style.fontSize = size + 'px';
                }
            });
        };
        fitAboutText();
        if (document.fonts) document.fonts.ready.then(fitAboutText);
        let fitTimer;
        window.addEventListener('resize', () => {
            clearTimeout(fitTimer);
            fitTimer = setTimeout(fitAboutText, 150);
        });
    }

    const aboutRows = gsap.utils.toArray(".about-row");

    // 2. Dynamically set z-index and opacity for any number of rows
    aboutRows.forEach((row, index) => {
        gsap.set(row, { 
            zIndex: aboutRows.length - index, 
            opacity: index === 0 ? 1 : 0 
        });
    });

    // 3. Reveal the About Title smoothly based on scroll position
    gsap.from(".about-title", {
        scrollTrigger: {
            trigger: ".about-section",
            start: "top 90%",
            end: "top 50%",
            scrub: 1
        },
        y: 80,
        opacity: 0,
        scale: 0.95,
        ease: "none"
    });

    if (aboutRows.length > 0) {
        gsap.from(aboutRows[0], {
            scrollTrigger: {
                trigger: ".about-section",
                start: "top 85%", 
                end: "top 40%",   
                scrub: 1          
            },
            y: 120,
            opacity: 0,
            scale: 0.95,
            ease: "none"
        });
    }

    // 4. Pin the entire about section and animate slides
    const scrollDuration = aboutRows.length * 1000; // Dynamically scale scroll length
    const aboutTl = gsap.timeline({
        scrollTrigger: {
            trigger: ".about-section",
            start: "top top",
            end: "+=" + scrollDuration,
            scrub: 1,
            pin: true,
            anticipatePin: 1
        }
    });

    // Loop through all rows and create sliding animation
    for (let i = 0; i < aboutRows.length - 1; i++) {
        // Make the next row visible right before the current one slides out
        aboutTl.to(aboutRows[i + 1], { opacity: 1, duration: 0.01 });

        // Slide the current row out
        aboutTl.to(aboutRows[i], {
            xPercent: -100,
            ease: "power2.inOut",
            duration: 1
        }, "<");
        
        // Add a slight parallax to the image inside the current row if it exists
        const img = aboutRows[i].querySelector(".parallax-img");
        if (img) {
            aboutTl.to(img, { xPercent: 30, duration: 1 }, "<");
        }
    }

    // --- SLIDING SHAPE TRANSITION ---
    // Animates the black geometric shape to slide horizontally across the screen
    gsap.to(".about-slider-shape", {
        scrollTrigger: {
            trigger: ".events-section",
            start: "top bottom", // Starts when events section just enters viewport
            end: "top top",      // Ends when events section hits the top
            scrub: 1,
            invalidateOnRefresh: true // Recalculate on resize
        },
        x: () => (window.innerWidth * 0.35) + 200, // Calculates the exact distance to the right edge
        ease: "none"
    });

    // --- EVENTS REVEAL ANIMATION ---
    const eventCards = gsap.utils.toArray(".event-card");
    
    eventCards.forEach((card, i) => {
        // Alternate entrance directions based on index (even = from left, odd = from right)
        const startX = i % 2 === 0 ? -150 : 150;
        const skewAngle = i % 2 === 0 ? -15 : 15;

        gsap.from(card, {
            scrollTrigger: {
                trigger: card,
                start: "top 85%", // Trigger when card is 85% down the viewport
                toggleActions: "play none none reverse" // Play on scroll down, reverse on scroll up
            },
            y: 200,
            x: startX,
            skewX: skewAngle,
            opacity: 0,
            duration: 1.5,
            ease: "power3.out"
        });
    });

    // --- GALLERY ANIMATION ---
    const galleryTl = gsap.timeline({
        scrollTrigger: {
            trigger: ".gallery-section",
            start: "top top",
            end: "+=6500", // 2500px for gallery + 4000px for contact transition
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            onEnter: () => {
                gsap.set(".contact-section", {
                    position: "fixed",
                    top: 0,
                    left: 0,
                    marginTop: 0,
                    pointerEvents: "none"
                });
            },
            onLeave: () => {
                gsap.set(".contact-section", {
                    position: "relative",
                    top: "auto",
                    left: "auto",
                    marginTop: "-100vh"
                });
            },
            onEnterBack: () => {
                gsap.set(".contact-section", {
                    position: "fixed",
                    top: 0,
                    left: 0,
                    marginTop: 0,
                    pointerEvents: "none"
                });
            },
            onLeaveBack: () => {
                gsap.set(".contact-section", {
                    position: "relative",
                    top: "auto",
                    left: "auto",
                    marginTop: "-100vh"
                });
            }
        }
    });

    // Mobilon a három kép a fejléc és az "Összes megtekintése" gomb közé van méretezve,
    // hogy alacsony kijelzőn se csússzon rá a gomb az alsó képre.
    // Ugyanezek a számok vannak a style.css-ben (.g-left-1/.g-left-2 magassága, .masonry-column gap).
    const G_TOP = 100, G_GAP = 10, G_BOTTOM = 130;
    const galleryH = () => document.querySelector(".gallery-section").offsetHeight;
    const gImgH = () => (galleryH() - G_TOP - G_BOTTOM - 2 * G_GAP) / 3;

    // 1. Shrink hero image to center and fade out the top overlay title
    galleryTl.to(".gallery-center", {
        width: isMobile ? "86vw" : "35vw",
        height: isMobile ? gImgH : "80vh",
        y: isMobile ? () => G_TOP + gImgH() / 2 - galleryH() / 2 : "0",
        borderRadius: "20px",
        duration: 1,
        ease: "power2.inOut"
    }, 0);

    galleryTl.to(".gallery-overlay-top", {
        opacity: 0,
        duration: 0.5,
        ease: "power2.inOut"
    }, 0);

    if (isMobile) {
        // Mobile: slide in left column (containing 2 images) from below
        galleryTl.fromTo(".col-left", {
            y: "50vh", // Start offscreen from bottom
            opacity: 0
        }, {
            y: () => G_TOP + gImgH() + G_GAP - galleryH() / 2, // Shift up to sit exactly below the top image
            opacity: 1,
            duration: 1,
            ease: "power2.out"
        }, 0.5);
    } else {
        // Desktop: Slide in left column from left
        galleryTl.fromTo(".col-left", {
            x: -300,
            opacity: 0
        }, {
            x: 0,
            opacity: 1,
            duration: 1,
            ease: "power2.out"
        }, 0.5);

        // Desktop: Slide in right column from right
        galleryTl.fromTo(".col-right", {
            x: 300,
            opacity: 0
        }, {
            x: 0,
            opacity: 1,
            duration: 1,
            ease: "power2.out"
        }, 0.5);
    }

    // 4. Fade in CTA button
    galleryTl.to(".gallery-cta-wrapper", {
        opacity: 1,
        y: -20,
        duration: 0.5
    }, 1.0);

    // Pause for a bit so the user can enjoy the gallery layout
    galleryTl.to({}, { duration: 1.5 }); // Adds empty time, total timeline is now 3.0

    // --- SCROLL-DRIVEN CONTACT TRANSITION (mirrors the Hero in reverse) ---
    const sBlocks = gsap.utils.toArray(".s-block");

    // Hide contact elements — they appear in Phase 4
    gsap.set(".contact-section .contact-logo", { y: 150, opacity: 0 });
    gsap.set(".contact-section .hero-tab-button", { y: 150, opacity: 0 });
    gsap.set(".contact-section .s-icon", { y: 40, opacity: 0 });
    gsap.set(".contact-section .navbar", { y: -80, opacity: 0 });

    // Start the container small and shifted completely off-screen to the right
    gsap.set(".contact-container", {
        scale: 0.35,
        xPercent: 150,
        borderRadius: "20px"
    });

    gsap.set(".contact-section", {
        position: "fixed",
        top: 0,
        left: 0,
        marginTop: 0,
        opacity: 0,
        pointerEvents: "none"
    });

    // Phase 1 (3.0 → 4.5): Black blocks slide up as visual curtain OVER the gallery
    galleryTl.fromTo(sBlocks, 
        { y: "100%" },
        { y: "0%", duration: 1.0, stagger: 0.08, ease: "none" }, 
        3.0
    );

    // Show the contact section ONLY when the blocks have fully covered the screen (4.5)
    galleryTl.fromTo(".contact-section", 
        { opacity: 0, pointerEvents: "none" },
        { opacity: 1, pointerEvents: "auto", duration: 0.01, ease: "none" }, 
        4.5
    );

    // Phase 2 (4.5 → 6.0): Contact container slides from right to center
    galleryTl.fromTo(".contact-container", 
        { xPercent: 150 },
        { xPercent: 0, duration: 1.5, ease: "power2.inOut" }, 
        4.5
    );

    // Reveal Sponsor Title and Marquee
    galleryTl.fromTo(".sponsor-title",
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, duration: 1.0, ease: "power2.out" },
        4.5
    );
    galleryTl.fromTo(".sponsor-marquee-track",
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, duration: 1.0, ease: "power2.out" },
        4.7
    );

    // Phase 3 (6.0 → 7.5): Container scales up from card to full screen
    galleryTl.fromTo(".contact-container", 
        { scale: 0.35, borderRadius: "20px" },
        { scale: 1, borderRadius: "0px", duration: 1.5, ease: "power2.inOut" }, 
        6.0
    );

    // Fade out Sponsor Marquee as the container scales up to hide it at the bottom
    galleryTl.to(".sponsor-marquee-container",
        { opacity: 0, duration: 0.5, ease: "power2.inOut" },
        6.8
    );

    // Phase 4 (7.5 → 9.3): Elements slide up into view — same style as hero section
    galleryTl.fromTo(".contact-section .contact-logo", 
        { y: 150, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.5, ease: "power2.inOut" }, 
        7.5
    );

    galleryTl.fromTo(".contact-section .hero-tab-button", 
        { y: 150, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.5, ease: "power2.inOut" }, 
        7.7
    );

    galleryTl.fromTo(".contact-section .s-icon", 
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.0, stagger: 0.1, ease: "power2.inOut" }, 
        8.3
    );

    galleryTl.fromTo(".contact-section .navbar", 
        { y: -80, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.5, ease: "power2.inOut" }, 
        7.5
    );

    galleryTl.to("#fixed-header", {
        y: 0,
        duration: 1.5,
        ease: "power2.inOut"
    }, 7.5);

    // --- HAMBURGER MENU LOGIC ---
    const hamburgerBtn = document.querySelector('.hamburger-btn');
    const menuLinks = document.querySelectorAll('.menu-nav-links a');
    
    function closeMenu() {
        if (!document.body.classList.contains('menu-open')) return;
        
        // CLOSING — add menu-closing first so retract animation plays
        document.body.classList.add('menu-closing');
        document.body.classList.remove('menu-open');
        gsap.to(menuLinks, {
            x: -50,
            opacity: 0,
            duration: 0.3,
            stagger: -0.05,
            ease: "power2.in"
        });
        // Remove menu-closing after retract animation finishes (~420ms)
        setTimeout(() => {
            document.body.classList.remove('menu-closing');
        }, 420);
    }

    hamburgerBtn.addEventListener('click', () => {
        const isOpen = document.body.classList.contains('menu-open');

        if (!isOpen) {
            // OPENING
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

    // Close menu when a link is clicked
    menuLinks.forEach(link => {
        link.addEventListener('click', closeMenu);
    });

    // Lazy play footer contact video so it doesn't compete with hero video bandwidth on load
    // (Note: .contact-section is position:fixed at top:0 during gallery scroll, so observe .gallery-section)
    const contactVideo = document.querySelector('.contact-video');
    const galleryTrigger = document.querySelector('.gallery-section');
    if (contactVideo && galleryTrigger && 'IntersectionObserver' in window) {
        const videoObs = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    if (contactVideo.preload === 'none') contactVideo.preload = 'auto';
                    const playPromise = contactVideo.play();
                    if (playPromise && playPromise.catch) playPromise.catch(() => {});
                    videoObs.disconnect();
                }
            });
        }, { rootMargin: '600px 0px' });
        videoObs.observe(galleryTrigger);
    }

});
