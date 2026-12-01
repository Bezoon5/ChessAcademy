/* Chess Academy – interactive board.
   Tap-tap or drag to move, animated pieces, legal-move dots, promotion picker and hint arrows. */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const idxToSq = i => FILES[i & 7] + (8 - (i >> 3));
  const sqToIdx = s => (8 - Number(s[1])) * 8 + FILES.indexOf(s[0]);
  const isWhite = p => p === p.toUpperCase();

  class Board {
    /* opts: { getDests(sq) -> [sq], canPick(piece, sq) -> bool, onMove(from, to, promo) } */
    constructor(el, opts) {
      this.el = el; this.opts = opts || {};
      this.orientation = 'w';
      this.pos = new Array(64).fill('');
      this.pieceEls = new Array(64).fill(null);
      this.selected = null; this.dests = [];
      this.last = null; this.checkSq = null;
      this.showDots = true;
      el.innerHTML = '<div class="sqs"></div><div class="pcs"></div><svg class="arrows" viewBox="0 0 8 8"><defs><marker id="ah" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="rgba(21,120,27,.85)"/></marker></defs></svg>';
      this.sqLayer = el.querySelector('.sqs'); this.pcLayer = el.querySelector('.pcs'); this.svg = el.querySelector('.arrows');
      this.sqEls = [];
      for (let i = 0; i < 64; i++) { const d = document.createElement('div'); this.sqEls.push(d); this.sqLayer.appendChild(d); }
      this.layoutSquares();
      this.bindInput();
    }

    // visual cell (0..63, top-left first) for a board index, given orientation
    cellOf(i) { return this.orientation === 'w' ? i : 63 - i; }
    xy(i) { const c = this.cellOf(i); return [c & 7, c >> 3]; }

    layoutSquares() {
      for (let c = 0; c < 64; c++) {
        const i = this.orientation === 'w' ? c : 63 - c, d = this.sqEls[c];
        const f = i & 7, r = i >> 3;
        d.className = 'sq ' + ((f + r) % 2 ? 'd' : 'l');
        d.dataset.sq = idxToSq(i);
        d.innerHTML = '';
        if ((c & 7) === 0) d.insertAdjacentHTML('beforeend', `<span class="coord rk">${8 - r}</span>`);
        if (c >> 3 === 7) d.insertAdjacentHTML('beforeend', `<span class="coord fl">${FILES[f]}</span>`);
      }
      this.paintMarks();
    }

    setOrientation(o) {
      if (o === this.orientation) return;
      this.orientation = o;
      this.layoutSquares();
      this.el.classList.remove('animate');
      this.pieceEls.forEach((el, i) => el && this.place(el, i));
      void this.el.offsetWidth;
      this.el.classList.add('animate');
      this.clearArrows();
    }

    place(el, i) { const [x, y] = this.xy(i); el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }

    makePiece(p) {
      const el = document.createElement('div');
      el.className = 'pc ' + (isWhite(p) ? 'w' : 'b');
      el.dataset.p = p;
      el.innerHTML = root.Pieces.pieceSVG(p) + `<span class="lbl">${p.toUpperCase()}</span>`;
      return el;
    }

    /* Set the position from a 64-length array (index 0 = a8). Pieces that moved slide to their new squares. */
    setPosition(arr, opts) {
      opts = opts || {};
      const old = this.pieceEls, next = new Array(64).fill(null);
      const spares = [], needs = [];
      for (let i = 0; i < 64; i++) {
        const want = arr[i] || '', el = old[i];
        if (el && el.dataset.p === want) next[i] = el;
        else { if (el) spares.push({ i, el }); if (want) needs.push({ i, p: want }); }
      }
      for (const n of needs) {
        let bestK = -1, bestD = 99;
        spares.forEach((s, k) => {
          if (s.el.dataset.p !== n.p) return;
          const d = Math.abs((s.i & 7) - (n.i & 7)) + Math.abs((s.i >> 3) - (n.i >> 3));
          if (d < bestD) { bestD = d; bestK = k; }
        });
        if (bestK >= 0) { next[n.i] = spares[bestK].el; spares.splice(bestK, 1); }
        else { const el = this.makePiece(n.p); this.place(el, n.i); this.pcLayer.appendChild(el); next[n.i] = el; }
      }
      for (const s of spares) {
        if (opts.animate === false) s.el.remove();
        else { s.el.classList.add('fade'); setTimeout(() => s.el.remove(), 220); }
      }
      if (opts.animate === false) this.el.classList.remove('animate');
      next.forEach((el, i) => el && this.place(el, i));
      if (opts.animate === false) { void this.el.offsetWidth; this.el.classList.add('animate'); }
      this.pieceEls = next;
      this.pos = arr.slice();
      if (!opts.keepSelection) this.deselect(); else this.paintMarks();
    }

    redraw() {
      for (const el of this.pieceEls) if (el) el.remove();
      this.pieceEls = new Array(64).fill(null);
      this.setPosition(this.pos, { animate: false, keepSelection: true });
    }

    setPremove(p) { this.pre = p ? [p.from, p.to] : null; this.paintMarks(); }

    setMarks(last, checkSq) { this.last = last; this.checkSq = checkSq; this.paintMarks(); }

    paintMarks() {
      const lastSqs = this.last ? [this.last.from, this.last.to] : [];
      for (const d of this.sqEls) {
        const s = d.dataset.sq;
        d.classList.toggle('last', lastSqs.includes(s));
        d.classList.toggle('sel', this.selected === s);
        d.classList.toggle('check', this.checkSq === s);
        d.classList.toggle('pre', !!(this.pre && this.pre.includes(s)));
        const isDest = this.dests.includes(s) && this.showDots;
        d.classList.toggle('dot', isDest && !this.pos[sqToIdx(s)]);
        d.classList.toggle('cap', isDest && !!this.pos[sqToIdx(s)]);
      }
    }

    select(sq) {
      this.selected = sq;
      this.dests = this.opts.getDests ? this.opts.getDests(sq) : [];
      this.paintMarks();
    }
    deselect() { this.selected = null; this.dests = []; this.paintMarks(); }

    squareAt(clientX, clientY) {
      const r = this.el.getBoundingClientRect();
      const x = Math.floor((clientX - r.left) / r.width * 8), y = Math.floor((clientY - r.top) / r.height * 8);
      if (x < 0 || x > 7 || y < 0 || y > 7) return null;
      const c = y * 8 + x;
      return idxToSq(this.orientation === 'w' ? c : 63 - c);
    }

    bindInput() {
      let drag = null;
      const canPick = sq => {
        const p = this.pos[sqToIdx(sq)];
        return p && (!this.opts.canPick || this.opts.canPick(p, sq));
      };
      this.el.addEventListener('pointerdown', e => {
        if (e.button > 0 || this.promoOpen) return;
        const sq = this.squareAt(e.clientX, e.clientY);
        if (!sq) return;
        if (this.selected && sq !== this.selected && this.dests.includes(sq)) { this.tryMove(this.selected, sq); return; }
        if (canPick(sq)) {
          const wasSelected = this.selected === sq;
          this.select(sq);
          const el = this.pieceEls[sqToIdx(sq)];
          const r = this.el.getBoundingClientRect();
          drag = { sq, el, startX: e.clientX, startY: e.clientY, moved: false, wasSelected, size: r.width / 8, rect: r };
          this.el.setPointerCapture(e.pointerId);
          e.preventDefault();
        } else {
          this.deselect();
          if (this.opts.onEmpty) this.opts.onEmpty(sq);
        }
      });
      this.el.addEventListener('pointermove', e => {
        if (!drag) return;
        const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 6) return;
        drag.moved = true;
        drag.el.classList.add('drag');
        const x = e.clientX - drag.rect.left - drag.size / 2, y = e.clientY - drag.rect.top - drag.size / 2;
        drag.el.style.transform = `translate(${x}px, ${y}px)`;
        const over = this.squareAt(e.clientX, e.clientY);
        this.sqEls.forEach(d => d.classList.toggle('hover', d.dataset.sq === over && this.dests.includes(over)));
      });
      const end = e => {
        if (!drag) return;
        const d = drag; drag = null;
        this.sqEls.forEach(x => x.classList.remove('hover'));
        d.el.classList.remove('drag');
        if (!d.moved) { if (d.wasSelected) this.deselect(); return; }
        const to = e.type === 'pointerup' ? this.squareAt(e.clientX, e.clientY) : null;
        if (to && to !== d.sq && this.dests.includes(to)) {
          // drop without the slide animation
          this.el.classList.remove('animate'); this.place(d.el, sqToIdx(to)); void this.el.offsetWidth;
          this.tryMove(d.sq, to, true);
          requestAnimationFrame(() => this.el.classList.add('animate'));
        } else {
          this.el.classList.remove('animate'); this.place(d.el, sqToIdx(d.sq)); void this.el.offsetWidth; this.el.classList.add('animate');
        }
      };
      this.el.addEventListener('pointerup', end);
      this.el.addEventListener('pointercancel', end);
    }

    async tryMove(from, to) {
      const p = this.pos[sqToIdx(from)];
      let promo;
      if (p && p.toLowerCase() === 'p' && (to[1] === '8' || to[1] === '1')) {
        promo = await this.choosePromotion(to, isWhite(p) ? 'w' : 'b');
        if (!promo) { this.setPosition(this.pos, { animate: false }); return; }
      }
      this.deselect();
      if (this.opts.onMove) this.opts.onMove(from, to, promo);
    }

    choosePromotion(to, color) {
      return new Promise(resolve => {
        this.promoOpen = true;
        const ov = document.createElement('div'); ov.className = 'promo';
        const col = document.createElement('div'); col.className = 'promo-col';
        const [x, y] = this.xy(sqToIdx(to));
        col.style.left = (x * 12.5) + '%';
        if (y === 0) col.style.top = '0'; else col.style.bottom = '0';
        const order = y === 0 ? 'qnrb' : 'bnrq';
        for (const t of order) {
          const b = document.createElement('button');
          const p = color === 'w' ? t.toUpperCase() : t;
          b.innerHTML = root.Pieces.pieceSVG(p); b.setAttribute('aria-label', { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t]);
          b.onclick = ev => { ev.stopPropagation(); done(t); };
          col.appendChild(b);
        }
        ov.appendChild(col);
        ov.addEventListener('pointerdown', ev => { ev.stopPropagation(); if (ev.target === ov) done(null); });
        const done = v => { ov.remove(); this.promoOpen = false; resolve(v); };
        this.el.appendChild(ov);
      });
    }

    clearArrows() { this.svg.querySelectorAll('.ar').forEach(n => n.remove()); }
    arrow(from, to) {
      const [x1, y1] = this.xy(sqToIdx(from)), [x2, y2] = this.xy(sqToIdx(to));
      const ax = x1 + .5, ay = y1 + .5, bx = x2 + .5, by = y2 + .5;
      const len = Math.hypot(bx - ax, by - ay), ex = bx - (bx - ax) / len * .32, ey = by - (by - ay) / len * .32;
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('class', 'ar');
      ln.setAttribute('x1', ax); ln.setAttribute('y1', ay); ln.setAttribute('x2', ex); ln.setAttribute('y2', ey);
      ln.setAttribute('stroke', 'rgba(21,120,27,.85)'); ln.setAttribute('stroke-width', '.17'); ln.setAttribute('stroke-linecap', 'round');
      ln.setAttribute('marker-end', 'url(#ah)');
      this.svg.appendChild(ln);
    }

    flash(text) {
      const o = document.createElement('div'); o.className = 'board-overlay';
      o.innerHTML = `<div class="flash">${text}</div>`;
      this.el.appendChild(o); setTimeout(() => o.remove(), 1200);
    }
    shake() { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); }
  }

  root.Board = Board;
})(window);
