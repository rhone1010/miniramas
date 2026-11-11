/* Stage B homepage only. Classic destinations remain intact until Stage C.
   Existing artwork paths and shared masthead/authentication are reused unchanged. */
(() => {
  'use strict';
  const base = '/homepage/assets/splash/';
  const decks = {
    portraits: [['Portrait_2B.jpg', 'A portrait transformed into a stained-glass bust'], ['Portrait_3B.jpg', 'A mosaic portrait'], ['Portrait_1B.jpg', 'A portrait transformed into an action figure']],
    groups: [['Group_3B.jpg', 'A group transformed into collectible figures'], ['Group_5B.jpg', 'A group transformed into a painting'], ['Group_1B.jpg', 'A group transformed into illustrated artwork']],
    pets: [['Pets_1B.jpg', 'A tabby cat transformed into mosaic artwork'], ['Pets_3B.jpg', 'A dachshund transformed into a plush toy'], ['Pets_4B.jpg', 'A kitten transformed into a collectible figure'], ['Pets_5B.jpg', 'A dog transformed into sheet-music artwork']]
  };
  const positions = { portraits: 0, groups: 0, pets: 0 };
  let peopleSeries = 'portraits';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 600px)');
  function paintDeck(kind, announce = false) {
    const series = kind === 'people' ? peopleSeries : 'pets';
    const slide = decks[series][positions[series]];
    const image = document.getElementById(kind + '-art');
    image.src = base + slide[0]; image.alt = slide[1];
    const dots = document.getElementById(kind + '-dots');
    dots.replaceChildren(...decks[series].map((item, i) => {
      const button = document.createElement('button'); button.type = 'button';
      button.setAttribute('aria-label', item[1]); button.setAttribute('aria-current', String(i === positions[series]));
      button.onclick = () => { positions[series] = i; paintDeck(kind, true); document.getElementById(kind + '-dots').children[i].focus(); };
      return button;
    }));
    if (kind === 'people') document.getElementById('people-action').href = '/' + series;
    if (announce) document.getElementById('slide-status').textContent = slide[1];
  }
  document.querySelectorAll('[data-slide]').forEach(button => {
    button.onclick = () => {
      const [kind, delta] = button.dataset.slide.split(':');
      const series = kind === 'people' ? peopleSeries : 'pets';
      positions[series] = (positions[series] + Number(delta) + decks[series].length) % decks[series].length;
      paintDeck(kind, true);
    };
  });
  document.querySelectorAll('[data-series]').forEach(button => {
    button.onclick = () => {
      peopleSeries = button.dataset.series;
      document.querySelectorAll('[data-series]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      paintDeck('people', true);
    };
  });
  paintDeck('people'); paintDeck('pets');

  // Preserve the source hero's front/back faces, perspective and continuous
  // 180-degree rotation. Independent card clocks add the approved manual pause.
  const pairs = [
    ['Portrait_2A.jpg', 'Portrait_2B.jpg', 'Portraits'],
    ['Portrait_3A.jpg', 'Portrait_3B.jpg', 'Portraits'],
    ['Pets_1A.jpg', 'Pets_1B.jpg', 'Pets'],
    ['Pets_3A.jpg', 'Pets_3B.jpg', 'Pets'],
    ['group-master-a.jpg', 'Group_3B.jpg', 'Groups'],
    ['Group_5A.jpg', 'Group_5B.jpg', 'Groups']
  ];
  const gallery = document.getElementById('transformation-gallery');
  let paused = reduced.matches, visible = false, last = performance.now();
  let activeCard = 0, mobileRemaining = 2000, mobileFlipped = false;
  const cards = pairs.map((pair, i) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'transformation-card';
    const flipper = document.createElement('span'); flipper.className = 'flipper';
    pair.slice(0, 2).forEach((file, face) => {
      const image = document.createElement('img'); image.src = base + file;
      image.alt = pair[2] + (face ? ' transformed artwork' : ' original photograph');
      image.className = face ? 'back' : 'front'; image.width = 1898; image.height = 1890;
      flipper.append(image);
    });
    const label = document.createElement('span'); label.className = 'flip-label';
    const flipIcon = document.createElement('span'); flipIcon.className = 'flip-icon';
    flipIcon.textContent = '↻'; flipIcon.setAttribute('aria-hidden', 'true');
    button.append(flipper, label, flipIcon); gallery.append(button);
    const card = { button, flipper, label, turns: mobile.matches ? 0 : 1, remaining: 4000 + i * 870, ready: false };
    function draw() {
      const after = card.turns % 2 === 1;
      flipper.style.transform = `rotateY(${card.turns * 180}deg)`;
      label.textContent = after ? 'Artwork' : 'Photograph';
      button.setAttribute('aria-label', `${pair[2]} transformation ${i + 1}: ${after ? 'artwork' : 'photograph'}. Flip card`);
      [...flipper.children].forEach((image, face) => image.setAttribute('aria-hidden', String(face !== (after ? 1 : 0))));
    }
    card.flip = () => { card.turns++; draw(); };
    card.showPhoto = () => { if (card.turns % 2) card.turns++; draw(); };
    button.onclick = () => {
      card.flip(); card.remaining = 5000;
      if (mobile.matches) { activeCard = i; mobileFlipped = true; mobileRemaining = 5000; }
    };
    draw();
    Promise.all([...flipper.children].map(image => image.decode())).then(() => { card.ready = true; }).catch(() => {
      // Keep the available face; one failed pair must not stop all other cards.
      card.ready = false;
    });
    return card;
  });
  const motionButton = document.getElementById('motion-toggle');
  function motionLabel() {
    motionButton.textContent = paused ? '▶' : 'Ⅱ';
    motionButton.setAttribute('aria-label', paused ? 'Play transformations' : 'Pause transformations');
    motionButton.setAttribute('aria-pressed', String(paused));
  }
  motionButton.onclick = () => { paused = !paused; last = performance.now(); motionLabel(); };
  reduced.addEventListener('change', () => { paused = reduced.matches; last = performance.now(); motionLabel(); });
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; last = performance.now(); }).observe(gallery);
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  const tick = () => {
    const now = performance.now(), delta = now - last; last = now;
    if (paused || document.hidden || !visible) return;
    if (mobile.matches) {
      if (!cards[activeCard].ready) return;
      mobileRemaining -= delta;
      if (mobileRemaining <= 0) {
        if (!mobileFlipped) { cards[activeCard].flip(); mobileFlipped = true; mobileRemaining = 3000; }
        else advance(1);
      }
      return;
    }
    cards.forEach(card => {
      if (!card.ready) return;
      card.remaining -= delta;
      if (card.remaining <= 0) { card.flip(); card.remaining = card.turns % 2 ? 6800 : 4000; }
    });
  };
  let timer = setInterval(tick, 100);
  window.addEventListener('pagehide', () => { clearInterval(timer); });
  // A restored back/forward-cache page receives fresh clocks without losing faces.
  window.addEventListener('pageshow', e => { if (e.persisted) { last = performance.now(); timer = setInterval(tick, 100); } });
  motionLabel();
  function selectMobileCard(index) {
    activeCard = index; cards[index].showPhoto();
    mobileFlipped = false; mobileRemaining = 2000; last = performance.now();
  }
  function advance(direction) {
    const step = gallery.firstElementChild.getBoundingClientRect().width + 14;
    if (mobile.matches) {
      selectMobileCard((activeCard + direction + cards.length) % cards.length);
      gallery.scrollTo({ left: activeCard * step, behavior: reduced.matches ? 'instant' : 'smooth' });
    } else gallery.scrollBy({ left: direction * step, behavior: reduced.matches ? 'instant' : 'smooth' });
  }
  // Swiping uses the same active card and clock as the advance buttons.
  let scrollSettled;
  gallery.addEventListener('scroll', () => {
    clearTimeout(scrollSettled);
    scrollSettled = setTimeout(() => {
      if (!mobile.matches) return;
      const step = gallery.firstElementChild.getBoundingClientRect().width + 14;
      const index = Math.min(cards.length - 1, Math.max(0, Math.round(gallery.scrollLeft / step)));
      if (index !== activeCard) selectMobileCard(index);
    }, 180);
  });
  mobile.addEventListener('change', () => {
    if (mobile.matches) { selectMobileCard(0); gallery.scrollTo({left:0,behavior:'instant'}); }
  });
  document.getElementById('gallery-prev').onclick = () => advance(-1);
  document.getElementById('gallery-next').onclick = () => advance(1);

  const dialog = document.getElementById('world-picker'); let worldTrigger;
  document.querySelectorAll('[data-world]').forEach(button => {
    button.onclick = () => {
      worldTrigger = button;
      document.getElementById('selected-world').textContent = button.textContent;
      dialog.querySelectorAll('[data-world-series]').forEach(link => {
        const series = link.dataset.worldSeries;
        link.hidden = button.dataset.world === 'ages-past' && series === 'groups';
        // Stage C will consume this explicit intent in its upload-first journey.
        // During Stage B these are real existing series destinations, not a
        // simulated generation flow or a second session model.
        link.href = '/' + series + '?creativeWorld=' + encodeURIComponent(button.dataset.world);
      });
      dialog.showModal();
    };
  });
  dialog.querySelector('.dialog-back').onclick = () => dialog.close();
  dialog.addEventListener('close', () => worldTrigger?.focus());
  dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });

  // Presentation changes are scoped to this isolated page. Keep the shared
  // menus, sign-in handlers, support destinations and beta guards intact.
  const brand = document.querySelector('.masthead__brand');
  if (brand) { brand.href = '/homepage/simplified/index.next.html'; brand.innerHTML = 'LITEN <span>&amp;</span> Co.'; }
  document.querySelectorAll('.mh-series-btn').forEach(button => {
    if (button.firstChild?.textContent.trim() === 'Gifts') button.firstChild.textContent = 'Gift Shop ';
  });
})();
