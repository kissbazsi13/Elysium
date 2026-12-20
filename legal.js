document.addEventListener("DOMContentLoaded", () => {
    // 1. Marquee setup
    const marquees = document.querySelectorAll('.marquee');
    marquees.forEach(marquee => {
        const span = marquee.querySelector('span');
        if (span) {
            marquee.appendChild(span.cloneNode(true));
        }
    });

    if (window.gsap) {
        gsap.set(".marquee-bold span", { xPercent: 0 });
        gsap.set(".marquee-red span", { xPercent: -50 });

        gsap.to(".marquee-bold span", {
            xPercent: -50,
            repeat: -1,
            duration: 18,
            ease: "none"
        });

        gsap.to(".marquee-red span", {
            xPercent: 0,
            repeat: -1,
            duration: 18,
            ease: "none"
        });
    }

    // 2. Hamburger menu logic
    const hamburgerBtn = document.querySelector('.hamburger-btn');
    const menuLinks = document.querySelectorAll('.menu-nav-links a');

    function closeMenu() {
        if (!document.body.classList.contains('menu-open')) return;
        document.body.classList.add('menu-closing');
        document.body.classList.remove('menu-open');
        if (window.gsap) {
            gsap.to(menuLinks, {
                x: -50, opacity: 0, duration: 0.3, stagger: -0.05, ease: "power2.in"
            });
        }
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
                if (window.gsap) {
                    gsap.to(menuLinks, {
                        x: 0, opacity: 1, duration: 0.6, stagger: 0.1, ease: "power3.out", delay: 0.1
                    });
                }
            } else {
                closeMenu();
            }
        });
    }

    menuLinks.forEach(link => {
        link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeMenu();
        }
    });
});

