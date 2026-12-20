/* ==========================================================
   I wrote "I love you" 7,000 times… till the letter became you.
   Plain JavaScript + Canvas 2D. No libraries, no build step.

   Timeline (seconds):
     0.0 – 1.0   zoomed right into "I love you"
     0.4 – 5.4   camera zooms out through 52 languages
     3.4 – 5.6   the words rearrange into dense rows of text
     6.0 – 8.6   a scan sweeps down: the rows turn into your photo
     8.6 – 12.6  hold, then loop
   ========================================================== */
(() => {
  'use strict';

  /* ---------------- CONFIG: edit me ---------------- */
  const CONFIG = {
    handle: '@arpita_techai',        // shown in the HUD, watermark and footer
    photo: 'photo.jpg',              // replace this file with your picture
    focusX: 0.97,                    // 0 = crop from left, 1 = from right
    focusY: 0.30,                    // 0 = crop from top, 1 = from bottom (keeps faces in frame)
    tone: { mix: 0.5, detail: 3.2, gamma: 1.0, boost: 1.4 },  // portrait look: detail = local contrast, gamma = darkness
    rowHeight: 2.8,                 // px per text row of the portrait (smaller = more words)
    duration: 8.8,                   // seconds until the portrait is finished
    hold: 4,                         // seconds to hold the final frame before looping
    loop: true
  };

  /* "I love you" in 52 languages */
  const LANGS = [
    'I love you', 'Te amo', "Je t'aime", 'Ich liebe dich', 'Ti amo', 'Eu te amo',
    'Я тебе кохаю', 'मैं तुमसे प्यार करता हूँ', 'আমি তোমাকে ভালোবাসি', 'હું તને પ્રેમ કરું છું',
    'నిన్ను ప్రేమిస్తున్నాను', 'நான் உன்னை காதலிக்கிறேன்', 'ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ',
    'ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു', 'मी तुझ्यावर प्रेम करतो', 'ਮੈਂ ਤੈਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ',
    'میں تم سے محبت کرتا ہوں', 'دوستت دارم', 'أحبك', 'אני אוהב אותך', 'Seni seviyorum',
    "Σ' αγαπώ", 'Ես քեզ սիրում եմ', 'მე შენ მიყვარხარ', 'ฉันรักเธอ', 'Anh yêu em',
    'Aku cinta kamu', 'Saya cintakan awak', 'Mahal kita', '愛してる', '사랑해', '我爱你',
    'Nakupenda', 'Szeretlek', 'Kocham cię', 'Miluji tě', 'Minä rakastan sinua', 'Jag älskar dig',
    'Jeg elsker deg', 'Ik hou van jou', 'Te iubesc', 'Volim te', 'Të dua', 'Ma armastan sind',
    'Es tevi mīlu', 'Aš tave myliu', 'Tá grá agam duit', 'Aloha au iā ʻoe', 'මම ඔබට ආදරෙයි',
    'ខ្ញុំស្រលាញ់អ្នក', 'म तिमीलाई माया गर्छु', "T'estimo"
  ];
  // exactly 52 (see HUD); trim or extend the list above and the HUD follows
  const LANG_COUNT = LANGS.length;

  const FONT_STACK =
    '"Noto Sans","Noto Sans Devanagari","Noto Sans Bengali","Noto Sans Telugu","Noto Sans Tamil",' +
    '"Noto Sans Gujarati","Noto Sans Kannada","Noto Sans Malayalam","Noto Sans Arabic","Noto Sans Hebrew",' +
    '"Noto Sans Thai","Noto Sans SC","Noto Sans JP","Noto Sans KR","Nirmala UI","Segoe UI",' +
    '"Arial Unicode MS",system-ui,sans-serif';

  /* ---------------- tiny helpers ---------------- */
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function rng(seed) { // deterministic random so the layout is identical every run
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- DOM ---------------- */
  const stage = $('#stage');
  const cv = $('#cv');
  const ctx = cv.getContext('2d');
  const params = new URLSearchParams(location.search);
  if (params.has('clean')) document.body.classList.add('clean');

  document.querySelectorAll('[data-handle]').forEach((el) => (el.textContent = CONFIG.handle));
  $('#hudLangs').textContent = LANG_COUNT;

  const tag1 = $('#tag1'), tag2 = $('#tag2');
  const hudWords = $('#hudWords'), hudPhase = $('#hudPhase'), hudZoom = $('#hudZoom');
  const prog = $('#prog'), stStep = $('#stStep'), stPct = $('#stPct');
  const tabs = [...document.querySelectorAll('#tabs span')];
  const codeEl = $('#code');
  const toastEl = $('#toast');

  function toast(msg, ms = 3800) {
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), ms);
  }

  /* ---------------- code panel ---------------- */
  // [className, text] segments. c=comment k=keyword f=function s=string p=punctuation
  const CODE = [
    { start: 0, dur: 0.01, seg: [['c', '// i wrote "I love you" 7,000 times… 🤍']] },
    { start: 0, dur: 0.01, seg: [['k', 'const'], ['', ' words = '], ['f', 'loveIn'], ['p', '(52) '], ['c', '// languages']] },
    { start: 0.3, dur: 2.3, seg: [['f', 'camera'], ['', '.'], ['f', 'zoomOut'], ['p', '('], ['', 'from: '], ['s', "'I love you'"], ['p', ')']] },
    { start: 3.4, dur: 2.6, seg: [['', 'words.'], ['f', 'become'], ['p', '('], ['', 'myPhoto'], ['p', ')'], ['', '.'], ['f', 'blackAndWhite'], ['p', '()']] }
  ];
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let lastCodeKey = '';
  function renderCode(t) {
    const counts = CODE.map((l) => {
      const total = l.seg.reduce((n, s) => n + [...s[1]].length, 0);
      return Math.floor(clamp((t - l.start) / l.dur) * total);
    });
    const key = counts.join(',');
    if (key === lastCodeKey) return;
    lastCodeKey = key;
    // caret sits on the line currently being typed (or the last one started)
    let cur = -1;
    counts.forEach((n, i) => { if (n > 0) cur = i; });
    codeEl.innerHTML = CODE.map((l, i) => {
      if (t < l.start) return '';                 // line not started yet
      let left = counts[i], html = '';
      for (const [cls, text] of l.seg) {
        if (left <= 0) break;
        const chars = [...text].slice(0, left);
        left -= chars.length;
        html += cls ? `<span class="${cls}">${esc(chars.join(''))}</span>` : esc(chars.join(''));
      }
      const caret = i === cur ? '<span class="caret"></span>' : '';
      return `<span class="ln${i === cur ? ' cur' : ''}">${html}${caret}</span>`;
    }).join('');
  }

  /* ---------------- canvas sizing ---------------- */
  let W = 0, H = 0, DPR = 1;
  const COLORS = ['#ffe9a8', '#ffd166', '#ff8fd8', '#d3b4ff', '#ffffff'];

  let sprites = new Map();      // word sprites for the scatter layer
  let scatter = [];             // positions of the scattered words
  let mosaicBW = null;          // portrait made of words (black and white)
  let mosaicCol = null;         // same layout, coloured
  let mosaicCount = 0;

  function resize() {
    const r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    buildAll();
  }

  /* ---------------- photo ---------------- */
  let photo = null;          // HTMLImageElement or canvas
  let usingPlaceholder = false;

  function loadPhoto(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { photo = img; usingPlaceholder = false; resolve(true); };
      img.onerror = () => { photo = makePlaceholder(); usingPlaceholder = true; resolve(false); };
      img.src = src;
    });
  }

  // used only when assets/photo.jpg is missing, so the page never breaks
  function makePlaceholder() {
    const c = document.createElement('canvas'); c.width = 800; c.height = 1000;
    const g = c.getContext('2d');
    const bg = g.createRadialGradient(400, 380, 40, 400, 450, 700);
    bg.addColorStop(0, '#9a9a9a'); bg.addColorStop(1, '#101010');
    g.fillStyle = bg; g.fillRect(0, 0, 800, 1000);
    g.fillStyle = '#e8e8e8';
    g.beginPath(); g.ellipse(400, 430, 170, 220, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d0d0d0'; g.fillRect(350, 600, 100, 120);
    g.beginPath(); g.ellipse(400, 980, 330, 260, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#2a2a2a';
    g.beginPath(); g.ellipse(400, 330, 190, 170, 0, Math.PI, 0); g.fill();
    return c;
  }

  /* brightness grid sampled from the photo (cover-fit, auto-levelled, vignetted) */
  function sampleLuminance() {
    const sw = Math.ceil(W / 2), sh = Math.ceil(H / 2);
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, sw, sh);
    const iw = photo.naturalWidth || photo.width, ih = photo.naturalHeight || photo.height;
    const s = Math.max(sw / iw, sh / ih);
    const dw = iw * s, dh = ih * s;
    g.drawImage(photo, (sw - dw) * CONFIG.focusX, (sh - dh) * CONFIG.focusY, dw, dh);
    const d = g.getImageData(0, 0, sw, sh).data;
    const lum = new Float32Array(sw * sh);
    const hist = new Uint32Array(256);
    for (let i = 0; i < lum.length; i++) {
      const l = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
      lum[i] = l; hist[l | 0]++;
    }
    // percentile auto-levels so any photo (dark, bright, flat) gives a strong portrait
    let acc = 0, lo = 0, hi = 255; const n = lum.length;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.03) { lo = i; break; } }
    acc = 0;
    for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
    const span = Math.max(40, hi - lo);
    for (let i = 0; i < lum.length; i++) lum[i] = clamp((lum[i] - lo) / span);

    // local contrast: add back the difference from a blurred copy so eyes, brows,
    // lips and hair edges stay readable even when the skin is evenly lit
    const blur = boxBlur(lum, sw, sh, Math.max(3, Math.round(sw * 0.037)));
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = y * sw + x;
        let v = clamp(CONFIG.tone.mix * lum[i] + CONFIG.tone.detail * (lum[i] - blur[i]) + 0.04);
        v = Math.pow(v, CONFIG.tone.gamma);
        const dx = (x / sw - 0.5) * 2, dy = (y / sh - 0.5) * 2;
        v *= 1 - 0.3 * Math.min(1, dx * dx * 0.7 + dy * dy * 0.5);
        lum[i] = v;
      }
    }
    return { lum, sw, sh };
  }

  // separable box blur (two passes) on a Float32Array
  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    const k = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += src[y * w + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = sum / k;
        sum += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = sum / k;
        sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  }

  /* ---------------- layer building ---------------- */
  function makeSprite(text, color) {
    const fs = 56 * DPR;
    const m = document.createElement('canvas').getContext('2d');
    m.font = `600 ${fs}px ${FONT_STACK}`;
    const w = Math.ceil(m.measureText(text).width + fs * 0.7);
    const h = Math.ceil(fs * 1.7);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.font = `600 ${fs}px ${FONT_STACK}`;
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.shadowColor = color; g.shadowBlur = fs * 0.25;
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2);
    return { c, w, h, fs };
  }
  function getSprite(li, ci) {
    const k = li * 10 + ci;
    let s = sprites.get(k);
    if (!s) { s = makeSprite(LANGS[li], COLORS[ci]); sprites.set(k, s); }
    return s;
  }

  function buildScatter() {
    sprites = new Map();
    const r = rng(7);
    scatter = [];
    // a few large "featured" words around the centre, like the opening frames
    const featured = [
      [-0.05, -0.20, 46, 9, 2], [0.05, 0.22, 42, 10, 3], [-0.02, 0.36, 38, 33, 1],
      [0.38, -0.10, 30, 21, 2], [-0.4, 0.05, 28, 24, 3], [0.3, 0.3, 26, 22, 1]
    ];
    for (const [x, y, size, li, ci] of featured) {
      scatter.push({ x: x * W, y: y * H, size, li: li % LANG_COUNT, ci, d: 1, a: 1 });
    }
    const N = 760;
    for (let i = 0; i < N; i++) {
      scatter.push({
        x: (r() - 0.5) * W * 1.35,
        y: (r() - 0.5) * H * 1.35,
        size: 7 + Math.pow(r(), 2.4) * 30,
        li: Math.floor(r() * LANG_COUNT),
        ci: Math.floor(r() * COLORS.length),
        d: 0.8 + r() * 0.5,                     // parallax depth
        a: 0.55 + r() * 0.45
      });
    }
  }

  function buildMosaic() {
    const { lum, sw, sh } = sampleLuminance();
    // brightness map as an alpha mask (white pixels, alpha = photo brightness)
    const maskC = document.createElement('canvas'); maskC.width = sw; maskC.height = sh;
    const maskG = maskC.getContext('2d');
    const md = maskG.createImageData(sw, sh);
    for (let i = 0; i < lum.length; i++) {
      md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255;
      md.data[i * 4 + 3] = Math.round(clamp(lum[i] * CONFIG.tone.boost) * 255);
    }
    maskG.putImageData(md, 0, 0);
    const mk = () => {
      const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
      const g = c.getContext('2d'); g.scale(DPR, DPR);
      return { c, g };
    };
    const bw = mk(), col = mk();
    const rowH = CONFIG.rowHeight;
    const fs = rowH * 1.35;
    const widthCache = new Map();
    const measure = bw.g;
    measure.font = `700 ${fs}px ${FONT_STACK}`;
    const wOf = (li) => {
      if (!widthCache.has(li)) widthCache.set(li, measure.measureText(LANGS[li]).width);
      return widthCache.get(li);
    };
    bw.g.font = col.g.font = `700 ${fs}px ${FONT_STACK}`;
    bw.g.textBaseline = col.g.textBaseline = 'middle';

    const r = rng(11);
    let count = 0, li = 0;
    const rows = Math.ceil(H / rowH) + 1;
    for (let row = 0; row < rows; row++) {
      const y = row * rowH;
      let x = -r() * 40;
      while (x < W) {
        li = (li + 1 + Math.floor(r() * 3)) % LANG_COUNT;
        const w = wOf(li);
        // black and white layer: plain white words, shaped by the photo mask afterwards
        bw.g.fillStyle = '#fff';
        bw.g.fillText(LANGS[li], x, y);
        // colour layer: gold to pink to lavender across the width
        const u = (x / W + row / rows * 0.6) % 1;
        col.g.fillStyle = u < 0.33 ? '#ffe9a8' : u < 0.66 ? '#ff8fd8' : '#d3b4ff';
        col.g.globalAlpha = 0.5 + 0.5 * r();
        col.g.fillText(LANGS[li], x, y);
        count++;
        x += w + fs * 0.3;
      }
    }
    col.g.globalAlpha = 1;
    // keep the words only where the photo is bright (per pixel, so eyes and lips stay sharp)
    bw.g.globalCompositeOperation = 'destination-in';
    bw.g.imageSmoothingEnabled = true; bw.g.imageSmoothingQuality = 'high';
    bw.g.drawImage(maskC, 0, 0, W, H);
    bw.g.globalCompositeOperation = 'source-over';
    mosaicBW = bw.c; mosaicCol = col.c; mosaicCount = count;
  }

  function buildAll() {
    if (!photo) return;
    buildScatter();
    buildMosaic();
  }

  /* ---------------- drawing ---------------- */
  function camAt(t) {
    const drift = 4.3 - 0.12 * clamp(t / 0.4);
    const k = easeInOut(clamp((t - 0.4) / 5.0));
    return lerp(drift, 1, k);
  }

  function drawScatter(cam, alpha) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cx = cv.width / 2, cy = cv.height / 2;
    for (const w of scatter) {
      const sc = Math.pow(cam, w.d);
      const px = cx + w.x * sc * DPR, py = cy + w.y * sc * DPR;
      const size = w.size * sc * DPR;
      if (size < 3) continue;
      const s = getSprite(w.li, w.ci);
      const k = size / s.fs;
      const dw = s.w * k, dh = s.h * k;
      if (px + dw / 2 < 0 || px - dw / 2 > cv.width || py + dh / 2 < 0 || py - dh / 2 > cv.height) continue;
      ctx.globalAlpha = alpha * w.a;
      ctx.drawImage(s.c, px - dw / 2, py - dh / 2, dw, dh);
    }
    ctx.restore();
  }

  function drawHero(cam, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = alpha;
    const size = 21 * cam * Math.min(1.3, W / 390);
    ctx.font = `700 ${size}px "Playfair Display", Georgia, serif`;
    ctx.textBaseline = 'middle';
    const a = 'I love ', b = 'you';
    const wa = ctx.measureText(a).width, wb = ctx.measureText(b).width;
    const x0 = W / 2 - (wa + wb) / 2, y = H * 0.44;
    ctx.shadowColor = 'rgba(255,214,140,0.85)'; ctx.shadowBlur = size * 0.3;
    const g1 = ctx.createLinearGradient(x0, 0, x0 + wa, 0);
    g1.addColorStop(0, '#fffbe6'); g1.addColorStop(1, '#ffe08a');
    ctx.fillStyle = g1; ctx.fillText(a, x0, y);
    ctx.shadowColor = 'rgba(255,122,217,0.9)';
    const g2 = ctx.createLinearGradient(x0 + wa, 0, x0 + wa + wb, 0);
    g2.addColorStop(0, '#ffd1f1'); g2.addColorStop(1, '#ff7ad9');
    ctx.fillStyle = g2; ctx.fillText(b, x0 + wa, y);
    ctx.restore();
  }

  function glitch(amount) {
    if (amount < 0.05) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    const n = Math.floor(amount * 10);
    for (let i = 0; i < n; i++) {
      const sy = Math.random() * cv.height;
      const sh = 2 + Math.random() * 22 * DPR;
      const dx = (Math.random() - 0.5) * 60 * amount * DPR;
      ctx.drawImage(cv, 0, sy, cv.width, sh, dx, sy, cv.width, sh);
    }
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, cv.width, cv.height);

    // soft purple glow behind everything
    const bg = ctx.createRadialGradient(cv.width / 2, cv.height * 0.45, 0, cv.width / 2, cv.height * 0.45, cv.height * 0.7);
    bg.addColorStop(0, 'rgba(90,40,120,0.35)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);

    const cam = camAt(t);
    const scatterA = 1 - smooth(4.4, 6.4, t);
    if (scatterA > 0.01) { drawScatter(cam, scatterA); drawHero(cam, scatterA); }

    // rows of words, in colour, fade in while zooming out
    const colA = smooth(3.4, 5.6, t);
    const scanT = clamp((t - 6.0) / 2.6);
    const scanY = scanT * (cv.height + 8 * DPR);
    if (colA > 0 && mosaicCol && scanT < 1) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, scanY, cv.width, cv.height - scanY); ctx.clip();
      const z = 1 + (1 - colA) * 0.22;
      ctx.globalAlpha = colA * 0.95;
      ctx.translate(cv.width / 2, cv.height / 2); ctx.scale(z, z); ctx.translate(-cv.width / 2, -cv.height / 2);
      ctx.drawImage(mosaicCol, 0, 0);
      ctx.restore();
    }

    // the black-and-white portrait, revealed by a scan from top to bottom
    if (scanT > 0 && mosaicBW) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, cv.width, Math.min(scanY, cv.height)); ctx.clip();
      ctx.globalAlpha = 1;
      ctx.drawImage(mosaicBW, 0, 0);
      ctx.restore();
      if (scanT < 1) { // glowing scan line
        const gy = scanY, gh = 16 * DPR;
        const lg = ctx.createLinearGradient(0, gy - gh, 0, gy + 2 * DPR);
        lg.addColorStop(0, 'rgba(255,122,217,0)'); lg.addColorStop(1, 'rgba(255,170,230,0.55)');
        ctx.fillStyle = lg; ctx.fillRect(0, gy - gh, cv.width, gh + 2 * DPR);
      }
    }

    // glitch bursts at the transitions
    const bump = (c, w = 0.14) => Math.exp(-Math.pow((t - c) / w, 2));
    glitch(Math.max(bump(1.9), bump(4.1), bump(5.9), bump(6.6, 0.1)) * 0.9);

    updateUI(t);
  }

  /* ---------------- HUD / captions ---------------- */
  let lastPhase = '';
  function updateUI(t) {
    const p = clamp(t / CONFIG.duration);
    const phase = t < 1.0 ? 'in' : t < 5.2 ? 'out' : t < CONFIG.duration ? 'portrait' : 'done';
    if (phase !== lastPhase) {
      lastPhase = phase;
      hudPhase.textContent = { in: 'ZOOM IN ▸ 1 sentence', out: 'ZOOM OUT ▸ gathering', portrait: 'PORTRAIT ▸ assembling', done: 'DONE ▸ you' }[phase];
      stStep.textContent = { in: 'zoom in', out: 'zoom out', portrait: 'portrait', done: 'done' }[phase];
    }
    const zoomVal = 1 + 34.6 * clamp((camAt(t) - 1) / 3.3);
    hudZoom.textContent = zoomVal.toFixed(1) + '×';
    hudWords.textContent = Math.round(lerp(30, mosaicCount || 7188, easeInOut(clamp((t - 1) / 7)))).toLocaleString('en-US');
    prog.style.width = (p * 100).toFixed(1) + '%';
    stPct.textContent = Math.round(p * 100) + '%';
    const idx = Math.min(tabs.length - 1, Math.floor(p * tabs.length));
    tabs.forEach((el, i) => el.classList.toggle('act', i === idx));
    tag1.classList.toggle('on', t > 0.6 && t < 7.0);
    tag2.classList.toggle('on', t > 7.4);
    renderCode(t);
  }

  /* ---------------- main loop ---------------- */
  const TOTAL = CONFIG.duration + CONFIG.hold;
  let t0 = performance.now();
  let frozen = params.has('t') ? parseFloat(params.get('t')) : null;
  let ready = false;

  function frame(now) {
    if (ready) {
      let t = frozen !== null ? frozen : (now - t0) / 1000;
      if (frozen === null && t > TOTAL) {
        if (CONFIG.loop) { t0 = now; lastCodeKey = ''; t = 0; } else t = TOTAL;
      }
      render(t);
    }
    requestAnimationFrame(frame);
  }

  function replay() { t0 = performance.now(); lastCodeKey = ''; frozen = null; }

  /* ---------------- upload your own photo ---------------- */
  const fileInput = $('#file');
  async function useFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    await loadPhoto(url);
    buildAll(); replay();
    toast('Photo loaded. To keep it, save it as assets/photo.jpg');
  }
  $('#btnUpload').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => useFile(fileInput.files[0]));
  $('#btnReplay').addEventListener('click', replay);
  window.addEventListener('keydown', (e) => { if (e.key === 'r' || e.key === 'R') replay(); });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); useFile(e.dataTransfer.files[0]); });

  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 150); });

  /* ---------------- start ---------------- */
  (async () => {
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (_) { /* ignore */ } }
    const ok = await loadPhoto(CONFIG.photo);
    resize();
    ready = true;
    t0 = performance.now();
    if (!ok) toast('No photo found. Put yours at assets/photo.jpg, or tap “Your photo”.', 6000);
  })();
  requestAnimationFrame(frame);

  window.__seek = (t) => { frozen = t; }; // handy for testing: __seek(7.5)
})();
