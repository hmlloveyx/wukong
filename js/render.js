(function () {
  'use strict';

  const C = TW.C;
  const CLASSES = TW.CLASSES;
  const HEROES = TW.HEROES;
  const W = C.WIDTH;
  const H = C.HEIGHT;
  const BRUSH = '"STXingkai", "STXingkai SC", "STKaiti", "KaiTi", "FangSong", serif';
  const SANS = '"Microsoft YaHei", "PingFang SC", sans-serif';
  const INK = {
    paper: '#f4eedf',
    paperLight: '#faf5e8',
    paperDeep: '#e3d8c0',
    ink: '#1b221e',
    inkMid: '#414a43',
    inkLight: '#6f786e',
    inkFaint: 'rgba(28, 35, 31, .1)',
    cinnabar: '#a63a2b',
    cinnabarDeep: '#78251b',
    ochre: '#8a6a42',
    ochreLight: '#ac8b5c',
    moss: '#5c6b52'
  };

  function seededRandom(seed) {
    let value = seed >>> 0;
    return function () {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInCubic(t) {
    return t * t * t;
  }

  class Renderer {
    constructor(canvas, game) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.game = game;
      this.effects = [];
      this.particles = [];
      this.floats = [];
      this.ambient = 0;
      this.shake = 0;
      this.flash = 0;
      this.flashColor = INK.cinnabar;
      this.lastFrame = 0;
      this.running = false;
      this.dpr = 1;
      this.bg = this.createBackground();
      this.gridArt = this.buildGridArt();
      this.tileArt = this.buildTileArt();
      this.paperGrain = this.buildPaperGrain();
      this.bindEvents();
      this.resize();
      window.addEventListener('resize', this.resize.bind(this));
      if (window.ResizeObserver) {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.canvas.parentElement);
      }
      this.loop = this.loop.bind(this);
    }

    createBackground() {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      const rnd = seededRandom(20261130);

      const base = ctx.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#f8f3e6');
      base.addColorStop(0.42, '#f0e8d6');
      base.addColorStop(1, '#e2d7bf');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.globalAlpha = 0.16;
      for (let i = 0; i < 90; i += 1) {
        const x = rnd() * W;
        const y = rnd() * H;
        ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255, 255, 255, .7)' : 'rgba(90, 88, 68, .22)';
        ctx.lineWidth = 0.6 + rnd() * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 46, y + (rnd() - 0.5) * 8);
        ctx.stroke();
      }
      ctx.restore();

      const washes = [
        [92, 120, 150, 0.1], [520, 200, 170, 0.07],
        [470, 620, 210, 0.06], [120, 700, 180, 0.07]
      ];
      washes.forEach((item) => {
        const wash = ctx.createRadialGradient(item[0], item[1], 8, item[0], item[1], item[2]);
        wash.addColorStop(0, 'rgba(52, 60, 52, ' + item[3] + ')');
        wash.addColorStop(0.55, 'rgba(52, 60, 52, ' + (item[3] * 0.4) + ')');
        wash.addColorStop(1, 'rgba(52, 60, 52, 0)');
        ctx.fillStyle = wash;
        ctx.beginPath();
        ctx.ellipse(item[0], item[1], item[2], item[2] * 0.78, -0.2, 0, Math.PI * 2);
        ctx.fill();
      });

      const moon = ctx.createRadialGradient(300, 146, 10, 300, 146, 92);
      moon.addColorStop(0, 'rgba(255, 253, 245, .9)');
      moon.addColorStop(0.72, 'rgba(238, 232, 216, .55)');
      moon.addColorStop(1, 'rgba(238, 232, 216, 0)');
      ctx.fillStyle = moon;
      ctx.beginPath();
      ctx.arc(300, 146, 92, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44, 52, 44, .18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(300, 146, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(166, 58, 43, .2)';
      ctx.beginPath();
      ctx.arc(300, 146, 70, 0, Math.PI * 2);
      ctx.stroke();

      this.drawMountainLayer(ctx, 150, 58, rnd, 0.16);
      this.drawMountainLayer(ctx, 196, 78, rnd, 0.24);
      this.drawMountainLayer(ctx, 236, 52, rnd, 0.14);

      ctx.save();
      for (let i = 0; i < 4; i += 1) {
        ctx.strokeStyle = 'rgba(74, 80, 70, ' + (0.05 + i * 0.008) + ')';
        ctx.lineWidth = 10 + i * 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const y = 118 + i * 26;
        ctx.moveTo(30 + i * 12, y);
        ctx.bezierCurveTo(120, y - 16, 190, y + 14, 268, y - 2);
        ctx.bezierCurveTo(346, y - 18, 420, y + 12, 486, y - 4);
        ctx.bezierCurveTo(530, y - 12, 556, y + 4, 576, y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      for (let i = 0; i < 900; i += 1) {
        const x = rnd() * W;
        const y = rnd() * H;
        const alpha = rnd() * 0.045;
        ctx.fillStyle = 'rgba(40, 47, 41, ' + alpha + ')';
        ctx.fillRect(x, y, rnd() > 0.86 ? 2 : 1, 1);
      }
      ctx.restore();

      const bottomMist = ctx.createLinearGradient(0, 720, 0, H);
      bottomMist.addColorStop(0, 'rgba(250, 246, 236, 0)');
      bottomMist.addColorStop(1, 'rgba(232, 223, 205, .8)');
      ctx.fillStyle = bottomMist;
      ctx.fillRect(0, 700, W, 260);

      const vignette = ctx.createRadialGradient(300, 450, 210, 300, 470, 620);
      vignette.addColorStop(0, 'rgba(60, 56, 42, 0)');
      vignette.addColorStop(0.8, 'rgba(60, 56, 42, .05)');
      vignette.addColorStop(1, 'rgba(60, 56, 42, .16)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(40, 47, 41, .26)';
      ctx.lineWidth = 1;
      ctx.strokeRect(11, 11, W - 22, H - 22);
      ctx.strokeStyle = 'rgba(40, 47, 41, .1)';
      ctx.strokeRect(16, 16, W - 32, H - 32);
      return canvas;
    }

    drawMountainLayer(ctx, baseY, amplitude, rnd, alpha) {
      const ridge = [];
      for (let x = -20; x <= W + 20; x += 20) {
        const t = x / W;
        const y = baseY
          - Math.abs(Math.sin(t * 7.2 + 0.6)) * amplitude
          - Math.sin(t * 13.4 + rnd() * 0.4) * amplitude * 0.18
          + Math.sin(t * 3.1 + 1.2) * amplitude * 0.22
          + (rnd() - 0.5) * 6;
        ridge.push([x, y]);
      }
      ctx.save();
      const grad = ctx.createLinearGradient(0, baseY - amplitude, 0, baseY + 96);
      grad.addColorStop(0, 'rgba(58, 66, 57, ' + alpha + ')');
      grad.addColorStop(0.55, 'rgba(44, 52, 44, ' + (alpha * 1.15) + ')');
      grad.addColorStop(1, 'rgba(44, 52, 44, ' + (alpha * 0.55) + ')');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-20, baseY + 120);
      ridge.forEach((point) => ctx.lineTo(point[0], point[1]));
      ctx.lineTo(W + 20, baseY + 120);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(38, 45, 39, ' + (alpha * 0.9) + ')';
      ctx.lineWidth = 1.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ridge.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point[0], point[1]);
        else ctx.lineTo(point[0], point[1]);
      });
      ctx.stroke();
      ctx.restore();
    }

    buildGridArt() {
      return {
        player: this.buildSideArt(this.game.geometry.player, 7013),
        foe: this.buildSideArt(this.game.geometry.foe, 9017)
      };
    }

    buildSideArt(geo, seed) {
      const rnd = seededRandom(seed);
      const tiles = [];
      geo.pathCells.forEach((item, index) => {
        const prevItem = geo.pathCells[index - 1];
        const nextItem = geo.pathCells[index + 1];
        const prev = prevItem
          ? { x: prevItem.x, y: prevItem.y }
          : { x: item.x - 1, y: item.y };
        const next = nextItem
          ? { x: nextItem.x, y: nextItem.y }
          : { x: item.x + 1, y: item.y };
        tiles.push({
          row: item.row,
          col: item.col,
          kind: item.kind,
          x: item.x,
          y: item.y,
          angle: Math.atan2(next.y - prev.y, next.x - prev.x)
        });
      });

      const stones = [];
      tiles.forEach((tile) => {
        for (let i = 0; i < 3; i += 1) {
          stones.push({
            x: tile.x + (rnd() - 0.5) * (C.CELL - 26),
            y: tile.y + (rnd() - 0.5) * (C.CELL - 26),
            size: 2 + rnd() * 3.4,
            alpha: 0.05 + rnd() * 0.07
          });
        }
      });
      return { tiles: tiles, stones: stones };
    }

    buildTileArt() {
      const size = C.CELL;
      const scale = 3;
      const palettes = {
        road: { deep: '#712c1f', wash: '#8f4231', light: '#b06a52', ink: '72, 26, 16' },
        open: { deep: '#2f5b6b', wash: '#4a7b89', light: '#86a8ac', ink: '20, 44, 54' },
        sealed: { deep: '#5c4a6b', wash: '#7f6c8e', light: '#b4a3bb', ink: '40, 25, 46' }
      };
      const alphas = { road: 0.64, open: 0.58, sealed: 0.5 };

      const make = (kind, seed) => {
        const canvas = document.createElement('canvas');
        canvas.width = size * scale;
        canvas.height = size * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);
        const rnd = seededRandom(seed);
        const pal = palettes[kind];
        const inset = 1.9;
        const span = size - inset * 2;

        const washPath = () => {
          const wob = (i) => (
            Math.sin(i * 2.11 + seed * 0.63) + Math.cos(i * 1.37 + seed * 0.29)
          ) * 0.82;
          ctx.beginPath();
          for (let i = 0; i <= 10; i += 1) {
            const x = inset + (span * i) / 10;
            const y = inset + wob(i);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          for (let i = 1; i <= 10; i += 1) {
            const y = inset + (span * i) / 10;
            ctx.lineTo(size - inset + wob(i + 11), y);
          }
          for (let i = 1; i <= 10; i += 1) {
            const x = size - inset - (span * i) / 10;
            ctx.lineTo(x, size - inset + wob(i + 22));
          }
          for (let i = 1; i <= 10; i += 1) {
            const y = size - inset - (span * i) / 10;
            ctx.lineTo(inset + wob(i + 33), y);
          }
          ctx.closePath();
        };

        const paper = ctx.createLinearGradient(0, 0, size * 0.7, size);
        paper.addColorStop(0, '#fcf7ea');
        paper.addColorStop(0.52, '#f7efdd');
        paper.addColorStop(1, '#efe4cc');
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, size, size);

        for (let i = 0; i < 24; i += 1) {
          ctx.strokeStyle = rnd() > 0.5
            ? 'rgba(126, 108, 78, .06)'
            : 'rgba(255, 253, 246, .18)';
          ctx.lineWidth = 0.6;
          const x = rnd() * size;
          const y = rnd() * size;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (rnd() - 0.5) * 18, y + (rnd() - 0.5) * 3.2);
          ctx.stroke();
        }

        ctx.save();
        washPath();
        ctx.clip();

        const wash = ctx.createLinearGradient(inset, inset, size - inset, size - inset);
        wash.addColorStop(0, pal.light);
        wash.addColorStop(0.46, pal.wash);
        wash.addColorStop(1, pal.deep);
        ctx.globalAlpha = alphas[kind];
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, size, size);
        ctx.globalAlpha = 1;

        for (let i = 0; i < 8; i += 1) {
          const cx = rnd() * size;
          const cy = rnd() * size;
          const radius = 9 + rnd() * 23;
          const bloom = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
          const dark = rnd() > 0.44;
          bloom.addColorStop(0, dark
            ? 'rgba(' + pal.ink + ', ' + (0.05 + rnd() * 0.055) + ')'
            : 'rgba(255, 249, 234, ' + (0.05 + rnd() * 0.05) + ')');
          bloom.addColorStop(0.62, dark
            ? 'rgba(' + pal.ink + ', .022)'
            : 'rgba(255, 249, 234, .02)');
          bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = bloom;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
        }

        if (kind === 'road') {
          ctx.lineCap = 'round';
          for (let i = 0; i < 5; i += 1) {
            const y = 7 + rnd() * (size - 14);
            ctx.strokeStyle = 'rgba(255, 236, 212, ' + (0.035 + rnd() * 0.04) + ')';
            ctx.lineWidth = 1 + rnd() * 2.4;
            ctx.beginPath();
            ctx.moveTo(-4, y);
            ctx.bezierCurveTo(size * 0.3, y - 3.5, size * 0.6, y + 4, size + 4, y - 1.5);
            ctx.stroke();
          }
          const vine = (flip) => {
            ctx.save();
            if (flip) {
              ctx.translate(size, 0);
              ctx.scale(-1, 1);
            }
            ctx.strokeStyle = 'rgba(70, 24, 16, .13)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(4, size - 4);
            ctx.bezierCurveTo(11, size - 15, 4, size - 27, 13, size - 37);
            ctx.bezierCurveTo(19, size - 45, 26, size - 39, 22, size - 32);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(20.5, size - 30.5, 3.2, Math.PI * 0.2, Math.PI * 1.85);
            ctx.stroke();
            ctx.fillStyle = 'rgba(70, 24, 16, .09)';
            ctx.beginPath();
            ctx.ellipse(9, size - 26, 3.4, 1.5, -0.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          };
          vine(false);
          vine(true);
        }

        if (kind === 'open') {
          const glow = ctx.createRadialGradient(
            size * 0.5, size * 0.44, 2, size * 0.5, size * 0.44, size * 0.6
          );
          glow.addColorStop(0, 'rgba(228, 246, 246, .2)');
          glow.addColorStop(0.6, 'rgba(196, 228, 232, .06)');
          glow.addColorStop(1, 'rgba(196, 228, 232, 0)');
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, size, size);
          ctx.lineCap = 'round';
          for (let row = 0; row < 3; row += 1) {
            const y = 16 + row * 16;
            ctx.strokeStyle = 'rgba(232, 248, 248, ' + (0.12 + row * 0.012) + ')';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-4, y);
            ctx.bezierCurveTo(size * 0.24, y - 6, size * 0.42, y + 6, size * 0.62, y);
            ctx.bezierCurveTo(size * 0.8, y - 5, size * 0.9, y + 3, size + 4, y - 1);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(20, 48, 58, .1)';
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(-4, y + 2.4);
            ctx.bezierCurveTo(size * 0.3, y - 2, size * 0.5, y + 8, size * 0.72, y + 2);
            ctx.bezierCurveTo(size * 0.86, y - 2, size * 0.94, y + 4, size + 4, y + 1);
            ctx.stroke();
          }
        }

        if (kind === 'sealed') {
          for (let i = 0; i < 5; i += 1) {
            const cx = rnd() * size;
            const cy = rnd() * size;
            const radius = 10 + rnd() * 18;
            const fog = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
            fog.addColorStop(0, 'rgba(246, 240, 248, ' + (0.12 + rnd() * 0.05) + ')');
            fog.addColorStop(0.6, 'rgba(246, 240, 248, .04)');
            fog.addColorStop(1, 'rgba(246, 240, 248, 0)');
            ctx.fillStyle = fog;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(44, 28, 50, .055)';
          ctx.beginPath();
          ctx.moveTo(3, size - 3);
          ctx.lineTo(size * 0.32, size * 0.62);
          ctx.lineTo(size * 0.5, size * 0.72);
          ctx.lineTo(size * 0.7, size * 0.54);
          ctx.lineTo(size - 3, size - 3);
          ctx.closePath();
          ctx.fill();
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i += 1) {
            const y = size * 0.5 + i * 7.4;
            ctx.strokeStyle = 'rgba(238, 230, 244, ' + (0.08 + i * 0.02) + ')';
            ctx.lineWidth = 3.4 + i;
            ctx.beginPath();
            ctx.moveTo(-4, y);
            ctx.bezierCurveTo(size * 0.3, y - 4, size * 0.6, y + 5, size + 4, y - 2);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(40, 24, 44, .028)';
          ctx.lineWidth = 0.8;
          for (let d = -size; d < size * 2; d += 19) {
            ctx.beginPath();
            ctx.moveTo(d, size);
            ctx.lineTo(d + size, 0);
            ctx.stroke();
          }
        }

        const edgeY = ctx.createLinearGradient(0, 0, 0, size);
        edgeY.addColorStop(0, 'rgba(' + pal.ink + ', .13)');
        edgeY.addColorStop(0.12, 'rgba(' + pal.ink + ', 0)');
        edgeY.addColorStop(0.88, 'rgba(' + pal.ink + ', 0)');
        edgeY.addColorStop(1, 'rgba(' + pal.ink + ', .15)');
        ctx.fillStyle = edgeY;
        ctx.fillRect(0, 0, size, size);

        const edgeX = ctx.createLinearGradient(0, 0, size, 0);
        edgeX.addColorStop(0, 'rgba(' + pal.ink + ', .11)');
        edgeX.addColorStop(0.1, 'rgba(' + pal.ink + ', 0)');
        edgeX.addColorStop(0.9, 'rgba(' + pal.ink + ', 0)');
        edgeX.addColorStop(1, 'rgba(' + pal.ink + ', .13)');
        ctx.fillStyle = edgeX;
        ctx.fillRect(0, 0, size, size);

        for (let i = 0; i < 26; i += 1) {
          ctx.fillStyle = rnd() > 0.5
            ? 'rgba(255, 250, 236, .06)'
            : 'rgba(30, 24, 18, .05)';
          ctx.fillRect(rnd() * size, rnd() * size, 1.05, 1.05);
        }
        ctx.restore();

        washPath();
        ctx.strokeStyle = 'rgba(72, 50, 30, .3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 252, 242, .22)';
        ctx.lineWidth = 0.5;
        ctx.stroke();

        return canvas;
      };

      return {
        road: [make('road', 7321), make('road', 7358), make('road', 7422)],
        open: [make('open', 9143), make('open', 9180), make('open', 9244)],
        sealed: [make('sealed', 1217), make('sealed', 1254), make('sealed', 1318)]
      };
    }

    buildPaperGrain() {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const rnd = seededRandom(20261201);
      for (let i = 0; i < 620; i += 1) {
        const alpha = 0.03 + rnd() * 0.07;
        ctx.fillStyle = rnd() > 0.45
          ? 'rgba(64, 56, 40, ' + alpha + ')'
          : 'rgba(255, 252, 242, ' + alpha + ')';
        ctx.fillRect(rnd() * size, rnd() * size, 1, 1);
      }
      return this.ctx.createPattern(canvas, 'repeat');
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const parent = this.canvas.parentElement;
      if (parent) {
        const pad = window.getComputedStyle(parent);
        const padX = (parseFloat(pad.paddingLeft) || 0) + (parseFloat(pad.paddingRight) || 0);
        const padY = (parseFloat(pad.paddingTop) || 0) + (parseFloat(pad.paddingBottom) || 0);
        const availWidth = Math.max(1, parent.clientWidth - padX);
        const availHeight = Math.max(1, parent.clientHeight - padY);
        const scale = Math.min(availWidth / W, availHeight / H);
        this.canvas.style.width = Math.floor(W * scale) + 'px';
        this.canvas.style.height = Math.floor(H * scale) + 'px';
        parent.style.setProperty('--canvas-w', Math.floor(W * scale) + 'px');
      }
      const targetWidth = Math.round(W * this.dpr);
      const targetHeight = Math.round(H * this.dpr);
      if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
        this.canvas.width = targetWidth;
        this.canvas.height = targetHeight;
      }
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = true;
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.lastFrame = performance.now();
      requestAnimationFrame(this.loop);
    }

    loop(now) {
      if (!this.running) return;
      const rawDt = Math.min((now - this.lastFrame) / 1000, 0.055);
      this.lastFrame = now;
      this.ambient += rawDt;
      this.game.tick(rawDt);
      const activeDt = this.game.paused || this.game.state === 'menu'
        ? 0
        : rawDt * this.game.speed;
      this.updateVisuals(activeDt);
      this.render();
      requestAnimationFrame(this.loop);
    }

    bindEvents() {
      const game = this.game;
      game.on('start', () => this.clearVisuals());
      game.on('menu', () => this.clearVisuals());
      game.on('hero-attack', (payload) => this.addAttackEffect(payload));
      game.on('hero-skill', (payload) => this.addSkillEffect(payload));
      game.on('damage', (payload) => this.addDamage(payload));
      game.on('kill', (payload) => this.addKill(payload));
      game.on('merge', (payload) => this.addMerge(payload));
      game.on('upgrade', (payload) => this.addUpgrade(payload));
      game.on('heal', (payload) => this.addHeal(payload));
      game.on('reach', (payload) => this.addReach(payload));
      game.on('ultimate', (payload) => this.addUltimate(payload));
      game.on('fear', (payload) => {
        if (!payload.targets || !payload.targets.length) return;
        this.effects.push({
          type: 'ring',
          x: payload.x,
          y: payload.y,
          age: 0,
          duration: 0.62,
          color: '#7c5ca0',
          radius: payload.radius
        });
        this.addFloat('震慑', payload.x, payload.y - 54, '#6a4a92', 13, 0.95);
        payload.targets.forEach((target) => {
          this.burst(target.x, target.y, '#8f74b8', 4, 34, 0.42);
        });
      });
      game.on('place', (payload) => {
        const cell = game.getCell(payload.cellIndex);
        if (!cell) return;
        this.effects.push({
          type: 'ring',
          x: cell.x,
          y: cell.y,
          age: 0,
          duration: 0.38,
          color: INK.ochre,
          radius: 42
        });
        this.burst(cell.x, cell.y, '#414a43', 6, 55, 0.4);
      });
      game.on('dig', (payload) => {
        const cell = payload && payload.cell ? payload.cell : null;
        if (!cell) return;
        this.effects.push({
          type: 'ring',
          x: cell.x,
          y: cell.y,
          age: 0,
          duration: 0.42,
          color: '#6f5a8a',
          radius: 40
        });
        this.burst(cell.x, cell.y, '#7b6788', 8, 52, 0.42);
      });
      game.on('spawn', (enemy) => {
        this.burst(enemy.x, enemy.y, enemy.color, enemy.boss ? 12 : 4, 40, 0.4);
      });
      game.on('game-over', (result) => {
        if (result.win) {
          this.flashColor = '#8a6a42';
          this.flash = 0.8;
          this.shake = 6;
          this.burst(C.FOE.x, C.FOE.y, '#a63a2b', 40, 160, 1.3);
          this.addFloat('敌唐僧伏', C.FOE.x, C.FOE.y - 58, '#78251b', 22, 1.6);
        } else {
          this.flashColor = '#78251b';
          this.flash = 1;
          this.shake = 18;
          this.burst(C.TANG.x, C.TANG.y, '#1b221e', 26, 110, 1);
          this.addFloat('我方唐僧失守', C.TANG.x, C.TANG.y - 62, '#78251b', 18, 1.6);
        }
      });
    }

    clearVisuals() {
      this.effects = [];
      this.particles = [];
      this.floats = [];
      this.shake = 0;
      this.flash = 0;
    }

    addAttackEffect(payload) {
      const primary = payload.primary || payload.source;
      this.effects.push({
        type: 'attack',
        style: payload.style,
        tier: payload.tier,
        source: { x: payload.source.x, y: payload.source.y },
        primary: { x: primary.x, y: primary.y },
        hits: payload.hits.map(function (hit) {
          return { x: hit.x, y: hit.y };
        }),
        age: 0,
        duration: payload.style === 'bajie' ? 0.42 : 0.24
      });
      payload.hits.forEach((hit) => {
        this.burst(hit.x, hit.y, this.attackColor(payload.style), 3, 46, 0.26);
      });
    }

    addSkillEffect(payload) {
      const primary = payload.primary || payload.source;
      const type = payload.skillType;
      const durations = {
        smash: 0.9, quake: 0.86, bind: 0.84, triple: 0.82, lotus: 0.92, dew: 1.25
      };
      this.effects.push({
        type: 'skill',
        style: payload.heroId,
        skillType: type,
        color: payload.classColor,
        tier: payload.tier,
        source: { x: payload.source.x, y: payload.source.y },
        primary: { x: primary.x, y: primary.y },
        hits: (payload.hits || []).map(function (hit) {
          return { x: hit.x, y: hit.y };
        }),
        age: 0,
        duration: durations[type] || 0.72
      });
      this.addFloat(payload.skillName, payload.source.x, payload.source.y - 56,
        payload.classColor || INK.ochre, 12, 1.15);
      this.burst(payload.source.x, payload.source.y,
        payload.classColor || INK.ochre, 12, 74, 0.55);
      (payload.hits || []).forEach((hit) => {
        this.burst(hit.x, hit.y, payload.classColor || INK.ochre, 5, 62, 0.46);
      });
      if (type === 'smash') {
        this.shake = Math.max(this.shake, 11);
        this.flashColor = '#b98a3e';
        this.flash = Math.max(this.flash, 0.22);
      } else if (type === 'quake') {
        this.shake = Math.max(this.shake, 15);
        this.flashColor = '#8a6a42';
        this.flash = Math.max(this.flash, 0.28);
      } else if (type === 'triple') {
        this.shake = Math.max(this.shake, 5);
      } else if (type === 'lotus') {
        this.shake = Math.max(this.shake, 7);
        this.flashColor = '#a8452f';
        this.flash = Math.max(this.flash, 0.18);
      } else if (type === 'dew') {
        this.flashColor = '#5c8a64';
        this.flash = Math.max(this.flash, 0.1);
      }
    }

    attackColor(style) {
      return {
        wukong: '#a97f3f',
        bajie: '#8a6242',
        shaseng: '#4f6b64',
        bailong: '#6b7f88',
        nezha: '#a8452f',
        guanyin: '#6a7c58'
      }[style] || '#8a6a42';
    }

    addDamage(payload) {
      if (payload.amount <= 0) return;
      let color = '#1b221e';
      let size = payload.boss ? 16 : 14;
      if (payload.kind === 'ultimate') {
        color = '#78251b';
        size = payload.boss ? 23 : 19;
      } else if (payload.kind === 'burn') {
        color = '#9a4a22';
        size = payload.boss ? 15 : 12;
      } else if (payload.kind === 'wukong') {
        color = '#8a5a1f';
      } else if (payload.kind === 'shaseng') {
        color = '#33544e';
      } else if (payload.kind === 'bailong') {
        color = '#3d525a';
      } else if (payload.kind === 'nezha') {
        color = '#8f2f1e';
      } else if (payload.kind === 'guanyin') {
        color = '#4d5c3c';
      }
      this.addFloat('-' + payload.amount, payload.x, payload.y - 14, color, size);
      this.floats[this.floats.length - 1].vx = (Math.random() - 0.5) * 14;
    }

    addFloat(text, x, y, color, size, duration) {
      this.floats.push({
        text: text,
        x: x,
        y: y,
        vx: 0,
        vy: -27,
        age: 0,
        duration: duration || 0.85,
        color: color || INK.ink,
        size: size || 15
      });
      if (this.floats.length > 90) this.floats.splice(0, this.floats.length - 90);
    }

    addKill(payload) {
      this.burst(
        payload.x,
        payload.y,
        payload.boss ? '#a63a2b' : '#5c6b52',
        payload.boss ? 20 : 9,
        payload.boss ? 120 : 72,
        payload.boss ? 0.85 : 0.52
      );
      this.addFloat('+' + payload.gold, payload.x + 12, payload.y + 12,
        '#8a6a42', payload.boss ? 17 : 12, 0.9);
      if (payload.boss) {
        this.shake = Math.max(this.shake, 8);
        this.addFloat('妖王伏诛', payload.x, payload.y - 45, '#78251b', 20, 1.2);
      }
    }

    addMerge(payload) {
      const side = this.game.sides[payload.side || 'player'];
      if (!side) return;
      const cellIndices = payload.cellIndices || [payload.cellIndex];
      const cells = cellIndices.map(function (index) {
        return side.cells.find(function (item) { return item.index === index; });
      }).filter(Boolean);
      if (!cells.length) return;
      const center = cells.reduce(function (acc, cell) {
        acc.x += cell.x;
        acc.y += cell.y;
        return acc;
      }, { x: 0, y: 0 });
      center.x /= cells.length;
      center.y /= cells.length;
      this.effects.push({
        type: 'merge',
        x: center.x,
        y: center.y,
        age: 0,
        duration: 0.9,
        color: payload.heroDef.color,
        glyphs: payload.heroDef.glyphs.slice()
      });
      cells.forEach((cell) => {
        this.burst(cell.x, cell.y, '#8a6a42', side.foe ? 10 : 16, side.foe ? 86 : 118, 0.9);
      });
      if (!side.foe) {
        this.flashColor = '#a98a5d';
        this.flash = Math.max(this.flash, 0.18);
        this.addFloat(payload.heroDef.glyphs.length < 2 ? '单字成灵' : '两字成缘',
          center.x, center.y - 44, '#78251b', 18, 1.05);
      }
    }

    addUpgrade(payload) {
      const hero = payload.hero;
      this.effects.push({
        type: 'upgrade',
        x: hero.x,
        y: hero.y,
        age: 0,
        duration: 0.8,
        color: payload.heroDef.color
      });
      this.burst(hero.x, hero.y, '#8a6a42', payload.side === 'foe' ? 10 : 22,
        payload.side === 'foe' ? 80 : 130, 0.8);
      if (payload.side !== 'foe') {
        this.addFloat(payload.tier + ' 阶', hero.x, hero.y - 43, '#78251b', 18, 0.95);
      }
    }

    addHeal(payload) {
      this.effects.push({
        type: 'heal',
        x: payload.x,
        y: payload.y,
        age: 0,
        duration: 0.8
      });
      this.addFloat('唐僧回息 +' + payload.amount, payload.x, payload.y - 62, '#4d5c3c', 14, 1);
    }

    addReach(payload) {
      const mine = payload.side !== 'foe';
      this.shake = Math.max(this.shake, mine ? 14 : 6);
      this.flashColor = mine ? '#a63a2b' : '#8a6a42';
      this.flash = Math.max(this.flash, mine ? 0.7 : 0.24);
      this.effects.push({
        type: 'reach',
        x: payload.x,
        y: payload.y,
        age: 0,
        duration: 0.5,
        boss: payload.boss
      });
      this.addFloat(
        (mine ? '我唐受伤 -' : '敌唐受伤 -') + payload.damage,
        payload.x,
        payload.y - (mine ? 66 : 52),
        mine ? '#a63a2b' : '#4f6b64',
        16,
        1.1
      );
    }

    addCounter(payload) {
      this.shake = Math.max(this.shake, 8);
      this.flashColor = '#a98a5d';
      this.flash = Math.max(this.flash, 0.32);
      this.effects.push({
        type: 'counter',
        age: 0,
        duration: 1.1,
        points: this.game.path.points,
        target: { x: payload.x, y: payload.y }
      });
      this.addFloat('敌唐僧 -' + payload.amount, payload.x, payload.y + 58,
        '#78251b', 19, 1.15);
      this.burst(payload.x, payload.y, '#a63a2b', 12, 90, 0.6);
    }

    addRetaliate(payload) {
      this.shake = Math.max(this.shake, 10);
      this.flashColor = '#78251b';
      this.flash = Math.max(this.flash, 0.4);
      this.effects.push({
        type: 'retaliate',
        age: 0,
        delay: 0.42,
        duration: 1.25,
        source: { x: C.FOE.x, y: C.FOE.y },
        target: { x: payload.x, y: payload.y }
      });
      this.addFloat('妖风 -' + payload.amount, payload.x, payload.y - 74, '#a63a2b', 15, 1.1);
      this.burst(payload.x, payload.y - 20, '#1b221e', 10, 70, 0.7);
    }

    addUltimate(payload) {
      this.shake = Math.max(this.shake, 16);
      this.flashColor = '#96603c';
      this.flash = Math.max(this.flash, 0.5);
      this.effects.push({
        type: 'ultimate',
        x: C.TANG.x,
        y: C.TANG.y,
        age: 0,
        duration: 1.15
      });
      this.effects.push({
        type: 'ring',
        x: C.TANG.x,
        y: C.TANG.y,
        radius: 150,
        age: 0,
        delay: 0.1,
        duration: 0.82,
        color: '#a63a2b'
      });
      this.burst(C.TANG.x, C.TANG.y, '#a63a2b', 16, 130, 0.8);
      payload.targets.forEach((target) => {
        this.burst(target.x, target.y, '#8a6a42', 9, 90, 0.7);
      });
    }

    burst(x, y, color, count, speed, life) {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = speed * (0.3 + Math.random() * 0.9);
        this.particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity - 8,
          age: 0,
          life: life * (0.55 + Math.random() * 0.6),
          size: 0.8 + Math.random() * 2.8,
          color: color,
          drag: 2.4 + Math.random() * 2
        });
      }
      if (this.particles.length > 500) {
        this.particles.splice(0, this.particles.length - 500);
      }
    }

    updateVisuals(dt) {
      if (dt <= 0) {
        this.shake = Math.max(0, this.shake - 0.3);
        this.flash = Math.max(0, this.flash - 0.02);
        return;
      }
      this.shake = Math.max(0, this.shake - dt * 42);
      this.flash = Math.max(0, this.flash - dt * 2.2);

      for (let i = this.effects.length - 1; i >= 0; i -= 1) {
        this.effects[i].age += dt;
        const effect = this.effects[i];
        if (effect.age >= effect.duration + (effect.delay || 0)) this.effects.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const particle = this.particles[i];
        particle.age += dt;
        if (particle.age >= particle.life) {
          this.particles.splice(i, 1);
          continue;
        }
        particle.vx -= particle.vx * particle.drag * dt;
        particle.vy -= particle.vy * particle.drag * dt;
        particle.vy += 30 * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
      }

      for (let i = this.floats.length - 1; i >= 0; i -= 1) {
        const float = this.floats[i];
        float.age += dt;
        if (float.age >= float.duration) {
          this.floats.splice(i, 1);
          continue;
        }
        float.x += float.vx * dt;
        float.y += float.vy * dt;
        float.vy += 13 * dt;
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      if (this.shake > 0.2) {
        const amount = this.shake;
        ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
      }
      ctx.drawImage(this.bg, 0, 0, W, H);
      this.drawAmbient(ctx);
      this.drawBoard(ctx);
      this.drawShrines(ctx);
      this.drawSlots(ctx);
      this.drawCards(ctx);
      this.drawHeroes(ctx);
      this.drawEnemies(ctx);
      this.drawEffects(ctx);
      this.drawParticles(ctx);
      this.drawFloats(ctx);
      ctx.restore();
      this.drawFlash(ctx);
    }

    drawAmbient(ctx) {
      const t = this.ambient;
      ctx.save();
      for (let i = 0; i < 3; i += 1) {
        const y = 178 + i * 250 + Math.sin(t * 0.18 + i * 1.8) * 9;
        const x = -150 + ((t * (7 + i * 2.2)) % 900);
        const mist = ctx.createLinearGradient(x - 150, 0, x + 290, 0);
        mist.addColorStop(0, 'rgba(252, 248, 238, 0)');
        mist.addColorStop(0.42, 'rgba(252, 248, 238, ' + (0.2 + i * 0.03) + ')');
        mist.addColorStop(0.62, 'rgba(252, 248, 238, ' + (0.14 + i * 0.02) + ')');
        mist.addColorStop(1, 'rgba(252, 248, 238, 0)');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.ellipse(x + 70, y, 210, 17 + i * 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'multiply';
      for (let i = 0; i < 2; i += 1) {
        const y = 232 + i * 286 + Math.sin(t * 0.15 + i * 2.4) * 10;
        const x = 560 - ((t * (4 + i * 1.6)) % 780);
        ctx.strokeStyle = 'rgba(72, 80, 72, ' + (0.03 + i * 0.008) + ')';
        ctx.lineWidth = 15 + i * 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + 100, y - 18, x + 200, y + 16, x + 320, y - 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawBoard(ctx) {
      this.drawBoardPlate(ctx);
      this.drawBoardCells(ctx, this.game.geometry.foe, true);
      this.drawBoardCells(ctx, this.game.geometry.player, false);
      this.drawBoardGrain(ctx);
      this.drawBoardGrid(ctx);
      this.drawBoardDivider(ctx);
      this.drawBoardLabels(ctx);
    }

    drawBoardPlate(ctx) {
      this.drawSidePlate(ctx, C.FOE_GRID_Y, 'top');
      this.drawSidePlate(ctx, C.PLAYER_GRID_Y, 'bottom');
    }

    drawSidePlate(ctx, gridY, edge) {
      const x = C.GRID_X - 7;
      const y = gridY - 7;
      const width = C.GRID_COLS * C.CELL + 14;
      const height = C.GRID_ROWS * C.CELL + 14;
      ctx.save();

      ctx.shadowColor = 'rgba(58, 44, 26, .26)';
      ctx.shadowBlur = 13;
      ctx.shadowOffsetY = 4;
      const fill = ctx.createLinearGradient(0, y, 0, y + height);
      fill.addColorStop(0, '#fcf6e7');
      fill.addColorStop(0.55, '#f8f0dd');
      fill.addColorStop(1, '#eee2c9');
      ctx.fillStyle = fill;
      roundRect(ctx, x, y, width, height, 8);
      ctx.fill();

      ctx.shadowColor = 'rgba(0, 0, 0, 0)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      ctx.save();
      roundRect(ctx, x, y, width, height, 8);
      ctx.clip();
      const innerTop = ctx.createLinearGradient(0, y, 0, y + 9);
      innerTop.addColorStop(0, 'rgba(72, 58, 34, .16)');
      innerTop.addColorStop(1, 'rgba(72, 58, 34, 0)');
      ctx.fillStyle = innerTop;
      ctx.fillRect(x, y, width, 9);
      const innerBottom = ctx.createLinearGradient(0, y + height, 0, y + height - 9);
      innerBottom.addColorStop(0, 'rgba(72, 58, 34, .16)');
      innerBottom.addColorStop(1, 'rgba(72, 58, 34, 0)');
      ctx.fillStyle = innerBottom;
      ctx.fillRect(x, y + height - 9, width, 9);
      const innerLeft = ctx.createLinearGradient(x, 0, x + 9, 0);
      innerLeft.addColorStop(0, 'rgba(72, 58, 34, .12)');
      innerLeft.addColorStop(1, 'rgba(72, 58, 34, 0)');
      ctx.fillStyle = innerLeft;
      ctx.fillRect(x, y, 9, height);
      const innerRight = ctx.createLinearGradient(x + width, 0, x + width - 9, 0);
      innerRight.addColorStop(0, 'rgba(72, 58, 34, .12)');
      innerRight.addColorStop(1, 'rgba(72, 58, 34, 0)');
      ctx.fillStyle = innerRight;
      ctx.fillRect(x + width - 9, y, 9, height);
      ctx.restore();

      ctx.lineCap = 'round';
      ctx.setLineDash([13, 2.2, 7, 1.5, 17, 2.8]);
      ctx.strokeStyle = 'rgba(52, 42, 26, .5)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, x + 0.6, y + 0.6, width - 1.2, height - 1.2, 8);
      ctx.stroke();
      ctx.setLineDash([6, 1.6, 20, 2.4, 9, 1.2]);
      ctx.lineDashOffset = 4;
      ctx.strokeStyle = 'rgba(52, 42, 26, .18)';
      ctx.lineWidth = 3.6;
      roundRect(ctx, x + 0.9, y + 0.9, width - 1.8, height - 1.8, 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = 'rgba(176, 136, 72, .24)';
      ctx.lineWidth = 0.8;
      roundRect(ctx, x + 4, y + 4, width - 8, height - 8, 5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(38, 34, 24, .5)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      const corners = edge === 'top'
        ? [[x + 6, y + 6, 1, 1], [x + width - 6, y + 6, -1, 1]]
        : [[x + 6, y + height - 6, 1, -1], [x + width - 6, y + height - 6, -1, -1]];
      corners.forEach((corner) => {
        const cx = corner[0];
        const cy = corner[1];
        const sx = corner[2];
        const sy = corner[3];
        ctx.beginPath();
        ctx.moveTo(cx + 12 * sx, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + 12 * sy);
        ctx.stroke();
      });
      ctx.restore();
    }

    drawBoardCells(ctx, geo, foe) {
      const size = C.CELL;
      const gridTop = foe ? C.FOE_GRID_Y : C.PLAYER_GRID_Y;
      ctx.save();
      roundRect(ctx, C.GRID_X, gridTop, C.GRID_COLS * size, C.GRID_ROWS * size, 3);
      ctx.clip();
      geo.tiles.forEach((tile) => {
        const left = tile.x - size / 2;
        const top = tile.y - size / 2;
        if (tile.kind === 'gate' || tile.kind === 'shrine') {
          ctx.fillStyle = '#fcf7ea';
          ctx.fillRect(left, top, size, size);
          ctx.fillStyle = 'rgba(255, 252, 242, .5)';
          ctx.fillRect(left + 1, top + 1, size - 2, 1);
          return;
        }
        const artSet = tile.kind === 'road'
          ? this.tileArt.road
          : tile.state === 'open' ? this.tileArt.open : this.tileArt.sealed;
        const tone = (tile.row * 7 + tile.col * 13) % 5;
        const art = artSet[tone % artSet.length];
        ctx.drawImage(art, left, top, size, size);
        if (tile.kind === 'road') this.drawRoadArrow(ctx, tile, geo);
        if (tone !== 0) {
          ctx.fillStyle = tone > 2
            ? 'rgba(255, 250, 236, .045)'
            : 'rgba(28, 20, 16, .035)';
          ctx.fillRect(left, top, size, size);
        }
      });
      ctx.restore();
    }

    drawRoadArrow(ctx, tile, geo) {
      const path = geo.pathCells;
      const index = path.indexOf(tile);
      if (index < 0) return;
      const current = path[index];
      const next = path[index + 1] || path[index - 1] || current;
      const dx = next.x - current.x;
      const dy = next.y - current.y;
      if (!dx && !dy) return;
      const angle = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(tile.x, tile.y);
      ctx.rotate(angle + Math.PI / 2);
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
      const stroke = (color, width, ox, oy) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(ox, oy - 8);
        ctx.lineTo(ox, oy + 9.4);
        ctx.moveTo(ox - 7.8, oy + 0.6);
        ctx.lineTo(ox, oy - 7.6);
        ctx.lineTo(ox + 7.8, oy + 0.6);
        ctx.stroke();
      };
      stroke('rgba(255, 240, 216, .2)', 5.2, -1, -1);
      stroke('rgba(66, 22, 14, .32)', 3.4, 0.7, 0.7);
      stroke('rgba(44, 12, 8, .22)', 1.1, 1.3, 1.1);
      ctx.restore();
    }

    drawBoardGrain(ctx) {
      if (!this.paperGrain) return;
      const size = C.CELL;
      const width = C.GRID_COLS * size;
      const height = C.GRID_ROWS * size;
      ctx.save();
      [C.FOE_GRID_Y, C.PLAYER_GRID_Y].forEach((top) => {
        ctx.save();
        roundRect(ctx, C.GRID_X, top, width, height, 3);
        ctx.clip();
        ctx.globalAlpha = 0.5;
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = this.paperGrain;
        ctx.fillRect(C.GRID_X, top, width, height);
        ctx.restore();
      });
      ctx.restore();
    }

    drawBoardGrid(ctx) {
      this.drawSideGrid(ctx, C.FOE_GRID_Y);
      this.drawSideGrid(ctx, C.PLAYER_GRID_Y);
    }

    drawSideGrid(ctx, gridY) {
      const x = C.GRID_X;
      const top = gridY;
      const width = C.GRID_COLS * C.CELL;
      const height = C.GRID_ROWS * C.CELL;
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 32, 24, .55)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      for (let col = 1; col < C.GRID_COLS; col += 1) {
        const gx = x + col * C.CELL;
        ctx.beginPath();
        for (let step = 0; step <= 16; step += 1) {
          const gy = top + (height * step) / 16;
          const wobble = Math.sin(step * 1.7 + col * 2.3) * 0.5;
          if (step === 0) ctx.moveTo(gx + wobble, gy);
          else ctx.lineTo(gx + wobble, gy);
        }
        ctx.stroke();
      }
      for (let row = 1; row < C.GRID_ROWS; row += 1) {
        const gy = top + row * C.CELL;
        ctx.beginPath();
        for (let step = 0; step <= 16; step += 1) {
          const gx = x + (width * step) / 16;
          const wobble = Math.sin(step * 1.9 + row * 2.1) * 0.45;
          if (step === 0) ctx.moveTo(gx, gy + wobble);
          else ctx.lineTo(gx, gy + wobble);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(26, 26, 19, .78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([15, 2, 8, 1.4, 22, 2.6]);
      roundRect(ctx, x + 1, top + 1, width - 2, height - 2, 4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(26, 26, 19, .22)';
      ctx.lineWidth = 4.4;
      ctx.lineDashOffset = 5;
      ctx.setLineDash([7, 1.6, 24, 2.4, 11, 1.2]);
      roundRect(ctx, x + 1.4, top + 1.4, width - 2.8, height - 2.8, 4);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.restore();
    }

    drawBoardLabels(ctx) {
      const edge = C.GRID_X + C.GRID_COLS * C.CELL;
      const foeMid = C.FOE_GRID_Y + (C.GRID_ROWS * C.CELL) / 2;
      const playerMid = C.PLAYER_GRID_Y + (C.GRID_ROWS * C.CELL) / 2;
      ctx.save();
      const bracket = (cy) => {
        ctx.beginPath();
        ctx.moveTo(edge + 6, cy - 148);
        ctx.lineTo(edge + 12, cy - 148);
        ctx.quadraticCurveTo(edge + 13, cy - 13, edge + 17, cy);
        ctx.quadraticCurveTo(edge + 13, cy + 13, edge + 12, cy + 148);
        ctx.lineTo(edge + 6, cy + 148);
        ctx.stroke();
      };
      ctx.strokeStyle = 'rgba(34, 38, 28, .58)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([9, 2, 14, 1.6]);
      bracket(foeMid);
      bracket(playerMid);
      ctx.setLineDash([]);
      ctx.font = '800 13px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(122, 40, 30, .82)';
      ctx.fillText('敌', edge + 30, foeMid - 8);
      ctx.fillText('方', edge + 30, foeMid + 8);
      ctx.fillStyle = 'rgba(38, 74, 88, .86)';
      ctx.fillText('友', edge + 30, playerMid - 8);
      ctx.fillText('方', edge + 30, playerMid + 8);
      this.drawGateMark(ctx, this.game.geometry.foe.gate);
      this.drawGateMark(ctx, this.game.geometry.player.gate);
      ctx.restore();
    }

    drawGateMark(ctx, gate) {
      const t = this.ambient;
      ctx.save();
      ctx.translate(gate.x, gate.y);

      const aura = ctx.createRadialGradient(0, 2, 4, 0, 2, 34);
      aura.addColorStop(0, 'rgba(126, 34, 24, .3)');
      aura.addColorStop(0.55, 'rgba(96, 26, 20, .12)');
      aura.addColorStop(1, 'rgba(96, 26, 20, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 2, 34, 0, Math.PI * 2);
      ctx.fill();

      const rock = ctx.createLinearGradient(0, -22, 0, 22);
      rock.addColorStop(0, '#8a3a2a');
      rock.addColorStop(0.55, '#6a2a1f');
      rock.addColorStop(1, '#42160f');
      ctx.fillStyle = rock;
      ctx.beginPath();
      ctx.moveTo(-21, 18);
      ctx.lineTo(-19, 1);
      ctx.lineTo(-13, -12);
      ctx.lineTo(-5, -19);
      ctx.lineTo(4, -17);
      ctx.lineTo(12, -10);
      ctx.lineTo(18, 2);
      ctx.lineTo(21, 18);
      ctx.quadraticCurveTo(0, 23, -21, 18);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(36, 10, 8, .45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-13, -12);
      ctx.lineTo(-9, 2);
      ctx.lineTo(-15, 13);
      ctx.moveTo(12, -10);
      ctx.lineTo(8, 3);
      ctx.lineTo(14, 14);
      ctx.moveTo(-5, -19);
      ctx.lineTo(-3, -4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(236, 180, 140, .18)';
      ctx.beginPath();
      ctx.moveTo(-16, 2);
      ctx.lineTo(-9, -14);
      ctx.lineTo(3, -20);
      ctx.stroke();

      const cave = ctx.createRadialGradient(0, 6, 2, 0, 5, 15);
      cave.addColorStop(0, 'rgba(8, 3, 3, .96)');
      cave.addColorStop(0.7, 'rgba(24, 8, 6, .95)');
      cave.addColorStop(1, 'rgba(86, 26, 18, .5)');
      ctx.fillStyle = cave;
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.quadraticCurveTo(-11, -2, 0, -4);
      ctx.quadraticCurveTo(11, -2, 10, 12);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 2; i += 1) {
        const phase = t * (0.55 + i * 0.2) + i * 2.1;
        ctx.strokeStyle = 'rgba(150, 46, 32, ' + (0.18 + Math.sin(phase) * 0.08) + ')';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4 + i * 7, 10);
        ctx.bezierCurveTo(-12 + i * 8, -2, 6 - i * 6, -10, -2 + i * 4, -24);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(246, 226, 196, .92)';
      ctx.font = '800 11px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('妖', 0, 4);

      ctx.fillStyle = 'rgba(46, 24, 16, .92)';
      roundRect(ctx, -12, 24, 24, 9, 2.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 132, 82, .5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = 'rgba(238, 214, 178, .9)';
      ctx.font = '700 7px ' + BRUSH;
      ctx.fillText('怪物', 0, 28.8);
      ctx.restore();
    }

    drawBoardDivider(ctx) {
      const top = C.FOE_GRID_Y + C.GRID_ROWS * C.CELL;
      const bottom = C.PLAYER_GRID_Y;
      const mid = (top + bottom) / 2;
      const x0 = C.GRID_X + 1;
      const x1 = C.GRID_X + C.GRID_COLS * C.CELL - 1;
      const span = x1 - x0;
      ctx.save();

      const band = ctx.createLinearGradient(0, top, 0, bottom);
      band.addColorStop(0, 'rgba(96, 82, 52, .14)');
      band.addColorStop(0.17, 'rgba(96, 82, 52, .02)');
      band.addColorStop(0.5, 'rgba(255, 252, 242, .32)');
      band.addColorStop(0.83, 'rgba(96, 82, 52, .02)');
      band.addColorStop(1, 'rgba(96, 82, 52, .14)');
      ctx.fillStyle = band;
      ctx.fillRect(x0 - 3, top, span + 6, bottom - top);

      if (this.paperGrain) {
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = this.paperGrain;
        ctx.fillRect(x0 - 3, top, span + 6, bottom - top);
        ctx.restore();
      }

      const fade = ctx.createLinearGradient(x0, 0, x1, 0);
      fade.addColorStop(0, 'rgba(28, 31, 24, 0)');
      fade.addColorStop(0.11, 'rgba(28, 31, 24, .46)');
      fade.addColorStop(0.5, 'rgba(28, 31, 24, .6)');
      fade.addColorStop(0.89, 'rgba(28, 31, 24, .46)');
      fade.addColorStop(1, 'rgba(28, 31, 24, 0)');

      ctx.globalCompositeOperation = 'multiply';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(84, 102, 94, .07)';
      ctx.lineWidth = 13;
      ctx.beginPath();
      for (let i = 0; i <= 120; i += 1) {
        const t = i / 120;
        const px = x0 + span * t;
        const py = mid + Math.sin(t * Math.PI * 6 + 0.6) * 3.4;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = fade;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i <= 120; i += 1) {
        const t = i / 120;
        const px = x0 + span * t;
        const py = mid - 4.2 + Math.sin(t * Math.PI * 7 + 0.4) * 2.1;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = fade;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 120; i += 1) {
        const t = i / 120;
        const px = x0 + span * t;
        const py = mid + 4.4 + Math.sin(t * Math.PI * 7 + 2.1) * 1.6;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const specks = [
        [x0 + 24, mid + 7, 1.1],
        [x0 + 38, mid - 6, 0.9],
        [x0 + 62, mid + 5, 0.8],
        [x1 - 26, mid - 7, 1.1],
        [x1 - 44, mid + 6, 0.9],
        [x1 - 68, mid - 5, 0.8]
      ];
      ctx.fillStyle = 'rgba(28, 31, 24, .38)';
      specks.forEach((speck) => {
        ctx.beginPath();
        ctx.arc(speck[0], speck[1], speck[2], 0, Math.PI * 2);
        ctx.fill();
      });

      const curl = (cx, dir) => {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 13, mid + 5.5);
        ctx.bezierCurveTo(cx + dir * 13, mid - 3.5, cx + dir * 4.5, mid - 7.5,
          cx + dir * 2, mid - 2);
        ctx.bezierCurveTo(cx + dir * 0, mid + 3, cx + dir * 6, mid + 4,
          cx + dir * 7, mid + 0.8);
        ctx.stroke();
      };
      ctx.strokeStyle = 'rgba(28, 31, 24, .42)';
      ctx.lineWidth = 1.1;
      curl(300 - 37, -1);
      curl(300 + 37, 1);

      ctx.globalCompositeOperation = 'source-over';
      const sealSize = 23;
      ctx.save();
      ctx.translate(300, mid);
      ctx.rotate(-0.055);
      ctx.shadowColor = 'rgba(74, 34, 22, .3)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;
      ctx.fillStyle = '#a0382a';
      roundRect(ctx, -sealSize / 2, -sealSize / 2, sealSize, sealSize, 3.5);
      ctx.fill();
      ctx.shadowColor = 'rgba(0, 0, 0, 0)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(250, 240, 222, .4)';
      ctx.lineWidth = 1;
      roundRect(ctx, -sealSize / 2 + 1.7, -sealSize / 2 + 1.7,
        sealSize - 3.4, sealSize - 3.4, 2.6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(252, 245, 230, .96)';
      ctx.font = '700 14px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('界', 0, 1.2);
      ctx.restore();
      ctx.restore();
    }

    drawShrines(ctx) {
      this.drawFoeShrine(ctx);
      this.drawTangShrine(ctx);
    }

    drawFoeShrine(ctx) {
      const x = C.FOE.x;
      const y = C.FOE.y;
      const ratio = Math.max(0, this.game.foeLife / this.game.maxFoeLife);
      const danger = ratio <= 0.28;
      const pulse = 0.4 + Math.sin(this.ambient * 2.6) * 0.1;
      ctx.save();
      ctx.translate(x, y);

      const halo = ctx.createRadialGradient(0, 2, 8, 0, 2, 38);
      halo.addColorStop(0, 'rgba(150, 44, 32, ' + (0.18 + pulse * 0.12) + ')');
      halo.addColorStop(0.58, 'rgba(110, 30, 22, .08)');
      halo.addColorStop(1, 'rgba(110, 30, 22, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 2, 38, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(38, 26, 20, .18)';
      ctx.beginPath();
      ctx.ellipse(0, 20, 22, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();

      const disc = ctx.createRadialGradient(-5, -6, 2, 0, 2, 19);
      disc.addColorStop(0, '#4a4034');
      disc.addColorStop(0.62, '#2a211b');
      disc.addColorStop(1, '#15100d');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(0, 2, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = danger ? 'rgba(206, 96, 74, .96)' : 'rgba(158, 58, 42, .92)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(201, 168, 96, ' + (0.45 + pulse * 0.2) + ')';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 2, 15.6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#f3e8d2';
      ctx.font = '900 14px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('唐', 0, 3);

      ctx.fillStyle = 'rgba(166, 54, 38, .96)';
      ctx.beginPath();
      ctx.arc(12, 12, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 232, 210, .6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f6ecdb';
      ctx.font = '700 6px ' + BRUSH;
      ctx.fillText('妖', 12, 12.6);

      ctx.strokeStyle = 'rgba(44, 32, 24, .24)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 2, 22.5, -Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = danger ? 'rgba(184, 73, 58, .96)' : 'rgba(138, 106, 66, .9)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 2, 22.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
      ctx.restore();
    }

    drawTangShrine(ctx) {
      const x = C.TANG.x;
      const y = C.TANG.y;
      const danger = this.game.life <= Math.max(3, this.game.maxLife * 0.3);
      const pulse = danger
        ? 0.45 + Math.sin(this.ambient * 7) * 0.28
        : 0.4 + Math.sin(this.ambient * 2) * 0.08;
      ctx.save();
      ctx.translate(x, y);

      const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 43);
      halo.addColorStop(0, 'rgba(206, 172, 96, ' + (0.18 + pulse * 0.12) + ')');
      halo.addColorStop(0.54, 'rgba(192, 156, 84, .07)');
      halo.addColorStop(1, 'rgba(192, 156, 84, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 43, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(44, 40, 28, .15)';
      ctx.beginPath();
      ctx.ellipse(0, 23, 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      const puffs = [
        [-16, 22, 10, 3.4], [-8, 20, 8.4, 3.8], [0, 23, 11.5, 4.2],
        [8, 20, 8.4, 3.8], [16, 22, 10, 3.4]
      ];
      ctx.fillStyle = 'rgba(252, 246, 232, .94)';
      ctx.beginPath();
      puffs.forEach((p) => ctx.ellipse(p[0], p[1], p[2], p[3], 0, 0, Math.PI * 2));
      ctx.fill();
      ctx.strokeStyle = 'rgba(184, 146, 78, .58)';
      ctx.lineWidth = 0.9;
      puffs.forEach((p) => {
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], p[2], p[3], 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.arc(-5, 17.5, 3.1, Math.PI * 0.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, 17.5, 3.1, Math.PI * 1.25, Math.PI * 2.75);
      ctx.stroke();

      ctx.fillStyle = 'rgba(253, 249, 239, .96)';
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(168, 132, 66, .92)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(214, 184, 116, .85)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, 17.4, 0, Math.PI * 2);
      ctx.stroke();

      const face = ctx.createRadialGradient(-5, -6, 3, 0, 0, 18);
      face.addColorStop(0, '#fffdf6');
      face.addColorStop(0.72, '#f7efdd');
      face.addColorStop(1, '#e2d4b8');
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.arc(0, 0, 15.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(64, 46, 26, .94)';
      ctx.font = '900 15px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('唐', 0, 1);

      const lifeRatio = Math.max(0, this.game.life / this.game.maxLife);
      ctx.strokeStyle = 'rgba(28, 35, 31, .18)';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, 0, 25.5, -Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = danger ? 'rgba(166, 58, 43, .95)' : 'rgba(150, 112, 52, .85)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 25.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
      ctx.stroke();
      ctx.restore();
    }

    drawSlots(ctx) {
      const cardSelected = Boolean(this.game.selectedCardId);
      const selectedCard = this.game.getCard(this.game.selectedCardId);
      const handCardSelected = Boolean(selectedCard && selectedCard.kind === 'card' &&
        this.game.hand.indexOf(selectedCard) !== -1);
      const draggingHero = this.game.getHero(this.game.draggingHeroId);
      const draggingDef = draggingHero ? HEROES[draggingHero.heroId] : null;

      this.game.cells.forEach((cell) => {
        if (cell.state !== 'open') return;
        const cardHere = this.game.getCardAtCell(cell.index);
        const heroHere = this.game.getHeroAtCell(cell.index);
        const hovered = this.game.hoverCell === cell.index;
        let valid = false;
        let target = false;
        if (!cardHere && !heroHere) {
          valid = cardSelected || Boolean(draggingHero &&
            this.game.canMoveHeroTo(draggingHero.id, cell.index));
        } else if (handCardSelected && cardHere &&
          this.game.pairRecipe(selectedCard.id, cardHere.id)) {
          valid = true;
          target = true;
        } else if (draggingHero && heroHere && heroHere.id !== draggingHero.id &&
          draggingDef && heroHere.heroId === draggingHero.heroId &&
          heroHere.tier === draggingHero.tier && heroHere.tier < C.MAX_TIER) {
          valid = true;
          target = true;
        }

        ctx.save();
        ctx.translate(cell.x, cell.y);
        const active = valid && (hovered || cardSelected || draggingHero);
        const pulse = 0.5 + Math.sin(this.ambient * 4 + cell.index) * 0.5;
        const size = cell.size - 16;
        const half = size / 2;
        if (target) {
          ctx.strokeStyle = 'rgba(232, 64, 50, ' + (0.62 + pulse * 0.32) + ')';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 4]);
          roundRect(ctx, -half, -half, size, size, 4);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (!cardHere && !heroHere) {
          if (active) {
            const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 46);
            glow.addColorStop(0, 'rgba(252, 248, 238, ' + (0.16 + pulse * 0.06) + ')');
            glow.addColorStop(1, 'rgba(252, 248, 238, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, 46, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = hovered ? 'rgba(252, 248, 238, .18)' : 'rgba(252, 248, 238, .1)';
            roundRect(ctx, -half, -half, size, size, 4);
            ctx.fill();
            ctx.strokeStyle = 'rgba(252, 248, 238, ' + (0.4 + pulse * 0.22) + ')';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([3, 4]);
            roundRect(ctx, -half + 1, -half + 1, size - 2, size - 2, 4);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          if (active) {
            ctx.fillStyle = 'rgba(252, 248, 238, .62)';
            ctx.font = '8px ' + BRUSH;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('阵', 0, 17);
          }
        }
        ctx.restore();
      });
    }

    drawCards(ctx) {
      const selectedCard = this.game.getCard(this.game.selectedCardId);
      const handCardSelected = Boolean(selectedCard && selectedCard.kind === 'card' &&
        this.game.hand.indexOf(selectedCard) !== -1);
      this.game.boardCards.forEach((card) => {
        const cell = this.game.getCell(card.cellIndex);
        if (!cell) return;
        const hero = HEROES[card.heroId];
        const selected = this.game.inspectedCardId === card.id;
        const hovered = this.game.hoverCell === cell.index;
        const pairable = handCardSelected &&
          Boolean(this.game.pairRecipe(selectedCard.id, card.id));
        const lean = ((card.cellIndex % 8) - 3.5) * 0.007;
        ctx.save();
        ctx.translate(cell.x, cell.y + (selected ? -4 : 0));
        ctx.rotate(lean);

        if (selected || hovered) {
          ctx.shadowColor = 'rgba(62, 54, 36, .4)';
          ctx.shadowBlur = selected ? 15 : 8;
        }
        ctx.fillStyle = 'rgba(44, 52, 44, .14)';
        roundRect(ctx, -25, -24, 50, 58, 8);
        ctx.fill();
        ctx.shadowBlur = 0;

        const paper = ctx.createLinearGradient(0, -29, 0, 29);
        paper.addColorStop(0, '#fbf6ea');
        paper.addColorStop(0.55, '#f2e8d2');
        paper.addColorStop(1, '#e2d3b4');
        ctx.fillStyle = paper;
        roundRect(ctx, -25, -30, 50, 56, 7);
        ctx.fill();
        ctx.strokeStyle = hero.color;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.fillStyle = hero.color;
        roundRect(ctx, -20, -26, 40, 3, 1.5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(44, 52, 44, .16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-19, 17);
        ctx.lineTo(19, 17);
        ctx.stroke();

        ctx.fillStyle = 'rgba(27, 34, 30, .94)';
        ctx.font = '900 28px ' + BRUSH;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(card.glyph, 0, -3);
        ctx.fillStyle = 'rgba(28, 35, 31, .55)';
        ctx.font = '7px ' + SANS;
        ctx.fillText(hero.short, 0, 22);
        if (pairable) {
          const pulse = 0.5 + Math.sin(this.ambient * 5 + card.cellIndex) * 0.5;
          ctx.strokeStyle = 'rgba(166, 58, 43, ' + (0.56 + pulse * 0.36) + ')';
          ctx.lineWidth = 2.3;
          ctx.setLineDash([6, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 36, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(18, -20, 8.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(249, 240, 218, .96)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(166, 58, 43, ' + (0.68 + pulse * 0.3) + ')';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = 'rgba(126, 42, 31, .96)';
          ctx.font = '900 8px ' + BRUSH;
          ctx.fillText('合', 18, -19.5);
        }
        ctx.restore();
      });
    }

    drawHeroFootprintBase(ctx, side, hero, def, active) {
      const indices = this.game.heroCells(hero);
      if (indices.length < 2) return;
      const cells = indices.map(function (index) {
        return side.cells.find(function (cell) { return cell.index === index; });
      }).filter(Boolean);
      if (cells.length < 2) return;
      const minX = Math.min.apply(null, cells.map(function (cell) {
        return cell.x - cell.size / 2;
      })) + 7;
      const maxX = Math.max.apply(null, cells.map(function (cell) {
        return cell.x + cell.size / 2;
      })) - 7;
      const minY = Math.min.apply(null, cells.map(function (cell) {
        return cell.y - cell.size / 2;
      })) + 9;
      const maxY = Math.max.apply(null, cells.map(function (cell) {
        return cell.y + cell.size / 2;
      })) - 9;
      const width = maxX - minX;
      const height = maxY - minY;
      ctx.save();
      const plate = ctx.createLinearGradient(minX, minY, minX, maxY);
      plate.addColorStop(0, 'rgba(252, 247, 234, .48)');
      plate.addColorStop(1, this.hexToRgba(def.color, .12));
      ctx.fillStyle = plate;
      roundRect(ctx, minX, minY, width, height, 9);
      ctx.fill();
      ctx.strokeStyle = active
        ? 'rgba(166, 58, 43, .82)'
        : 'rgba(170, 132, 64, .62)';
      ctx.lineWidth = active ? 1.8 : 1.3;
      roundRect(ctx, minX, minY, width, height, 9);
      ctx.stroke();
      ctx.strokeStyle = active
        ? 'rgba(166, 58, 43, .34)'
        : 'rgba(170, 132, 64, .28)';
      ctx.lineWidth = 0.9;
      ctx.setLineDash([5, 4]);
      roundRect(ctx, minX + 3.2, minY + 3.2, width - 6.4, height - 6.4, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = active ? 'rgba(126, 42, 31, .82)' : 'rgba(112, 82, 38, .58)';
      ctx.font = '900 8px ' + SANS;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('双格', minX + 9, minY + 10);
      ctx.restore();
    }

    drawMergedHeroPlaque(ctx, side, hero, def, stats, flags) {
      const indices = this.game.heroCells(hero);
      const cells = indices.map(function (index) {
        return side.cells.find(function (cell) { return cell.index === index; });
      }).filter(Boolean);
      if (cells.length < 2) return;
      const size = cells[0].size || 64;
      const minX = Math.min.apply(null, cells.map(function (c) { return c.x; }));
      const maxX = Math.max.apply(null, cells.map(function (c) { return c.x; }));
      const minY = Math.min.apply(null, cells.map(function (c) { return c.y; }));
      const maxY = Math.max.apply(null, cells.map(function (c) { return c.y; }));
      const horizontal = (maxX - minX) >= (maxY - minY);
      const w = (horizontal ? (maxX - minX) + size : size) - 12;
      const h = (horizontal ? size : (maxY - minY) + size) - 12;
      const halfW = w / 2;
      const halfH = h / 2;
      const radius = 11;

      ctx.save();
      ctx.globalAlpha = flags.dragged ? 0.25 : (side.foe ? 0.94 : 1);
      ctx.translate(hero.x, hero.y);
      if (flags.feared) {
        ctx.translate(
          Math.sin(this.ambient * 31 + hero.x) * 1.5,
          Math.cos(this.ambient * 27 + hero.y) * 1
        );
      }
      if (side.foe) ctx.scale(0.94, 0.94);

      ctx.fillStyle = 'rgba(44, 40, 28, .16)';
      roundRect(ctx, -halfW + 2, -halfH + 6, w, h, radius);
      ctx.fill();

      if (flags.mergeTarget) {
        const pulse = 0.6 + Math.sin(this.ambient * 6) * 0.24;
        ctx.strokeStyle = 'rgba(166, 58, 43, ' + pulse + ')';
        ctx.lineWidth = 3;
        roundRect(ctx, -halfW - 3, -halfH - 3, w + 6, h + 6, radius + 3);
        ctx.stroke();
      }
      if (flags.soloTarget) {
        const pulse = 0.5 + Math.sin(this.ambient * 5 + hero.x * 0.03) * 0.3;
        ctx.strokeStyle = 'rgba(166, 58, 43, ' + pulse + ')';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 3]);
        roundRect(ctx, -halfW - 2, -halfH - 2, w + 4, h + 4, radius + 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(249, 240, 218, .96)';
        roundRect(ctx, -18, -halfH - 18, 36, 14, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(166, 58, 43, .88)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(126, 42, 31, .96)';
        ctx.font = '900 8px ' + BRUSH;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('升阶', 0, -halfH - 11);
      }

      if (flags.selected || flags.inspected) {
        ctx.shadowColor = this.hexToRgba(def.color, 0.55);
        ctx.shadowBlur = 16;
      }
      const plate = ctx.createLinearGradient(0, -halfH, 0, halfH);
      plate.addColorStop(0, '#fffdf6');
      plate.addColorStop(0.5, '#f8efd9');
      plate.addColorStop(1, '#e6d3a9');
      ctx.fillStyle = plate;
      roundRect(ctx, -halfW, -halfH, w, h, radius);
      ctx.fill();
      ctx.shadowBlur = 0;

      const tint = ctx.createLinearGradient(0, -halfH, 0, halfH);
      tint.addColorStop(0, this.hexToRgba(def.color, 0.16));
      tint.addColorStop(0.55, this.hexToRgba(def.color, 0.05));
      tint.addColorStop(1, this.hexToRgba(def.color, 0.16));
      ctx.fillStyle = tint;
      roundRect(ctx, -halfW, -halfH, w, h, radius);
      ctx.fill();

      ctx.strokeStyle = flags.selected || flags.inspected
        ? 'rgba(166, 58, 43, .92)'
        : 'rgba(198, 158, 74, .98)';
      ctx.lineWidth = flags.selected || flags.inspected ? 3 : 2.6;
      roundRect(ctx, -halfW, -halfH, w, h, radius);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 250, 235, .92)';
      ctx.lineWidth = 1.1;
      roundRect(ctx, -halfW + 3, -halfH + 3, w - 6, h - 6, radius - 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(140, 104, 48, .32)';
      ctx.lineWidth = 0.9;
      roundRect(ctx, -halfW + 5.4, -halfH + 5.4, w - 10.8, h - 10.8, radius - 5);
      ctx.stroke();

      if (hero.tier >= 3) {
        ctx.strokeStyle = hero.tier >= 5
          ? 'rgba(178, 52, 32, .95)'
          : 'rgba(201, 168, 96, .9)';
        ctx.lineWidth = hero.tier >= 4 ? 2 : 1.4;
        ctx.setLineDash([5, 4]);
        roundRect(ctx, -halfW - 5, -halfH - 5, w + 10, h + 10, radius + 5);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const label = def.short || def.seal || '';
      const chars = label.split('');
      const textGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
      textGrad.addColorStop(0, def.dark);
      textGrad.addColorStop(0.55, def.color);
      textGrad.addColorStop(1, def.dark);
      ctx.fillStyle = textGrad;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + (horizontal ? 34 : 32) + 'px ' + BRUSH;
      ctx.shadowColor = 'rgba(201, 168, 96, .5)';
      ctx.shadowBlur = 6;
      if (horizontal) {
        const gap = Math.min(30, halfW - 16);
        const start = -((chars.length - 1) * gap) / 2;
        for (let ci = 0; ci < chars.length; ci += 1) {
          ctx.fillText(chars[ci], start + ci * gap, 3);
        }
      } else {
        const gap = Math.min(30, halfH - 16);
        const start = -((chars.length - 1) * gap) / 2;
        for (let ci = 0; ci < chars.length; ci += 1) {
          ctx.fillText(chars[ci], 0, start + ci * gap + 3);
        }
      }
      ctx.shadowBlur = 0;

      const cls = CLASSES[def.cls];
      ctx.beginPath();
      ctx.arc(-halfW + 1, -halfH + 1, 8.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 245, 232, .96)';
      ctx.fill();
      ctx.strokeStyle = cls.color;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = cls.color;
      ctx.font = '900 9px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cls.icon, -halfW + 1, -halfH + 1.6);

      ctx.beginPath();
      ctx.arc(halfW - 1, -halfH + 1, 9, 0, Math.PI * 2);
      ctx.fillStyle = hero.tier >= 3 ? '#8f2b1e' : '#2b2f26';
      ctx.fill();
      ctx.strokeStyle = hero.tier >= 3
        ? 'rgba(236, 208, 140, .98)'
        : 'rgba(206, 184, 132, .82)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#f6eed6';
      ctx.font = '900 10px ' + BRUSH;
      ctx.fillText(String(hero.tier), halfW - 1, -halfH + 1.6);

      if (flags.feared) {
        ctx.fillStyle = 'rgba(78, 58, 112, .34)';
        roundRect(ctx, -halfW, -halfH, w, h, radius);
        ctx.fill();
        ctx.strokeStyle = 'rgba(126, 96, 170, .92)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 4]);
        roundRect(ctx, -halfW - 2, -halfH - 2, w + 4, h + 4, radius + 2);
        ctx.stroke();
        ctx.setLineDash([]);
        const remain = Math.max(0, hero.fearUntil - this.game.time) / C.FEAR_TIME;
        ctx.fillStyle = 'rgba(58, 42, 88, .9)';
        roundRect(ctx, halfW - 14, halfH - 13, 28, 13, 6);
        ctx.fill();
        ctx.fillStyle = '#f2ebff';
        ctx.font = '900 8px ' + BRUSH;
        ctx.fillText('惧 ' + Math.ceil(remain * C.FEAR_TIME), halfW - 1, halfH - 6);
      }

      if (hero.cooldown > 0 && this.game.phase === 'active') {
        const progress = 1 - Math.min(1, hero.cooldown / stats.interval);
        ctx.fillStyle = 'rgba(28, 35, 31, .12)';
        roundRect(ctx, -halfW + 6, halfH - 8, w - 12, 3.2, 2);
        ctx.fill();
        ctx.fillStyle = this.hexToRgba(def.color, 0.92);
        roundRect(ctx, -halfW + 6, halfH - 8, (w - 12) * progress, 3.2, 2);
        ctx.fill();
      }

      ctx.restore();
    }

    drawHeroes(ctx) {
      const selectedHero = this.game.getHero(this.game.selectedHeroId);
      if (selectedHero) {
        const stats = this.game.heroStats(selectedHero);
        ctx.save();
        ctx.fillStyle = 'rgba(44, 52, 44, .04)';
        ctx.strokeStyle = 'rgba(44, 52, 44, .26)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.arc(selectedHero.x, selectedHero.y, stats.range, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      const draggingHero = this.game.getHero(this.game.draggingHeroId);
      const selectedCard = this.game.getCard(this.game.selectedCardId);
      const handCardSelected = Boolean(selectedCard && selectedCard.kind === 'card' &&
        this.game.hand.indexOf(selectedCard) !== -1);
      [this.game.player, this.game.foe].forEach((side) => {
      side.heroes.forEach((hero) => {
        const def = HEROES[hero.heroId];
        const stats = this.game.heroStats(hero);
        const selected = !side.foe && this.game.selectedHeroId === hero.id;
        const inspected = !side.foe && this.game.inspectedHeroId === hero.id;
        const dragged = !side.foe && this.game.draggingHeroId === hero.id;
        this.drawHeroFootprintBase(ctx, side, hero, def, selected || inspected);
        const mergeTarget = !side.foe && draggingHero && draggingHero.id !== hero.id &&
          this.game.canMerge(draggingHero.id, hero.id);
        const soloTarget = !side.foe && handCardSelected && hero.tier === 1 &&
          Boolean(this.game.soloUpgradeDef(selectedCard.id, hero.id));
        const feared = hero.fearUntil > this.game.time;
        if (def.glyphs && def.glyphs.length >= 2) {
          this.drawMergedHeroPlaque(ctx, side, hero, def, stats, {
            selected: selected,
            inspected: inspected,
            dragged: dragged,
            mergeTarget: mergeTarget,
            soloTarget: soloTarget,
            feared: feared
          });
          return;
        }
        ctx.save();
        ctx.globalAlpha = dragged ? 0.25 : (side.foe ? 0.94 : 1);
        ctx.translate(hero.x, hero.y);
        if (feared) {
          ctx.translate(
            Math.sin(this.ambient * 31 + hero.x) * 1.5,
            Math.cos(this.ambient * 27 + hero.y) * 1
          );
        }
        if (side.foe) ctx.scale(0.94, 0.94);

        if (mergeTarget) {
          const pulse = 0.65 + Math.sin(this.ambient * 6) * 0.25;
          ctx.strokeStyle = 'rgba(166, 58, 43, ' + pulse + ')';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 36, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (soloTarget) {
          const pulse = 0.52 + Math.sin(this.ambient * 5 + hero.x * 0.03) * 0.3;
          ctx.strokeStyle = 'rgba(166, 58, 43, ' + pulse + ')';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 38, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(249, 240, 218, .96)';
          roundRect(ctx, -18, -74, 36, 14, 7);
          ctx.fill();
          ctx.strokeStyle = 'rgba(166, 58, 43, .88)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(126, 42, 31, .96)';
          ctx.font = '900 8px ' + BRUSH;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('升阶', 0, -66.5);
        }

        ctx.fillStyle = 'rgba(44, 40, 28, .14)';
        ctx.beginPath();
        ctx.ellipse(0, 27, 30, 8.4, 0, 0, Math.PI * 2);
        ctx.fill();

        const breath = 0.5 + Math.sin(this.ambient * 2.2 + hero.x * 0.03 + hero.y * 0.05) * 0.5;
        const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 46);
        aura.addColorStop(0, 'rgba(208, 172, 98, ' + (0.12 + breath * 0.08) + ')');
        aura.addColorStop(0.58, this.hexToRgba(def.color, 0.09));
        aura.addColorStop(1, this.hexToRgba(def.color, 0));
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 46, 0, Math.PI * 2);
        ctx.fill();

        const puffs = [
          [-16, 22, 10, 3.2], [-8, 20, 8.4, 3.6], [0, 23, 11, 4],
          [8, 20, 8.4, 3.6], [16, 22, 10, 3.2]
        ];
        ctx.fillStyle = 'rgba(252, 247, 234, .9)';
        ctx.beginPath();
        puffs.forEach((p) => ctx.ellipse(p[0], p[1], p[2], p[3], 0, 0, Math.PI * 2));
        ctx.fill();
        ctx.strokeStyle = 'rgba(184, 146, 78, .5)';
        ctx.lineWidth = 0.8;
        puffs.forEach((p) => {
          ctx.beginPath();
          ctx.ellipse(p[0], p[1], p[2], p[3], 0, 0, Math.PI * 2);
          ctx.stroke();
        });

        if (selected || inspected) {
          ctx.shadowColor = this.hexToRgba(def.color, 0.5);
          ctx.shadowBlur = 16;
        }
        const seal = ctx.createRadialGradient(-9, -10, 3, 0, 0, 31);
        seal.addColorStop(0, '#fffdf6');
        seal.addColorStop(0.58, '#f8f1df');
        seal.addColorStop(0.88, '#eddfc2');
        seal.addColorStop(1, '#d8c49f');
        ctx.fillStyle = seal;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();

        const tint = ctx.createRadialGradient(9, 14, 2, 8, 10, 33);
        tint.addColorStop(0, this.hexToRgba(def.color, 0.3));
        tint.addColorStop(0.66, this.hexToRgba(def.color, 0.1));
        tint.addColorStop(1, this.hexToRgba(def.color, 0));
        ctx.fillStyle = tint;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = 'rgba(32, 24, 16, .2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 31.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = selected || inspected ? 'rgba(166, 58, 43, .92)' : 'rgba(170, 132, 64, .95)';
        ctx.lineWidth = selected || inspected ? 2.6 : 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 30.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(238, 214, 156, .9)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.arc(0, 0, 26.6, 0, Math.PI * 2);
        ctx.stroke();

        if (feared) {
          const remain = Math.max(0, hero.fearUntil - this.game.time) / C.FEAR_TIME;
          ctx.fillStyle = 'rgba(78, 58, 112, .42)';
          ctx.beginPath();
          ctx.arc(0, 0, 30, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(126, 96, 170, .9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 42, -Math.PI / 2, -Math.PI / 2 + remain * Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(126, 96, 170, .24)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, 36, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const tier = hero.tier;
        if (tier >= 2) {
          const legendary = tier >= 3;
          ctx.strokeStyle = tier >= 5
            ? 'rgba(178, 52, 32, .98)'
            : legendary ? 'rgba(201, 168, 96, .95)' : this.hexToRgba(def.color, 0.78);
          ctx.lineWidth = tier >= 5 ? 3.8 : tier >= 4 ? 3.3 : legendary ? 3 : 2;
          ctx.beginPath();
          ctx.arc(0, 0, 34, 0, Math.PI * 2);
          ctx.stroke();
          if (legendary) {
            ctx.strokeStyle = 'rgba(246, 230, 184, .7)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, 0, 31.2, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (tier >= 4) {
            ctx.strokeStyle = tier >= 5 ? 'rgba(246, 214, 132, .92)' : 'rgba(201, 168, 96, .58)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(0, 0, 37.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        const heroLabel = Array.isArray(def.glyphs) && def.glyphs.length >= 2
          ? def.short
          : def.seal;
        ctx.fillStyle = def.dark;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (heroLabel.length > 1) {
          const fs = heroLabel.length >= 3 ? 14 : 18;
          const gap = fs + 1.6;
          const start = -((heroLabel.length - 1) * gap) / 2;
          ctx.font = '900 ' + fs + 'px ' + BRUSH;
          for (let gi = 0; gi < heroLabel.length; gi += 1) {
            ctx.fillText(heroLabel.charAt(gi), start + gi * gap, 1);
          }
        } else {
          ctx.font = '900 27px ' + BRUSH;
          ctx.fillText(heroLabel, 0, 1);
        }

        const badgeW = tier >= 4 ? 46 : tier >= 3 ? 42 : 38;
        const badgeH = tier >= 4 ? 17 : tier >= 3 ? 16 : 15;
        const badgeX = -badgeW / 2;
        const badgeY = 30;
        ctx.save();
        if (tier >= 3) {
          ctx.shadowColor = 'rgba(201, 168, 96, .85)';
          ctx.shadowBlur = 11;
        }
        ctx.fillStyle = tier >= 5 ? '#7d1f16' : tier >= 3 ? '#8f2b1e' : '#2b2f26';
        roundRect(ctx, badgeX, badgeY, badgeW, badgeH, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = tier >= 3
          ? 'rgba(236, 208, 140, .98)'
          : 'rgba(206, 184, 132, .82)';
        ctx.lineWidth = tier >= 3 ? 1.8 : 1;
        ctx.stroke();
        if (tier >= 3) {
          roundRect(ctx, badgeX + 2.2, badgeY + 2.2, badgeW - 4.4, badgeH - 4.4, 5);
          ctx.strokeStyle = 'rgba(250, 232, 186, .55)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        if (tier >= 4) {
          roundRect(ctx, badgeX - 1.6, badgeY - 1.6, badgeW + 3.2, badgeH + 3.2, 8);
          ctx.strokeStyle = tier >= 5 ? 'rgba(255, 226, 160, .92)' : 'rgba(236, 208, 140, .6)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.fillStyle = tier >= 3 ? '#fff6df' : '#f2e8d0';
        ctx.font = '900 ' + (tier >= 4 ? 11 : 10) + 'px ' + BRUSH;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tier + ' 阶', badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
        ctx.restore();

        const cls = CLASSES[def.cls];
        ctx.beginPath();
        ctx.arc(23, -23, 8.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 245, 232, .96)';
        ctx.fill();
        ctx.strokeStyle = cls.color;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = cls.color;
        ctx.font = '900 9px ' + BRUSH;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cls.icon, 23, -22.4);

        if (feared) {
          ctx.beginPath();
          ctx.arc(-23, -23, 8.4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(58, 42, 88, .92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(206, 186, 236, .9)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#f2ebff';
          ctx.font = '900 9px ' + BRUSH;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('惧', -23, -22.4);
        }

        if (hero.cooldown > 0 && this.game.phase === 'active') {
          const progress = 1 - Math.min(1, hero.cooldown / stats.interval);
          ctx.strokeStyle = 'rgba(28, 35, 31, .38)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 33, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
          ctx.stroke();
        }

        if (hero.specialCooldown > 0 && stats.skillCd > 0) {
          const ready = 1 - Math.min(1, hero.specialCooldown / stats.skillCd);
          ctx.strokeStyle = 'rgba(28, 35, 31, .16)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 38, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = this.hexToRgba(cls.color, 0.9);
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, 38, -Math.PI / 2, -Math.PI / 2 + ready * Math.PI * 2);
          ctx.stroke();
          ctx.lineCap = 'butt';
        }

        ctx.restore();
      });
      });
    }

    drawEnemies(ctx) {
      const now = this.game.time;
      const all = this.game.player.enemies.concat(this.game.foe.enemies);
      all.forEach((enemy) => {
        if (!enemy.alive) return;
        const radius = enemy.radius;
        const bob = Math.sin(enemy.age * 5 + radius) * 1.4;
        const slowed = enemy.slowUntil > now;
        const stunned = enemy.stunUntil > now;
        const hpRatio = Math.max(0, enemy.hp / enemy.maxHp);
        const flash = Math.max(0, enemy.hitFlash / 0.18);

        ctx.save();
        ctx.translate(enemy.x, enemy.y + bob);

        if (enemy.boss) {
          const aura = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 2.3);
          aura.addColorStop(0, 'rgba(166, 58, 43, .18)');
          aura.addColorStop(0.55, 'rgba(120, 46, 36, .08)');
          aura.addColorStop(1, 'rgba(140, 37, 29, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 2.3, 0, Math.PI * 2);
          ctx.fill();

          const fearR = C.FEAR_RADIUS;
          const pulse = Math.max(0, (enemy.fearPulse || 0) / 0.55);
          ctx.strokeStyle = 'rgba(124, 92, 160, ' + (0.24 + pulse * 0.5) + ')';
          ctx.lineWidth = 1.2 + pulse * 2;
          ctx.setLineDash([6, 9]);
          ctx.beginPath();
          ctx.arc(0, 0, fearR, this.ambient * 0.5, this.ambient * 0.5 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (pulse > 0) {
            ctx.strokeStyle = 'rgba(150, 118, 196, ' + (pulse * 0.75) + ')';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, radius + (fearR - radius) * (1 - pulse), 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        ctx.fillStyle = 'rgba(44, 52, 44, .16)';
        ctx.beginPath();
        ctx.ellipse(0, radius * 0.82, radius * 1.05, radius * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(enemy.angle);
        ctx.fillStyle = this.hexToRgba(enemy.color, 0.5);
        ctx.beginPath();
        ctx.moveTo(-radius * 0.4, -radius * 0.26);
        ctx.lineTo(-radius * 0.95, 0);
        ctx.lineTo(-radius * 0.4, radius * 0.26);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const body = ctx.createRadialGradient(
          -radius * 0.32, -radius * 0.38, radius * 0.15,
          0, 0, radius * 1.08
        );
        body.addColorStop(0, '#e9ede2');
        body.addColorStop(0.32, enemy.color);
        body.addColorStop(1, '#2a322b');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = enemy.boss ? 'rgba(166, 58, 43, .85)' : 'rgba(28, 35, 31, .3)';
        ctx.lineWidth = enemy.boss ? 2.2 : 1.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(28, 35, 31, .3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        if (stunned) {
          const spin = this.ambient * 5;
          for (let i = 0; i < 3; i += 1) {
            const angle = spin + i * Math.PI * 2 / 3;
            const sx = Math.cos(angle) * radius * 0.9;
            const sy = -radius * 1.15 + Math.sin(angle) * 3;
            ctx.fillStyle = 'rgba(138, 106, 66, .9)';
            ctx.beginPath();
            ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (slowed) {
          ctx.strokeStyle = 'rgba(110, 191, 190, .7)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, radius + 4, this.ambient, this.ambient + Math.PI * 1.7);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = enemy.boss ? '#fbf5e7' : 'rgba(249, 244, 232, .94)';
        ctx.font = '900 ' + Math.round(radius * 1.08) + 'px ' + BRUSH;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(enemy.glyph, 0, radius * 0.04);

        if (flash > 0) {
          ctx.fillStyle = 'rgba(255, 253, 246, ' + (flash * 0.55) + ')';
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.fill();
        }

        const barWidth = enemy.boss ? 50 : Math.max(28, radius * 1.9);
        const barHeight = enemy.boss ? 6 : 4;
        const barY = -radius - (enemy.boss ? 19 : 13);
        ctx.fillStyle = 'rgba(44, 52, 44, .3)';
        roundRect(ctx, -barWidth / 2 - 1, barY - 1, barWidth + 2, barHeight + 2, 3);
        ctx.fill();
        const barColor = hpRatio > 0.55 ? '#5c6b52' : hpRatio > 0.28 ? '#a8823f' : '#a63a2b';
        ctx.fillStyle = barColor;
        roundRect(ctx, -barWidth / 2, barY, barWidth * hpRatio, barHeight, 2);
        ctx.fill();
        if (enemy.boss) {
          ctx.fillStyle = 'rgba(28, 35, 31, .78)';
          ctx.font = '700 8px ' + BRUSH;
          ctx.textAlign = 'center';
          ctx.fillText('妖王', 0, barY - 7);
        }

        if (enemy.burnUntil > now) {
          for (let i = 0; i < 3; i += 1) {
            const angle = this.ambient * 2.4 + i * 2.1;
            const rise = (this.ambient * 26 + i * 9) % 22;
            ctx.fillStyle = 'rgba(154, 74, 34, ' + (0.55 - rise / 44) + ')';
            ctx.beginPath();
            ctx.arc(Math.cos(angle) * radius * 0.7,
              -radius * 0.7 - rise, 1.8 + (i % 2), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      });
    }

    drawEffects(ctx) {
      this.effects.forEach((effect) => {
        const localAge = effect.age - (effect.delay || 0);
        if (localAge < 0) return;
        const progress = Math.min(1, localAge / effect.duration);
        const eased = easeOutCubic(progress);
        const fade = 1 - progress;
        if (effect.type === 'attack') {
          this.drawAttackEffect(ctx, effect, progress, fade);
        } else if (effect.type === 'skill') {
          this.drawSkillEffect(ctx, effect, progress, eased, fade);
        } else if (effect.type === 'ring') {
          ctx.save();
          ctx.globalCompositeOperation = 'multiply';
          ctx.strokeStyle = this.hexToRgba(effect.color || INK.ochre, fade * 0.8);
          ctx.lineWidth = 2.5 * fade + 0.5;
          ctx.beginPath();
          ctx.arc(effect.x, effect.y, 12 + (effect.radius || 42) * eased, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (effect.type === 'merge') {
          this.drawMergeEffect(ctx, effect, progress, eased, fade);
        } else if (effect.type === 'upgrade') {
          ctx.save();
          ctx.translate(effect.x, effect.y);
          ctx.globalCompositeOperation = 'multiply';
          ctx.strokeStyle = this.hexToRgba(effect.color || INK.ochre, fade * 0.9);
          ctx.lineWidth = 2.4 * fade + 0.5;
          for (let i = 0; i < 3; i += 1) {
            const size = 8 + eased * (34 + i * 13);
            ctx.save();
            ctx.rotate(Math.PI / 4 + i * 0.35);
            ctx.strokeRect(-size, -size, size * 2, size * 2);
            ctx.restore();
          }
          ctx.fillStyle = this.hexToRgba('#8a6a42', fade * 0.32);
          ctx.beginPath();
          ctx.arc(0, 0, 5 + eased * 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (effect.type === 'heal') {
          ctx.save();
          ctx.translate(effect.x, effect.y);
          ctx.globalCompositeOperation = 'multiply';
          for (let i = 0; i < 3; i += 1) {
            const radius = 20 + eased * (42 + i * 17);
            ctx.strokeStyle = 'rgba(92, 107, 82, ' + (fade * 0.5) + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
          for (let i = 0; i < 5; i += 1) {
            const angle = i * 1.26 + this.ambient;
            const radius = 16 + eased * 34;
            ctx.fillStyle = 'rgba(92, 107, 82, ' + (fade * 0.6) + ')';
            ctx.beginPath();
            ctx.arc(Math.cos(angle) * radius, Math.sin(angle) * radius - eased * 26, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else if (effect.type === 'reach') {
          ctx.save();
          ctx.translate(effect.x, effect.y);
          ctx.strokeStyle = 'rgba(166, 58, 43, ' + (fade * 0.85) + ')';
          ctx.lineWidth = 3 * fade + 1;
          ctx.beginPath();
          ctx.arc(0, 0, 30 + eased * (effect.boss ? 92 : 64), 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(120, 37, 27, ' + (fade * 0.6) + ')';
          ctx.lineWidth = 1.4;
          for (let i = 0; i < 7; i += 1) {
            const angle = i * Math.PI * 2 / 7 + 0.3;
            const inner = 26 + eased * 22;
            const outer = 34 + eased * 66;
            ctx.beginPath();
            ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
            ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
            ctx.stroke();
          }
          ctx.restore();
        } else if (effect.type === 'ultimate') {
          this.drawUltimateEffect(ctx, effect, progress, eased, fade);
        } else if (effect.type === 'counter') {
          this.drawCounterEffect(ctx, effect, progress, eased, fade);
        } else if (effect.type === 'retaliate') {
          this.drawRetaliateEffect(ctx, effect, progress, eased, fade);
        }
      });
    }

    drawCounterEffect(ctx, effect, progress, eased, fade) {
      const points = effect.points;
      if (!points || points.length === 0) return;
      const last = points.length - 1;
      const headIndex = Math.max(0, Math.min(last, Math.floor((1 - progress) * last)));
      const head = points[headIndex];
      const target = effect.target;

      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const trail = 46;
      for (let i = 0; i < trail; i += 1) {
        const index = headIndex + i;
        if (index > last) break;
        const point = points[index];
        const strength = 1 - i / trail;
        ctx.fillStyle = 'rgba(150, 48, 36, ' + (0.44 * strength * fade) + ')';
        ctx.beginPath();
        ctx.arc(point.x, point.y, 2 + strength * 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      const flare = 1 + Math.sin(this.ambient * 18) * 0.15;
      ctx.fillStyle = 'rgba(120, 37, 27, ' + (0.9 * fade) + ')';
      ctx.beginPath();
      ctx.arc(head.x, head.y, (5 + eased * 4) * flare, 0, Math.PI * 2);
      ctx.fill();

      const beam = Math.max(0, (progress - 0.55) / 0.45);
      if (beam > 0) {
        const glow = ctx.createLinearGradient(head.x, head.y, target.x, target.y);
        glow.addColorStop(0, 'rgba(166, 58, 43, ' + (0.9 * beam * fade) + ')');
        glow.addColorStop(0.7, 'rgba(120, 37, 27, ' + (0.55 * beam * fade) + ')');
        glow.addColorStop(1, 'rgba(166, 58, 43, 0)');
        ctx.strokeStyle = glow;
        ctx.lineWidth = 2 + 9 * beam;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(166, 58, 43, ' + (0.5 * fade) + ')';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(target.x, target.y, 24 + eased * 52, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawRetaliateEffect(ctx, effect, progress, eased, fade) {
      const source = effect.source;
      const target = effect.target;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.lineCap = 'round';

      const glow = ctx.createLinearGradient(source.x, source.y, target.x, target.y);
      glow.addColorStop(0, 'rgba(27, 34, 30, ' + (0.6 * fade) + ')');
      glow.addColorStop(0.65, 'rgba(44, 52, 44, ' + (0.45 * fade) + ')');
      glow.addColorStop(1, 'rgba(166, 58, 43, ' + (0.85 * fade) + ')');
      ctx.strokeStyle = glow;
      ctx.lineWidth = 3 + 8 * (1 - eased);
      ctx.beginPath();
      ctx.moveTo(source.x, source.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();

      for (let i = 0; i < 3; i += 1) {
        const t = Math.min(1, progress * 1.4 + i * 0.18);
        const px = source.x + (target.x - source.x) * t;
        const py = source.y + (target.y - source.y) * t + Math.sin(t * 9 + i) * 16;
        ctx.fillStyle = 'rgba(166, 58, 43, ' + (fade * 0.6) + ')';
        ctx.beginPath();
        ctx.arc(px, py, 2.6 + i, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(120, 37, 27, ' + (0.7 * fade) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(target.x, target.y - 18, 20 + eased * 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawAttackEffect(ctx, effect, progress, fade) {
      const color = this.attackColor(effect.style);
      const source = effect.source;
      const primary = effect.primary || source;
      const hits = effect.hits && effect.hits.length ? effect.hits : [primary];
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.lineCap = 'round';

      if (effect.style === 'wukong') {
        ctx.strokeStyle = this.hexToRgba(color, fade * 0.95);
        ctx.lineWidth = 5 * fade + 1;
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        ctx.lineTo(primary.x, primary.y);
        ctx.stroke();
        const angle = Math.atan2(primary.y - source.y, primary.x - source.x);
        ctx.strokeStyle = this.hexToRgba('#a98a5d', fade * 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(primary.x, primary.y, 15 + 26 * easeOutCubic(progress),
          angle - 1.1, angle + 1.1);
        ctx.stroke();
      } else if (effect.style === 'bajie') {
        ctx.strokeStyle = this.hexToRgba(color, fade * 0.9);
        ctx.lineWidth = 6 * fade + 1;
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        ctx.lineTo(primary.x, primary.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(138, 106, 66, ' + (fade * 0.6) + ')';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 2; i += 1) {
          ctx.beginPath();
          ctx.arc(primary.x, primary.y, 12 + i * 14 + easeOutCubic(progress) * 44, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (effect.style === 'shaseng') {
        hits.forEach((hit, index) => {
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.8);
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          const midX = (source.x + hit.x) / 2;
          const midY = (source.y + hit.y) / 2 - 18 - index * 4;
          ctx.moveTo(source.x, source.y);
          ctx.quadraticCurveTo(midX, midY, hit.x, hit.y);
          ctx.stroke();
        });
      } else if (effect.style === 'bailong') {
        hits.forEach((hit) => {
          const angle = Math.atan2(hit.y - source.y, hit.x - source.x);
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.9);
          ctx.lineWidth = 2;
          for (let i = -1; i <= 1; i += 1) {
            const offset = i * 3;
            ctx.beginPath();
            ctx.moveTo(source.x + Math.cos(angle + Math.PI / 2) * offset,
              source.y + Math.sin(angle + Math.PI / 2) * offset);
            ctx.lineTo(hit.x + Math.cos(angle + Math.PI / 2) * offset,
              hit.y + Math.sin(angle + Math.PI / 2) * offset);
            ctx.stroke();
          }
        });
      } else if (effect.style === 'nezha') {
        hits.forEach((hit, index) => {
          const angle = Math.atan2(hit.y - source.y, hit.x - source.x);
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.85);
          ctx.lineWidth = 3 * fade + 1;
          ctx.beginPath();
          ctx.moveTo(source.x, source.y);
          ctx.quadraticCurveTo(
            (source.x + hit.x) / 2 + Math.cos(angle + 1.2) * (14 + index * 6),
            (source.y + hit.y) / 2 + Math.sin(angle + 1.2) * (14 + index * 6),
            hit.x, hit.y
          );
          ctx.stroke();
        });
      } else if (effect.style === 'guanyin') {
        hits.forEach((hit, index) => {
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.8);
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i <= 16; i += 1) {
            const t = i / 16;
            const x = source.x + (hit.x - source.x) * t;
            const y = source.y + (hit.y - source.y) * t +
              Math.sin(t * Math.PI * 3 + index) * 7;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        });
      }

      hits.forEach((hit) => {
        const radius = 5 + easeOutCubic(progress) * 17;
        ctx.strokeStyle = this.hexToRgba(color, fade * 0.65);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();
    }

    drawSkillEffect(ctx, effect, progress, eased, fade) {
      const color = effect.color || this.attackColor(effect.style);
      const source = effect.source;
      const primary = effect.primary || source;
      const hits = effect.hits && effect.hits.length ? effect.hits : [primary];
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.lineCap = 'round';

      for (let i = 0; i < 2; i += 1) {
        ctx.strokeStyle = this.hexToRgba(color, fade * (0.32 - i * 0.1));
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(source.x, source.y, 16 + eased * (34 + i * 18), 0, Math.PI * 2);
        ctx.stroke();
      }

      if (effect.skillType === 'smash') {
        ctx.strokeStyle = this.hexToRgba(color, fade * 0.9);
        ctx.lineWidth = 5 * fade + 2;
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        ctx.lineTo(primary.x, primary.y);
        ctx.stroke();
        ctx.fillStyle = this.hexToRgba(color, fade * 0.55);
        roundRect(ctx, primary.x - 5, primary.y - 78 + eased * 44, 10, 78, 5);
        ctx.fill();
        ctx.strokeStyle = this.hexToRgba('#c9a860', fade * 0.85);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(primary.x, primary.y, 18 + eased * 58, 0, Math.PI * 2);
        ctx.stroke();
      } else if (effect.skillType === 'quake') {
        ctx.strokeStyle = this.hexToRgba(color, fade * 0.8);
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 9; i += 1) {
          const angle = i * Math.PI * 2 / 9 + 0.2;
          const inner = 12 + eased * 18;
          const outer = 24 + eased * (52 + (i % 3) * 16);
          ctx.beginPath();
          ctx.moveTo(primary.x + Math.cos(angle) * inner, primary.y + Math.sin(angle) * inner);
          ctx.lineTo(primary.x + Math.cos(angle) * outer, primary.y + Math.sin(angle) * outer);
          ctx.stroke();
        }
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(primary.x, primary.y, 16 + eased * 70, 0, Math.PI * 2);
        ctx.stroke();
      } else if (effect.skillType === 'bind') {
        hits.forEach((hit, index) => {
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.82);
          ctx.lineWidth = 2;
          for (let r = 0; r < 2; r += 1) {
            ctx.beginPath();
            for (let i = 0; i <= 18; i += 1) {
              const t = i / 18;
              const angle = t * Math.PI * 3.4 + index + r * Math.PI;
              const radius = 5 + t * (20 + r * 9) + eased * 8;
              const x = hit.x + Math.cos(angle) * radius;
              const y = hit.y + Math.sin(angle) * radius * 0.72;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        });
      } else if (effect.skillType === 'triple') {
        hits.forEach((hit, index) => {
          const side = index % 2 === 0 ? 1 : -1;
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.9);
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(source.x, source.y);
          ctx.quadraticCurveTo(
            (source.x + hit.x) / 2 + side * (24 + index * 10),
            (source.y + hit.y) / 2 - 26 - index * 8,
            hit.x, hit.y
          );
          ctx.stroke();
        });
      } else if (effect.skillType === 'charge') {
        const dx = primary.x - source.x;
        const dy = primary.y - source.y;
        const length = Math.hypot(dx, dy) || 1;
        const ux = dx / length;
        const uy = dy / length;
        const reach = length + 26 + eased * 20;
        ctx.fillStyle = this.hexToRgba(color, fade * 0.14);
        ctx.beginPath();
        ctx.moveTo(source.x - uy * 9, source.y + ux * 9);
        ctx.lineTo(source.x + ux * reach - uy * 4, source.y + uy * reach + ux * 4);
        ctx.lineTo(source.x + ux * reach + uy * 4, source.y + uy * reach - ux * 4);
        ctx.lineTo(source.x + uy * 9, source.y - ux * 9);
        ctx.closePath();
        ctx.fill();
        for (let i = -1; i <= 1; i += 1) {
          const offX = -uy * i * 9;
          const offY = ux * i * 9;
          ctx.strokeStyle = this.hexToRgba(color, fade * (i === 0 ? 0.92 : 0.45));
          ctx.lineWidth = i === 0 ? 3.6 : 1.5;
          ctx.beginPath();
          ctx.moveTo(source.x + offX, source.y + offY);
          ctx.lineTo(source.x + ux * reach + offX, source.y + uy * reach + offY);
          ctx.stroke();
        }
        hits.forEach((hit) => {
          ctx.strokeStyle = this.hexToRgba('#c9a860', fade * 0.7);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(hit.x, hit.y, 9 + eased * 22, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 4; i += 1) {
            const angle = i * Math.PI / 2 + 0.4;
            const radius = 10 + eased * 20;
            ctx.beginPath();
            ctx.moveTo(hit.x + Math.cos(angle) * 8, hit.y + Math.sin(angle) * 8);
            ctx.lineTo(hit.x + Math.cos(angle) * radius, hit.y + Math.sin(angle) * radius);
            ctx.stroke();
          }
        });
      } else if (effect.skillType === 'lotus') {
        hits.forEach((hit, index) => {
          for (let i = 0; i < 6; i += 1) {
            const angle = i * Math.PI / 3 + this.ambient * 1.2 + index;
            const radius = 8 + eased * 30;
            ctx.fillStyle = this.hexToRgba(index % 2 ? '#a8452f' : '#c9a860', fade * 0.45);
            ctx.beginPath();
            ctx.ellipse(hit.x + Math.cos(angle) * radius,
              hit.y + Math.sin(angle) * radius * 0.8,
              5, 2.6, angle, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.75);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hit.x, hit.y, 12 + eased * 42, 0, Math.PI * 2);
          ctx.stroke();
        });
      } else if (effect.skillType === 'dew') {
        ctx.strokeStyle = 'rgba(92, 107, 82, ' + (fade * 0.62) + ')';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc(source.x, source.y, 18 + eased * (38 + i * 20), 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i += 1) {
          const angle = i * 0.78 + this.ambient;
          const radius = 14 + eased * 58;
          ctx.fillStyle = 'rgba(92, 107, 82, ' + (fade * 0.6) + ')';
          ctx.beginPath();
          ctx.arc(source.x + Math.cos(angle) * radius,
            source.y + Math.sin(angle) * radius - eased * 22, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        hits.forEach((hit) => {
          ctx.strokeStyle = 'rgba(92, 107, 82, ' + (fade * 0.5) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(hit.x, hit.y, 8 + eased * 24, 0, Math.PI * 2);
          ctx.stroke();
        });
      }

      hits.forEach((hit) => {
        const radius = 8 + eased * 22;
        ctx.strokeStyle = this.hexToRgba(color, fade * 0.62);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      });
      this.drawHeroSkillFlair(ctx, effect, progress, eased, fade);
      ctx.restore();
    }

    drawHeroSkillFlair(ctx, effect, progress, eased, fade) {
      const color = effect.color || this.attackColor(effect.style);
      const source = effect.source;
      const primary = effect.primary || source;
      const hits = effect.hits && effect.hits.length ? effect.hits : [primary];
      const type = effect.skillType;
      const boost = effect.tier >= 3 ? 1.22 : 1;
      const quadAt = function (a, c, b, t) {
        const u = 1 - t;
        return {
          x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
          y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
        };
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (type) {
        ctx.globalCompositeOperation = 'source-over';
        const aura = ctx.createRadialGradient(primary.x, primary.y, 3,
          primary.x, primary.y, 86 * boost);
        aura.addColorStop(0, this.hexToRgba(color, fade * 0.3));
        aura.addColorStop(0.55, this.hexToRgba(color, fade * 0.13));
        aura.addColorStop(1, this.hexToRgba(color, 0));
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(primary.x, primary.y, 86 * boost, 0, Math.PI * 2);
        ctx.fill();
      }

      if (type === 'smash') {
        const fall = Math.min(1, progress / 0.5);
        const tip = primary.y - 8 + (1 - easeOutCubic(fall)) * -116;
        const top = tip - 118 * boost;
        ctx.globalCompositeOperation = 'source-over';
        const staff = ctx.createLinearGradient(0, top, 0, tip);
        staff.addColorStop(0, 'rgba(201, 168, 96, 0)');
        staff.addColorStop(0.42, this.hexToRgba('#c9a860', fade * 0.5));
        staff.addColorStop(0.84, this.hexToRgba('#e6cf95', fade * 0.95));
        staff.addColorStop(1, 'rgba(255, 248, 224, ' + fade + ')');
        ctx.fillStyle = staff;
        roundRect(ctx, primary.x - 8 * boost, top, 16 * boost, Math.max(2, tip - top), 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 251, 236, ' + (fade * 0.92) + ')';
        roundRect(ctx, primary.x - 2.4, top + (tip - top) * 0.3, 4.8,
          Math.max(2, (tip - top) * 0.7), 2.4);
        ctx.fill();
        ctx.fillStyle = this.hexToRgba('#b98a3e', fade * 0.95);
        roundRect(ctx, primary.x - 13 * boost, tip - 11, 26 * boost, 11, 5.5);
        ctx.fill();
        const flare = ctx.createRadialGradient(primary.x, tip, 2, primary.x, tip, 38 * boost);
        flare.addColorStop(0, 'rgba(255, 250, 226, ' + (fade * 0.9) + ')');
        flare.addColorStop(0.45, this.hexToRgba('#e6cf95', fade * 0.42));
        flare.addColorStop(1, 'rgba(230, 207, 149, 0)');
        ctx.fillStyle = flare;
        ctx.beginPath();
        ctx.arc(primary.x, tip, 38 * boost, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'multiply';
        for (let i = 0; i < 3; i += 1) {
          ctx.strokeStyle = this.hexToRgba(i === 0 ? '#c9a860' : color, fade * (0.82 - i * 0.18));
          ctx.lineWidth = (4 - i) * fade + 1;
          const rr = 20 + eased * (56 + i * 26);
          ctx.beginPath();
          ctx.ellipse(primary.x, primary.y + 6, rr, rr * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = this.hexToRgba('#e6cf95', fade * 0.62);
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 10; i += 1) {
          const angle = i * Math.PI / 5 + 0.2;
          const r1 = 10 + eased * 18;
          const r2 = 22 + eased * (52 + (i % 3) * 12);
          ctx.beginPath();
          ctx.moveTo(primary.x + Math.cos(angle) * r1, primary.y + Math.sin(angle) * r1);
          ctx.lineTo(primary.x + Math.cos(angle) * r2, primary.y + Math.sin(angle) * r2);
          ctx.stroke();
        }
        ctx.fillStyle = this.hexToRgba('#c9a860', fade * 0.55);
        for (let i = 0; i < 8; i += 1) {
          const angle = i * 0.9 + this.ambient;
          const rr = 20 + eased * 38;
          ctx.beginPath();
          ctx.arc(primary.x + Math.cos(angle) * rr,
            primary.y + 6 + Math.sin(angle) * rr * 0.4 - eased * 10, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (type === 'quake') {
        ctx.globalCompositeOperation = 'multiply';
        for (let i = 0; i < 10; i += 1) {
          const angle = i * Math.PI * 2 / 9 + 0.15;
          const towardSource = (Math.cos(angle) * (source.x - primary.x) +
            Math.sin(angle) * 0.5 * (source.y - primary.y)) /
            (Math.hypot(source.x - primary.x, source.y - primary.y) || 1);
          if (towardSource > 0.52) continue;
          let px = primary.x + Math.cos(angle) * (12 + eased * 10);
          let py = primary.y + 10 + Math.sin(angle) * (12 + eased * 10) * 0.5;
          ctx.beginPath();
          ctx.moveTo(px, py);
          for (let s = 1; s <= 3; s += 1) {
            const rr = 14 + eased * (20 + s * 24);
            const jitter = Math.sin(i * 3.1 + s) * 0.06;
            px = primary.x + Math.cos(angle + jitter) * rr;
            py = primary.y + 10 + Math.sin(angle + jitter) * rr * 0.5;
            ctx.lineTo(px, py);
          }
          ctx.strokeStyle = 'rgba(246, 236, 214, ' + (fade * 0.42) + ')';
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.strokeStyle = this.hexToRgba('#432912', fade * 0.78);
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }
        for (let i = 0; i < 3; i += 1) {
          ctx.strokeStyle = this.hexToRgba(i % 2 ? '#8a6a42' : color, fade * (0.68 - i * 0.14));
          ctx.lineWidth = 4 - i;
          const rr = 22 + eased * (60 + i * 24);
          ctx.beginPath();
          ctx.ellipse(primary.x, primary.y + 12, rr, rr * 0.4, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = this.hexToRgba('#7a5a36', fade * 0.7);
        for (let i = 0; i < 14; i += 1) {
          const angle = i * 0.63;
          const rr = 26 + eased * 52;
          const lift = Math.sin(progress * Math.PI) * (12 + (i % 3) * 10);
          ctx.beginPath();
          ctx.arc(primary.x + Math.cos(angle) * rr, primary.y + 8 - lift, 2.4 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (type === 'bind') {
        ctx.globalCompositeOperation = 'source-over';
        hits.forEach((hit, index) => {
          const spin = this.ambient * 0.7;
          for (let r = 0; r < 3; r += 1) {
            ctx.strokeStyle = this.hexToRgba(r === 2 ? '#c9a860' : color, fade * (0.85 - r * 0.16));
            ctx.lineWidth = 3 - r * 0.5;
            ctx.beginPath();
            for (let i = 0; i <= 20; i += 1) {
              const t = i / 20;
              const angle = t * Math.PI * 3.4 + index * 0.7 + r * 2.1 + spin;
              const base = 6 + t * (24 + r * 9);
              const radius = base * (0.66 + eased * 0.6);
              const x = hit.x + Math.cos(angle) * radius;
              const y = hit.y + Math.sin(angle) * radius * 0.72;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
          ctx.fillStyle = this.hexToRgba('#b79a5d', fade * 0.85);
          for (let i = 0; i < 10; i += 1) {
            const angle = i * 0.785 + this.ambient;
            const rr = 38 * (1 - eased) + 7;
            ctx.beginPath();
            ctx.arc(hit.x + Math.cos(angle) * rr, hit.y + Math.sin(angle) * rr * 0.72, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      } else if (type === 'triple') {
        ctx.globalCompositeOperation = 'source-over';
        const headT = Math.min(1, progress * 1.25);
        hits.forEach((hit, index) => {
          const sideSign = index % 2 === 0 ? 1 : -1;
          const ctrl = {
            x: (source.x + hit.x) / 2 + sideSign * (26 + index * 12),
            y: (source.y + hit.y) / 2 - 34 - index * 10
          };
          for (let layer = -1; layer < 3; layer += 1) {
            ctx.strokeStyle = layer < 0
              ? 'rgba(32, 44, 50, ' + (fade * 0.32) + ')'
              : this.hexToRgba(layer === 2 ? '#eef6f4' : color, fade * (0.72 - layer * 0.16));
            ctx.lineWidth = layer < 0 ? 12 : 8.5 - layer * 2.4;
            const start = quadAt(source, ctrl, hit, headT);
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            for (let s = 1; s <= 12; s += 1) {
              const t = Math.max(0, headT * (1 - s / 12));
              const p = quadAt(source, ctrl, hit, t);
              ctx.lineTo(p.x, p.y);
            }
            ctx.stroke();
          }
          const head = quadAt(source, ctrl, hit, headT);
          const glow = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 16);
          glow.addColorStop(0, 'rgba(240, 250, 248, ' + (fade * 0.85) + ')');
          glow.addColorStop(0.4, this.hexToRgba(color, fade * 0.4));
          glow.addColorStop(1, this.hexToRgba(color, 0));
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = this.hexToRgba('#eef6f4', fade * 0.95);
          ctx.beginPath();
          ctx.arc(head.x, head.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = this.hexToRgba(color, fade * 0.7);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 10 + Math.sin(this.ambient * 12) * 1.4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = this.hexToRgba('#6b7f88', fade * 0.5);
          ctx.lineWidth = 2;
          const rr = 14 + eased * 32;
          ctx.beginPath();
          ctx.ellipse(hit.x, hit.y, rr, rr * 0.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        });
      } else if (type === 'lotus') {
        ctx.globalCompositeOperation = 'source-over';
        hits.forEach((hit, index) => {
          const petals = 8;
          const fire = ctx.createRadialGradient(hit.x, hit.y, 1, hit.x, hit.y, 36 * (0.6 + eased));
          fire.addColorStop(0, 'rgba(255, 238, 198, ' + (fade * 0.75) + ')');
          fire.addColorStop(0.42, 'rgba(226, 120, 60, ' + (fade * 0.45) + ')');
          fire.addColorStop(1, 'rgba(226, 120, 60, 0)');
          ctx.fillStyle = fire;
          ctx.beginPath();
          ctx.arc(hit.x, hit.y, 36 * (0.6 + eased), 0, Math.PI * 2);
          ctx.fill();
          for (let i = 0; i < petals; i += 1) {
            const angle = i * Math.PI * 2 / petals + this.ambient * 0.8 + index;
            const rr = 10 + eased * 40;
            ctx.fillStyle = this.hexToRgba(i % 2 ? '#c0452a' : '#eab04c', fade * 0.82);
            ctx.beginPath();
            ctx.ellipse(hit.x + Math.cos(angle) * rr, hit.y + Math.sin(angle) * rr * 0.8,
              8.5, 4.4, angle, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = this.hexToRgba('#6f2418', fade * 0.5);
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          for (let i = 0; i < 4; i += 1) {
            const fx = hit.x + (i - 1.5) * 6;
            const fh = (22 + (i % 2) * 11) * (0.7 + eased);
            ctx.fillStyle = this.hexToRgba(i % 2 ? '#a8452f' : '#e39a3e', fade * 0.7);
            ctx.beginPath();
            ctx.moveTo(fx - 4, hit.y + 4);
            ctx.quadraticCurveTo(fx - 2, hit.y - fh * 0.6, fx, hit.y - fh);
            ctx.quadraticCurveTo(fx + 2, hit.y - fh * 0.6, fx + 4, hit.y + 4);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = this.hexToRgba('#e8b45a', fade * 0.72);
          for (let i = 0; i < 8; i += 1) {
            const angle = i * 1.05 + this.ambient * 1.3;
            const rr = 12 + eased * 38;
            ctx.beginPath();
            ctx.arc(hit.x + Math.cos(angle) * rr,
              hit.y - 6 + Math.sin(angle) * rr * 0.6 - eased * 20, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      } else if (type === 'dew') {
        ctx.globalCompositeOperation = 'source-over';
        const glow = ctx.createRadialGradient(source.x, source.y, 4, source.x, source.y, 96);
        glow.addColorStop(0, 'rgba(168, 214, 164, ' + (fade * 0.58) + ')');
        glow.addColorStop(1, 'rgba(150, 200, 150, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(source.x, source.y, 96, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 2; i += 1) {
          ctx.strokeStyle = 'rgba(104, 152, 106, ' + (fade * (0.72 - i * 0.18)) + ')';
          ctx.lineWidth = 2.4 - i * 0.8;
          ctx.beginPath();
          ctx.ellipse(source.x, source.y + 4, 26 + eased * (52 + i * 16),
            14 + eased * (26 + i * 8), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i += 1) {
          const angle = i * Math.PI / 4 + this.ambient * 0.4;
          const rr = 22 + eased * 38;
          ctx.fillStyle = 'rgba(108, 154, 104, ' + (fade * 0.62) + ')';
          ctx.beginPath();
          ctx.ellipse(source.x + Math.cos(angle) * rr, source.y + Math.sin(angle) * rr * 0.7,
            10, 4.8, angle, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = 0; i < 14; i += 1) {
          const seed = i / 14;
          const rise = (progress * 1.5 + seed) % 1;
          const mx = source.x + Math.sin(seed * 12 + this.ambient * 1.2) * (18 + rise * 16);
          const my = source.y + 22 - rise * 88;
          ctx.fillStyle = 'rgba(214, 238, 202, ' + (fade * (1 - rise) * 0.85) + ')';
          ctx.beginPath();
          ctx.arc(mx, my, 1.8 + (1 - rise) * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(96, 148, 104, ' + (fade * 0.78) + ')';
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 14; i += 1) {
          const angle = i * 0.9 + this.ambient * 0.7;
          const rr = 14 + (i % 4) * 13;
          const fallY = (progress * 72 + (i * 17) % 72) - 46;
          const dx = source.x + Math.cos(angle) * rr;
          const dy = source.y + fallY;
          ctx.beginPath();
          ctx.moveTo(dx, dy);
          ctx.lineTo(dx, dy + 9);
          ctx.stroke();
          ctx.fillStyle = 'rgba(238, 250, 236, ' + (fade * 0.75) + ')';
          ctx.beginPath();
          ctx.arc(dx, dy + 9, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        hits.forEach((hit) => {
          ctx.strokeStyle = 'rgba(120, 170, 130, ' + (fade * 0.5) + ')';
          ctx.lineWidth = 1.6;
          const rr = 8 + eased * 22;
          ctx.beginPath();
          ctx.ellipse(hit.x, hit.y, rr, rr * 0.6, 0, 0, Math.PI * 2);
          ctx.stroke();
        });
      }

      ctx.restore();
    }

    drawMergeEffect(ctx, effect, progress, eased, fade) {
      const glyphs = effect.glyphs || [];
      ctx.save();
      ctx.translate(effect.x, effect.y);
      ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = this.hexToRgba(effect.color, fade * 0.8);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 18 + eased * 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(44, 52, 44, ' + (fade * 0.35) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + eased * 70, 0, Math.PI * 2);
      ctx.stroke();

      const orbit = (1 - eased) * 58;
      glyphs.forEach((glyph, index) => {
        const angle = this.ambient * 5 + index * Math.PI * 2 / glyphs.length;
        const x = Math.cos(angle) * orbit;
        const y = Math.sin(angle) * orbit;
        ctx.fillStyle = 'rgba(27, 34, 30, ' + (0.3 + fade * 0.6) + ')';
        ctx.font = '900 ' + Math.round(17 + eased * 6) + 'px ' + BRUSH;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, x, y);
      });
      ctx.fillStyle = 'rgba(138, 106, 66, ' + (Math.sin(progress * Math.PI) * 0.35) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, 22 + eased * 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawUltimateEffect(ctx, effect, progress, eased, fade) {
      const x = effect.x;
      const y = effect.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalCompositeOperation = 'multiply';
      const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 140 + eased * 260);
      glow.addColorStop(0, 'rgba(166, 58, 43, ' + (fade * 0.34) + ')');
      glow.addColorStop(0.45, 'rgba(138, 106, 66, ' + (fade * 0.2) + ')');
      glow.addColorStop(1, 'rgba(138, 106, 66, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 140 + eased * 260, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineCap = 'round';
      for (let i = 0; i < 14; i += 1) {
        const angle = this.ambient * 0.5 + i * Math.PI * 2 / 14;
        const inner = 30 + eased * 30;
        const outer = 58 + eased * (88 + (i % 4) * 22);
        ctx.strokeStyle = 'rgba(27, 30, 24, ' + (fade * (i % 3 === 0 ? 0.62 : 0.4)) + ')';
        ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();
      }

      for (let i = 0; i < 3; i += 1) {
        ctx.strokeStyle = 'rgba(20, 23, 17, ' + (fade * (0.95 - i * 0.15)) + ')';
        ctx.lineWidth = (5.4 - i * 0.9) * fade + 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, 24 + eased * (90 + i * 58), 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(166, 58, 43, ' + (fade * 0.8) + ')';
      ctx.lineWidth = 1.9;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, 44 + eased * 118, this.ambient * 0.8, this.ambient * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const mantra = '唵嘛呢叭咪吽';
      ctx.fillStyle = 'rgba(24, 27, 21, ' + (fade * 0.94) + ')';
      ctx.font = '900 17px ' + BRUSH;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < mantra.length; i += 1) {
        const angle = this.ambient * 1.8 + i * Math.PI * 2 / mantra.length;
        const radius = 62 + eased * 72;
        ctx.save();
        ctx.translate(Math.cos(angle) * radius, Math.sin(angle) * radius);
        ctx.rotate(angle + Math.PI / 2);
        ctx.strokeStyle = 'rgba(251, 246, 234, ' + (fade * 0.55) + ')';
        ctx.lineWidth = 2.6;
        ctx.strokeText(mantra[i], 0, 0);
        ctx.fillText(mantra[i], 0, 0);
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(166, 58, 43, ' + (fade * 0.9) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, 4 + (1 - fade) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawParticles(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      this.particles.forEach((particle) => {
        const alpha = Math.max(0, 1 - particle.age / particle.life);
        ctx.fillStyle = this.hexToRgba(particle.color, alpha * 0.7);
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * (0.4 + alpha * 0.8), 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    drawFloats(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      this.floats.forEach((float) => {
        const progress = float.age / float.duration;
        const alpha = progress < 0.15 ? progress / 0.15 : 1 - Math.pow(progress, 2);
        const scale = progress < 0.14 ? 0.7 + progress / 0.14 * 0.4 : 1.1 - progress * 0.1;
        ctx.save();
        ctx.translate(float.x, float.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = '700 ' + float.size + 'px ' + BRUSH;
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = 'rgba(250, 246, 236, .82)';
        ctx.strokeText(float.text, 0, 0);
        ctx.fillStyle = float.color;
        ctx.fillText(float.text, 0, 0);
        ctx.restore();
      });
      ctx.restore();
    }

    drawFlash(ctx) {
      if (this.flash <= 0.001) return;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.min(0.3, this.flash * 0.3);
      const glow = ctx.createRadialGradient(300, 480, 80, 300, 480, 620);
      glow.addColorStop(0, this.flashColor);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    hexToRgba(hex, alpha) {
      let value = String(hex || '#d8b76a').replace('#', '');
      if (value.length === 3) {
        value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
      }
      const number = parseInt(value, 16);
      const r = (number >> 16) & 255;
      const g = (number >> 8) & 255;
      const b = number & 255;
      return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + (alpha === undefined ? 1 : alpha) + ')';
    }
  }

  window.TW = window.TW || {};
  window.TW.Renderer = Renderer;
})();
