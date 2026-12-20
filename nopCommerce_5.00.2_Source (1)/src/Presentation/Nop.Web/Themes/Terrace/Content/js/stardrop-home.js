(() => {
    const sky = document.querySelector('[data-stardrop-sky]');
    if (!sky) return;

    const preview = sky.querySelector('#stardrop-world-preview');
    const worlds = [...sky.querySelectorAll('[data-world-title]')];
    for (const world of worlds) {
        world.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            if (world.classList.contains('is-selected')) return;
            event.preventDefault();
            for (const other of worlds) other.classList.toggle('is-selected', other === world);
            preview.querySelector('h3').textContent = world.dataset.worldTitle;
            preview.querySelector('p').textContent = world.dataset.worldCopy;
            const link = preview.querySelector('a');
            link.href = world.href;
            link.textContent = sky.dataset.explore.replace('{0}', () => world.dataset.worldTitle) + ' ' + (getComputedStyle(sky).direction === 'rtl' ? '↖' : '↗');
            preview.hidden = false;
        });
    }

    const canvas = sky.querySelector('canvas');
    const context = canvas.getContext('2d');
    if (!context) return;
    const stage = sky.querySelector('.sd-stage');
    const rig = sky.querySelector('.sd-rig');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, height, scale, stars = [], pointer = null, frameId = 0, isVisible = true;
    let animationStart = null;
    let spark = null;

    function drawComet(time, offset, startX, startY, travel) {
        const elapsed = ((time - animationStart - offset) % 8900 + 8900) % 8900;
        if (elapsed > 1450) return;
        const progress = elapsed / 1450;
        const opacity = Math.sin(Math.PI * progress) * .88;
        const x = width * startX + progress * travel;
        const y = startY + progress * travel * .41;
        const trail = Math.min(width * .24, 145);
        const gradient = context.createLinearGradient(x - trail, y - trail * .41, x, y);
        gradient.addColorStop(0, "transparent");
        gradient.addColorStop(.65, "rgba(190,153,247,.55)");
        gradient.addColorStop(1, "#fff1d6");
        context.save();
        context.globalAlpha = opacity;
        context.strokeStyle = gradient;
        context.lineWidth = 1.8;
        context.beginPath();
        context.moveTo(x - trail, y - trail * .41);
        context.lineTo(x, y);
        context.stroke();
        context.fillStyle = "#fff5df";
        context.shadowColor = "#f5a9d0";
        context.shadowBlur = 13;
        context.beginPath();
        context.arc(x, y, 2.15, 0, Math.PI * 2);
        context.fill();
        context.restore();
    }

    function paint(time) {
        if (!width || !height) return;
        animationStart ??= time;
        context.clearRect(0, 0, width, height);
        context.globalAlpha = 1;
        if (pointer && !motion.matches) {
            const glow = context.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 155);
            glow.addColorStop(0, "rgba(245,169,208,.25)");
            glow.addColorStop(.42, "rgba(200,148,243,.11)");
            glow.addColorStop(1, "transparent");
            context.fillStyle = glow;
            context.fillRect(pointer.x - 155, pointer.y - 155, 310, 310);
        }
        if (!motion.matches) {
            drawComet(time, 340, .10, Math.min(91, height * .12), width * .43);
            drawComet(time, 4800, .54, Math.min(120, height * .15), width * .34);
        }
        const nearby = [];
        for (const star of stars) {
            const drift = motion.matches ? 0 : Math.sin(time / 1200 + star.phase) * 4;
            const dx = pointer ? (pointer.x - width / 2) * .023 * star.depth : 0;
            const dy = pointer ? (pointer.y - height / 2) * .023 * star.depth : 0;
            const x = star.x - dx + drift;
            const y = star.y - dy + drift;
            context.fillStyle = star.color;
            context.globalAlpha = .45 + star.depth * .45 + drift * .017;
            context.beginPath();
            context.arc(x, y, 0.6 + star.depth * 1.05, 0, Math.PI * 2);
            context.fill();
            if (pointer) {
                const distance = Math.hypot(x - pointer.x, y - pointer.y);
                if (distance < 145) nearby.push({ x, y, distance });
            }
        }

        context.globalAlpha = 1;
        context.lineWidth = 1;
        if (spark) {
            const age = (time - spark.at) / 680;
            if (age >= 1) spark = null;
            else {
                context.fillStyle = "#ffd9a0";
                context.globalAlpha = 1 - Math.max(0, age);
                for (const [index, angle] of spark.rays.entries()) {
                    const travel = age * (36 + (index % 4) * 12);
                    context.beginPath();
                    context.arc(spark.x + Math.cos(angle) * travel, spark.y + Math.sin(angle) * travel, 1.4, 0, Math.PI * 2);
                    context.fill();
                }
                context.globalAlpha = 1;
            }
        }
        const nearest = nearby.sort((a, b) => a.distance - b.distance).slice(0, 8);
        for (const [index, star] of nearest.entries()) {
            const neighbors = nearest.slice(index + 1).map(other => ({ other, distance: Math.hypot(star.x - other.x, star.y - other.y) }));
            neighbors.sort((a, b) => a.distance - b.distance);
            for (const { other, distance } of neighbors.slice(0, 2)) {
                if (distance >= 104) continue;
                context.strokeStyle = 'rgba(245,169,208,' + (1 - distance / 104) * .72 + ')';
                context.beginPath();
                context.moveTo(star.x, star.y);
                context.lineTo(other.x, other.y);
                context.stroke();
            }
        }
    }

    function tick(time) {
        frameId = 0;
        paint(time);
        if (isVisible && !motion.matches) frameId = requestAnimationFrame(tick);
    }

    function refresh() {
        cancelAnimationFrame(frameId);
        frameId = 0;
        paint(performance.now());
        if (isVisible && !motion.matches) frameId = requestAnimationFrame(tick);
    }

    new ResizeObserver(() => {
        width = sky.clientWidth;
        height = sky.clientHeight;
        scale = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        context.setTransform(scale, 0, 0, scale, 0, 0);
        stars = [];
        const step = width < 620 ? 49 : 64;
        for (let y = step / 2; y < height; y += step) {
            for (let x = step / 2; x < width; x += step) {
                stars.push({
                    x: x + (Math.random() - .5) * step * .65,
                    y: y + (Math.random() - .5) * step * .65,
                    phase: Math.random() * Math.PI * 2,
                    depth: Math.random(),
                    color: ['#f5a9d0', '#ffd9a0', '#fff8ef'][Math.floor(Math.random() * 3)]
                });
            }
        }
        refresh();
    }).observe(sky);

    new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting;
        refresh();
    }).observe(sky);
    motion.addEventListener('change', refresh);
    sky.addEventListener('pointermove', event => {
        if (motion.matches || event.pointerType !== 'mouse') return;
        const bounds = sky.getBoundingClientRect();
        pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    });
    sky.addEventListener('pointerleave', () => { pointer = null; });
    let drag = null;
    let spin = 0;
    stage.addEventListener("pointerdown", event => {
        if (motion.matches || !event.isPrimary || event.button !== 0) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
        stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener("pointermove", event => {
        if (motion.matches) return;
        if (drag?.id === event.pointerId) {
            const delta = event.clientX - drag.x;
            drag.distance += Math.abs(delta) + Math.abs(event.clientY - drag.y);
            drag.x = event.clientX;
            drag.y = event.clientY;
            spin = (spin + delta * .45) % 360;
        } else if (event.pointerType !== "mouse") return;
        const bounds = stage.getBoundingClientRect();
        rig.style.setProperty("--sd-rx", (0.5 - (event.clientY - bounds.top) / bounds.height) * 25 + "deg");
        rig.style.setProperty("--sd-ry", (spin + ((event.clientX - bounds.left) / bounds.width - .5) * 32) + "deg");
    });
    stage.addEventListener("pointerup", event => {
        if (drag?.id !== event.pointerId) return;
        if (drag.distance < 8) {
            const bounds = sky.getBoundingClientRect();
            spark = { x: event.clientX - bounds.left, y: event.clientY - bounds.top, at: performance.now(), rays: Array.from({ length: 16 }, (_, i) => i * Math.PI / 8) };
        }
        drag = null;
    });
    stage.addEventListener("pointercancel", () => { drag = null; });
    stage.addEventListener("pointerleave", () => {
        if (drag) return;
        rig.style.removeProperty("--sd-rx");
        rig.style.setProperty("--sd-ry", spin + "deg");
    });
})();
