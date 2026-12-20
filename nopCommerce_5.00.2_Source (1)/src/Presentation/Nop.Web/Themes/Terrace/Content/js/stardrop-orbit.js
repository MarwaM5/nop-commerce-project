(() => {
    const homeOrbit = document.querySelector('[data-stardrop-orbit]');
    const orbit = homeOrbit ?? document.querySelector('main.t-page');
    if (!orbit) return;

    let canvas = orbit.querySelector('.sd-orbit__effect canvas');
    if (!canvas) {
        const layer = document.createElement('div');
        layer.className = 'sd-orbit__effect';
        layer.setAttribute('aria-hidden', 'true');
        canvas = document.createElement('canvas');
        layer.append(canvas);
        orbit.prepend(layer);
        orbit.classList.add('sd-interior-orbit');
    }
    const context = canvas.getContext('2d');
    if (!context) return;

    const interactive = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const radius = 164;
    const cell = 41;
    let pointer = null;
    let comet = null;
    let lastComet = -Infinity;
    let frame = 0;

    function queuePaint() {
        if (!frame) frame = requestAnimationFrame(paint);
    }

    function drawComet(time, width, height) {
        if (comet === null) return;
        const progress = (time - comet) / 850;
        if (progress >= 1) {
            comet = null;
            return;
        }

        const x = width * (.18 + progress * .63);
        const y = Math.min(height * .17, 120) + progress * Math.min(width * .18, 160);
        const trail = context.createLinearGradient(x - 100, y - 31, x, y);
        trail.addColorStop(0, '#a666ac00');
        trail.addColorStop(.75, '#ca7db7');
        trail.addColorStop(1, '#fff7ff');

        context.save();
        context.globalAlpha = Math.sin(progress * Math.PI);
        context.strokeStyle = trail;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x - 100, y - 31);
        context.lineTo(x, y);
        context.stroke();
        context.fillStyle = '#fff7ff';
        context.shadowColor = '#b65ba1';
        context.shadowBlur = 8;
        context.beginPath();
        context.arc(x, y, 2.4, 0, Math.PI * 2);
        context.fill();
        context.restore();
        queuePaint();
    }

    function paint(time) {
        frame = 0;
        const bounds = canvas.getBoundingClientRect();
        const scale = Math.min(devicePixelRatio || 1, 2);
        const pixelWidth = Math.round(bounds.width * scale);
        const pixelHeight = Math.round(bounds.height * scale);
        if (!pixelWidth || !pixelHeight) return;

        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
            canvas.width = pixelWidth;
            canvas.height = pixelHeight;
        }

        context.setTransform(scale, 0, 0, scale, 0, 0);
        context.clearRect(0, 0, bounds.width, bounds.height);
        if (!interactive.matches) return;

        drawComet(time, bounds.width, bounds.height);
        if (!pointer) return;

        const orbitBounds = orbit.getBoundingClientRect();
        if (pointer.y < orbitBounds.top || pointer.y >= orbitBounds.bottom) return;

        const x = pointer.x - bounds.left;
        const y = pointer.y - bounds.top;
        const pageOffset = bounds.top - orbitBounds.top;
        const pageY = y + pageOffset;
        const glow = context.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, '#fff7ff99');
        glow.addColorStop(.45, '#eeadef4d');
        glow.addColorStop(1, '#eeadef00');
        context.fillStyle = glow;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);

        const stars = [];
        for (let row = Math.floor((pageY - radius) / cell); row <= Math.floor((pageY + radius) / cell); row++) {
            for (let col = Math.floor((x - radius) / cell); col <= Math.floor((x + radius) / cell); col++) {
                const offset = Math.abs(Math.sin(col * 127.1 + row * 311.7));
                const sx = col * cell + 7 + offset * 27;
                const sy = row * cell + 8 + (1 - offset) * 25 - pageOffset;
                const strength = 1 - Math.hypot(sx - x, sy - y) / radius;
                if (strength > 0) stars.push({ x: sx, y: sy, strength });
            }
        }

        const nearby = stars.sort((a, b) => b.strength - a.strength).slice(0, 6);
        context.lineWidth = .75;
        for (const [index, star] of nearby.entries()) {
            let neighbor = null;
            let closest = 78;
            for (const other of nearby.slice(index + 1)) {
                const distance = Math.hypot(star.x - other.x, star.y - other.y);
                if (distance < closest) {
                    closest = distance;
                    neighbor = other;
                }
            }
            if (!neighbor) continue;

            const opacity = Math.min(star.strength, neighbor.strength) * (1 - closest / 100) * .47;
            context.strokeStyle = `rgba(152, 82, 139, ${opacity})`;
            context.beginPath();
            context.moveTo(star.x, star.y);
            context.lineTo(neighbor.x, neighbor.y);
            context.stroke();
        }

        for (const star of stars) {
            context.fillStyle = `rgba(128, 64, 146, ${star.strength * .64})`;
            context.beginPath();
            context.arc(star.x, star.y, .7 + star.strength * 1.25, 0, Math.PI * 2);
            context.fill();
        }
    }

    orbit.addEventListener('pointermove', event => {
        if (!interactive.matches || event.pointerType === 'touch') return;
        const now = performance.now();
        if (!pointer && now - lastComet > 7200) comet = lastComet = now;
        pointer = { x: event.clientX, y: event.clientY };
        queuePaint();
    });
    orbit.addEventListener('pointerleave', () => {
        pointer = null;
        comet = null;
        queuePaint();
    });
    window.addEventListener('scroll', () => {
        if (pointer || comet !== null) queuePaint();
    }, { passive: true });
    window.addEventListener('resize', queuePaint, { passive: true });
    interactive.addEventListener('change', () => {
        pointer = null;
        comet = null;
        queuePaint();
    });
})();
