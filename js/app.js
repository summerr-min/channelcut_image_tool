/* 채널컷 — 상품 이미지 한 장을 채널별 규격으로 바꾸는 브라우저 도구
   모든 처리는 Canvas로 브라우저 안에서만  서버로 보내는 것은 없음 */
(() => {
  'use strict';

  const GROUPS = [
    { id: 'commerce', name: '커머스' },
    { id: 'sns', name: 'SNS' },
    { id: 'web', name: '웹사이트' },
  ];
  const PRESETS = [
    {
      g: 'commerce',
      id: 'thumb',
      name: '상품 썸네일',
      w: 1000,
      h: 1000,
      on: true,
    },
    {
      g: 'commerce',
      id: 'detail',
      name: '상세 첫 컷',
      w: 860,
      h: 1100,
      on: false,
    },
    {
      g: 'commerce',
      id: 'banner',
      name: '기획전 배너',
      w: 1920,
      h: 1080,
      on: true,
    },
    {
      g: 'commerce',
      id: 'mbanner',
      name: '모바일 띠배너',
      w: 1080,
      h: 360,
      on: false,
    },
    { g: 'sns', id: 'feed', name: '인스타 피드', w: 1080, h: 1350, on: true },
    {
      g: 'sns',
      id: 'square',
      name: '인스타 정사각',
      w: 1080,
      h: 1080,
      on: false,
    },
    { g: 'sns', id: 'reels', name: '스토리·릴스', w: 1080, h: 1920, on: true },
    { g: 'sns', id: 'yt', name: '유튜브 썸네일', w: 1280, h: 720, on: false },
    { g: 'sns', id: 'x', name: 'X 게시물', w: 1600, h: 900, on: false },
    {
      g: 'web',
      id: 'hero',
      name: '메인 비주얼 PC',
      w: 1920,
      h: 600,
      on: false,
    },
    {
      g: 'web',
      id: 'mhero',
      name: '메인 비주얼 모바일',
      w: 1080,
      h: 1440,
      on: false,
    },
    {
      g: 'web',
      id: 'og',
      name: '링크 미리보기(OG)',
      w: 1200,
      h: 630,
      on: false,
    },
  ];
  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_PIXELS = 50e6;
  const FONT =
    '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';

  const $ = (id) => document.getElementById(id);
  const state = {
    img: null, // HTMLImageElement
    name: 'product',
    focus: { x: 0.5, y: 0.5 },
    presets: PRESETS.map((p) => ({ ...p })),
    autoColor: '#ffffff',
    tab: 'commerce',
  };

  /* ---------- 설정 읽기 ---------- */
  const radio = (name) =>
    document.querySelector(`input[name="${name}"]:checked`).value;
  function readOpts() {
    return {
      fit: radio('fit'),
      fill: radio('fill'),
      fillColor: $('fillColor').value,
      pad: +$('pad').value / 100,
      badge: $('badge').value.trim(),
      caption: $('caption').value.trim(),
      badgePos: $('badgePos').value,
      badgeColor: $('badgeColor').value,
      fmt: radio('fmt'),
    };
  }

  /* ---------- 채널 칩 ---------- */
  function renderTabs() {
    const box = $('tabs');
    box.innerHTML = '';
    GROUPS.forEach((gr) => {
      const n = state.presets.filter((p) => p.g === gr.id && p.on).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(state.tab === gr.id));
      b.innerHTML = `${gr.name}${n ? ` <em>${n}</em>` : ''}`;
      b.addEventListener('click', () => {
        state.tab = gr.id;
        renderChips();
      });
      box.appendChild(b);
    });
  }

  function renderChips() {
    renderTabs();
    const box = $('presets');
    box.innerHTML = '';
    state.presets.forEach((p, i) => {
      if (p.g !== state.tab) return;
      const label = document.createElement('label');
      label.className = 'chip';
      label.innerHTML =
        `<input type="checkbox" ${p.on ? 'checked' : ''}>` +
        `<span>${p.name}<small>${p.w} × ${p.h}</small></span>`;
      label.querySelector('input').addEventListener('change', (e) => {
        p.on = e.target.checked;
        renderTabs();
        render();
      });
      if (p.custom) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'chip__del';
        del.setAttribute('aria-label', `${p.name} 삭제`);
        del.textContent = '×';
        del.addEventListener('click', (e) => {
          e.preventDefault();
          state.presets.splice(i, 1);
          renderChips();
          render();
        });
        label.appendChild(del);
      }
      box.appendChild(label);
    });
  }

  $('addCustom').addEventListener('click', () => {
    const w = Math.round(+$('cw').value);
    const h = Math.round(+$('ch').value);
    if (!(w >= 100 && w <= 4000 && h >= 100 && h <= 4000)) {
      toast('가로·세로는 100~4000 사이로 넣어 주세요.');
      return;
    }
    state.presets.push({
      g: state.tab,
      id: `custom${w}x${h}`,
      name: '직접 입력',
      w,
      h,
      on: true,
      custom: true,
    });
    $('cw').value = $('ch').value = '';
    renderChips();
    render();
  });

  /* ---------- 사진 불러오기 ---------- */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast('PNG, JPG, WebP 사진만 넣을 수 있어요.');
      return;
    }
    if (file.size > MAX_BYTES) {
      toast('20MB보다 작은 사진을 넣어 주세요.');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth * img.naturalHeight > MAX_PIXELS) {
        toast('사진이 너무 커요. 5천만 화소 이하로 줄여 주세요.');
        URL.revokeObjectURL(url);
        return;
      }
      state.name =
        (file.name || 'product')
          .replace(/\.[^.]+$/, '')
          .replace(/[^\w가-힣-]+/g, '_')
          .slice(0, 40) || 'product';
      setImage(img, url);
      $('srcInfo').textContent =
        `${img.naturalWidth} × ${img.naturalHeight}px · 사진에서 중심이 될 곳을 클릭하세요.`;
    };
    img.onerror = () => toast('사진을 열지 못했어요. 다른 파일로 해 볼까요?');
    img.src = url;
  }

  function setImage(img, url) {
    if (state.img && state.img.src.startsWith('blob:'))
      URL.revokeObjectURL(state.img.src);
    state.img = img;
    state.focus = { x: 0.5, y: 0.5 };
    state.autoColor = averageColor(img);
    if (radio('fill') === 'color') $('fillColor').value = state.autoColor;
    $('srcImg').src = url;
    $('dropEmpty').hidden = true;
    $('dropPreview').hidden = false;
    $('zipBtn').disabled = false;
    placeDot();
    render();
  }

  const drop = $('drop');
  drop.addEventListener('click', (e) => {
    if (state.img && e.target.closest('#dropPreview')) return; // 사진 위 클릭은 중심 지정
    $('file').click();
  });
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      $('file').click();
    }
  });
  $('file').addEventListener('change', (e) => {
    loadFile(e.target.files[0]);
    e.target.value = '';
  });
  ['dragenter', 'dragover'].forEach((t) =>
    drop.addEventListener(t, (e) => {
      e.preventDefault();
      drop.classList.add('is-over');
    }),
  );
  ['dragleave', 'drop'].forEach((t) =>
    drop.addEventListener(t, (e) => {
      e.preventDefault();
      drop.classList.remove('is-over');
    }),
  );
  drop.addEventListener('drop', (e) => loadFile(e.dataTransfer.files[0]));
  window.addEventListener('paste', (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) =>
      i.type.startsWith('image/'),
    );
    if (item) loadFile(item.getAsFile());
  });

  // 중심점 지정
  $('srcImg').addEventListener('click', (e) => {
    const r = e.target.getBoundingClientRect();
    state.focus = {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
    placeDot();
    render();
  });
  function placeDot() {
    const img = $('srcImg');
    const dot = $('focusDot');
    const place = () => {
      dot.style.left = `${img.offsetLeft + img.offsetWidth * state.focus.x}px`;
      dot.style.top = `${img.offsetTop + img.offsetHeight * state.focus.y}px`;
    };
    if (img.complete) place();
    else img.onload = place;
  }
  window.addEventListener('resize', () => state.img && placeDot());

  // 예시 사진: 외부 파일 없이 Canvas로 그린 가상 상품
  $('sampleBtn').addEventListener('click', () => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 900;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 900);
    bg.addColorStop(0, '#efe6da');
    bg.addColorStop(1, '#d9cbb8');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1200, 900);
    g.fillStyle = 'rgba(0,0,0,.12)';
    g.beginPath();
    g.ellipse(600, 760, 230, 40, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2f5d50';
    roundRect(g, 470, 260, 260, 500, 60);
    g.fill();
    g.fillStyle = '#244a40';
    roundRect(g, 520, 170, 160, 110, 24);
    g.fill();
    g.fillStyle = '#f5f1ea';
    roundRect(g, 500, 430, 200, 150, 14);
    g.fill();
    g.fillStyle = '#2f5d50';
    g.font = `800 40px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('SAMPLE', 600, 500);
    g.font = `500 24px ${FONT}`;
    g.fillText('500ml', 600, 545);
    c.toBlob((b) => {
      const url = URL.createObjectURL(b);
      const img = new Image();
      img.onload = () => {
        state.name = 'sample';
        setImage(img, url);
        $('srcInfo').textContent =
          '예시 사진(1200 × 900px)이에요. 중심이 될 곳을 클릭해 보세요.';
      };
      img.src = url;
    }, 'image/png');
  });

  /* ---------- 그리기 ---------- */
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function averageColor(img) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 1, 1);
    const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
    return (
      '#' + [r, gr, b].map((v) => v.toString(16).padStart(2, '0')).join('')
    );
  }

  // 원하는 크기(W×H)의 canvas에 그려서 돌려줌
  function draw(W, H, o) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    const img = state.img;
    const iw = img.naturalWidth,
      ih = img.naturalHeight;

    if (o.fit === 'cover') {
      const s = Math.max(W / iw, H / ih);
      const dw = iw * s,
        dh = ih * s;
      // 중심점이 화면 가운데에 오도록, 단 빈 곳이 생기지 않게 제한
      const dx = clamp(W / 2 - dw * state.focus.x, W - dw, 0);
      const dy = clamp(H / 2 - dh * state.focus.y, H - dh, 0);
      g.drawImage(img, dx, dy, dw, dh);
    } else {
      const s = Math.min(W / iw, H / ih) * (1 - o.pad * 2);
      const dw = Math.round(iw * s),
        dh = Math.round(ih * s);
      const dx = Math.round((W - dw) / 2),
        dy = Math.round((H - dh) / 2);
      fillBackground(g, W, H, o, { dx, dy, dw, dh });
      g.drawImage(img, dx, dy, dw, dh);
    }
    drawText(g, W, H, o);
    return c;
  }

  function fillBackground(g, W, H, o, r) {
    const img = state.img;
    if (o.fill === 'color') {
      g.fillStyle = o.fillColor;
      g.fillRect(0, 0, W, H);
    } else if (o.fill === 'blur') {
      // ctx.filter(blur)는 사파리에서 지원이 불안정해서, 작게 줄였다가 두 번에 나눠 키우는 방식으로 흐리게 만듦
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * 1.1;
      const dw = img.naturalWidth * s,
        dh = img.naturalHeight * s;
      const tiny = document.createElement('canvas');
      tiny.width = Math.max(4, Math.round(W / 32));
      tiny.height = Math.max(4, Math.round(H / 32));
      const tg = tiny.getContext('2d');
      tg.imageSmoothingQuality = 'high';
      tg.drawImage(img, (W - dw) / 2 / 32, (H - dh) / 2 / 32, dw / 32, dh / 32);
      const mid = document.createElement('canvas');
      mid.width = Math.max(8, Math.round(W / 8));
      mid.height = Math.max(8, Math.round(H / 8));
      const mg = mid.getContext('2d');
      mg.imageSmoothingQuality = 'high';
      mg.drawImage(tiny, 0, 0, mid.width, mid.height);
      g.drawImage(mid, 0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.fillRect(0, 0, W, H);
    } else {
      // 가장자리 늘리기: 사진 테두리 1줄을 바깥쪽으로 늘려 채움
      const iw = img.naturalWidth,
        ih = img.naturalHeight;
      g.fillStyle = state.autoColor;
      g.fillRect(0, 0, W, H);
      g.drawImage(img, 0, 0, 1, ih, 0, r.dy, r.dx + 1, r.dh); // 왼쪽
      g.drawImage(
        img,
        iw - 1,
        0,
        1,
        ih,
        r.dx + r.dw - 1,
        r.dy,
        W - r.dx - r.dw + 1,
        r.dh,
      ); // 오른쪽
      g.drawImage(img, 0, 0, iw, 1, r.dx, 0, r.dw, r.dy + 1); // 위
      g.drawImage(
        img,
        0,
        ih - 1,
        iw,
        1,
        r.dx,
        r.dy + r.dh - 1,
        r.dw,
        H - r.dy - r.dh + 1,
      ); // 아래
      // 모서리
      g.drawImage(img, 0, 0, 1, 1, 0, 0, r.dx + 1, r.dy + 1);
      g.drawImage(
        img,
        iw - 1,
        0,
        1,
        1,
        r.dx + r.dw - 1,
        0,
        W - r.dx - r.dw + 1,
        r.dy + 1,
      );
      g.drawImage(
        img,
        0,
        ih - 1,
        1,
        1,
        0,
        r.dy + r.dh - 1,
        r.dx + 1,
        H - r.dy - r.dh + 1,
      );
      g.drawImage(
        img,
        iw - 1,
        ih - 1,
        1,
        1,
        r.dx + r.dw - 1,
        r.dy + r.dh - 1,
        W - r.dx - r.dw + 1,
        H - r.dy - r.dh + 1,
      );
    }
  }

  function drawText(g, W, H, o) {
    const base = Math.min(W, H);
    const m = Math.round(base * 0.05);
    if (o.badge) {
      const fs = Math.round(base * 0.065);
      g.font = `800 ${fs}px ${FONT}`;
      const tw = g.measureText(o.badge).width;
      const bw = tw + fs * 1.1,
        bh = fs * 1.7;
      const right = o.badgePos.endsWith('r');
      const bottom = o.badgePos.startsWith('b');
      const capH = o.caption ? base * 0.12 : 0;
      const x = right ? W - m - bw : m;
      const y = bottom ? H - m - bh - capH : m;
      g.fillStyle = o.badgeColor;
      roundRect(g, x, y, bw, bh, bh / 2);
      g.fill();
      g.fillStyle = readableText(o.badgeColor);
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillText(o.badge, x + bw / 2, y + bh / 2 + fs * 0.04);
    }
    if (o.caption) {
      const fs = Math.round(base * 0.045);
      const bh = Math.round(base * 0.12);
      g.fillStyle = 'rgba(20,20,24,.78)';
      g.fillRect(0, H - bh, W, bh);
      g.font = `700 ${fs}px ${FONT}`;
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(o.caption, W / 2, H - bh / 2, W - m * 2);
    }
  }

  function readableText(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = n >> 16,
      gr = (n >> 8) & 255,
      b = n & 255;
    return (r * 299 + gr * 587 + b * 114) / 1000 > 160 ? '#1d1f24' : '#ffffff';
  }

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* ---------- 결과 그리드 ---------- */
  // 입력이 연달아 올 때 한 번만 그리도록 묶음. requestAnimationFrame은 숨은 탭에서 멈춰서 setTimeout 사용
  let timer = 0;
  function render() {
    clearTimeout(timer);
    timer = setTimeout(doRender, 30);
  }
  function doRender() {
    const grid = $('grid');
    const list = state.presets.filter((p) => p.on);
    if (!state.img) return;
    if (!list.length) {
      grid.innerHTML =
        '<p class="empty">채널 규격을 하나 이상 골라 주세요.</p>';
      $('zipBtn').disabled = true;
      return;
    }
    $('zipBtn').disabled = false;
    const o = readOpts();
    grid.innerHTML = '';
    list.forEach((p) => {
      const card = document.createElement('article');
      card.className = 'card';
      const wrap = document.createElement('div');
      wrap.className = 'card__img';
      const canvas = draw(p.w, p.h, o);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${p.name} ${p.w}×${p.h} 미리보기`);
      wrap.appendChild(canvas);
      const meta = document.createElement('div');
      meta.className = 'card__meta';
      meta.innerHTML = `<div><strong>${p.name}</strong><small>${p.w} × ${p.h}</small></div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-sub';
      btn.textContent = '받기';
      btn.setAttribute('aria-label', `${p.name} 이미지 받기`);
      btn.addEventListener('click', async () => {
        const blob = await toBlob(canvas, o.fmt);
        save(blob, fileName(p, o.fmt));
      });
      meta.appendChild(btn);
      card.append(wrap, meta);
      grid.appendChild(card);
    });
    $('resultInfo').textContent =
      `${list.length}개 규격 · 설정을 바꾸면 바로 다시 그려요.`;
  }

  const EXT = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' };
  const fileName = (p, fmt) =>
    `${state.name}_${p.id}_${p.w}x${p.h}.${EXT[fmt]}`;
  const toBlob = (canvas, fmt) =>
    new Promise((res) =>
      canvas.toBlob(res, fmt, fmt === 'image/png' ? undefined : 0.9),
    );

  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  $('zipBtn').addEventListener('click', async () => {
    if (!state.img) return;
    if (typeof JSZip === 'undefined') {
      toast('ZIP 기능을 불러오지 못했어요. 각 이미지의 [받기]를 눌러 주세요.');
      return;
    }
    const btn = $('zipBtn');
    btn.disabled = true;
    btn.textContent = '만드는 중…';
    try {
      const o = readOpts();
      const zip = new JSZip();
      for (const p of state.presets.filter((x) => x.on)) {
        zip.file(fileName(p, o.fmt), await toBlob(draw(p.w, p.h, o), o.fmt));
      }
      save(
        await zip.generateAsync({ type: 'blob' }),
        `${state.name}_채널컷.zip`,
      );
      toast('ZIP 파일을 받았어요.');
    } catch (err) {
      console.error(err);
      toast('ZIP을 만들다 문제가 생겼어요. 각 이미지의 [받기]를 써 주세요.');
    } finally {
      btn.disabled = false;
      btn.textContent = '전체 ZIP 받기';
    }
  });

  /* ---------- 설정 변경 ---------- */
  document.querySelectorAll('input[name="fit"]').forEach((el) =>
    el.addEventListener('change', () => {
      $('fillOpts').hidden = radio('fit') === 'cover';
      render();
    }),
  );
  document.querySelectorAll('input[name="fill"]').forEach((el) =>
    el.addEventListener('change', () => {
      $('colorRow').hidden = radio('fill') !== 'color';
      if (radio('fill') === 'color' && state.img)
        $('fillColor').value = state.autoColor;
      render();
    }),
  );
  $('autoColor').addEventListener('click', () => {
    if (!state.img) return toast('먼저 사진을 넣어 주세요.');
    $('fillColor').value = state.autoColor;
    render();
  });
  $('pad').addEventListener('input', () => {
    $('padOut').textContent = $('pad').value;
    render();
  });
  ['fillColor', 'badge', 'caption', 'badgePos', 'badgeColor'].forEach((id) =>
    $(id).addEventListener('input', render),
  );
  document
    .querySelectorAll('input[name="fmt"]')
    .forEach((el) => el.addEventListener('change', render));

  /* ---------- 알림 ---------- */
  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 2600);
  }

  renderChips();
  // 아이폰·아이패드 사파리는 download 속성으로 바로 저장되지 않는 경우가 있어 안내를 보여 줌
  const isIOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('iosHint').hidden = !isIOS;
  // 웹폰트가 늦게 오면 문구가 기본 글꼴로 그려지므로, 폰트가 준비되면 다시 그림
  if (document.fonts) document.fonts.ready.then(() => state.img && render());
})();
