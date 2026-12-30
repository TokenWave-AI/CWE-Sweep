// Illustrative layout. Orange flags record discoveries, not successful repairs.
(() => {
  const board = document.querySelector('.minefield');
  const field = board.querySelector('.field');
  const plane = field.querySelector('#sweep-plane');
  const art = field.querySelector('#field-art');
  const inspector = field.querySelector('#inspector');
  const status = board.querySelector('#sweep-state');
  const cells = new Map();
  for (const node of field.querySelectorAll('.cell')) {
    const [col, row] = Array.from(node.dataset.pos, Number);
    const {e: x, f: y} = node.transform.baseVal[0].matrix;
    const risk = node.classList.contains('risk');
    const cap = node.querySelector('.cap');
    // A short wave from the rear corner to the front when the board resets.
    cap?.style.setProperty('--return', `${(6 - col + row) * 11}ms`);
    cells.set(node.dataset.pos, {node, col, row, x, y, risk, cap});
  }
  const at = (col, row) => cells.get(`${col}${row}`);
  const center = at(3, 3);
  const flags = Array.from(cells.values()).filter(tile => tile.risk);
  const dwellMs = 135;
  let current, raised, previous, anchor, liftTimer, resetTimer;

  for (const tile of cells.values()) {
    tile.lift = makeLift(tile);
    // Only covered, clear tiles away from a bug can start a chain reaction.
    const adjacent = Array.from(cells.values()).filter(other => other !== tile &&
      Math.abs(tile.col - other.col) <= 1 && Math.abs(tile.row - other.row) <= 1);
    tile.reveal = tile.cap && !tile.risk && !adjacent.some(other => other.risk)
      ? adjacent.filter(other => other.cap) : [];
  }

  // Replace the static fallback with the same artwork, now able to close and reopen.
  art.querySelector('.origin').remove();
  showDetail(center);

  function uncover(start) {
    const queue = [[start, 0]];
    for (const [tile, depth] of queue) {
      if (tile.node.classList.contains('open')) continue;
      tile.node.classList.add('open');
      tile.cap?.style.setProperty('--lag', `${depth * 45}ms`);
      for (const next of tile.reveal) queue.push([next, depth + 1]);
    }
  }

  // Keep the lift anchored to its tile so interrupted transitions reverse in place.
  function makeLift(tile) {
    const lift = field.querySelector(tile.risk ? '#discovery' : '#check-lift').cloneNode(true);
    lift.removeAttribute('id');
    lift.classList.add('lift');
    lift.setAttribute('transform', `translate(${tile.x} ${tile.y})`);
    // Scale the cutaway, but keep the tile beneath it flush with the board.
    const height = tile.risk ? 280 : 122;
    if (tile.y < height + 6) {
      lift.querySelector('.cutaway').setAttribute('transform', `scale(${(tile.y - 6) / height})`);
    }
    art.append(lift);
    return lift;
  }

  function showDetail(tile) {
    inspector.classList.toggle('inspecting', !!tile && tile === current);
    if (raised === tile) return;
    raised?.lift.classList.remove('raised');
    raised?.node.classList.remove('inspected');
    raised = tile;
    tile?.lift.classList.add('raised');
    tile?.node.classList.add('inspected');
    // Only a deliberate inspection folds flags that would obscure the tile.
    for (const flag of flags) {
      flag.node.classList.toggle('folded', !!tile && flag.y > tile.y &&
        flag.y - tile.y < 120 && Math.abs(flag.x + 18 - tile.x) < 70);
    }
  }

  function release() {
    clearTimeout(liftTimer);
    current?.node.classList.remove('active');
    current = previous = anchor = null;
    showDetail(null);
    inspector.classList.remove('visible');
  }

  function reset() {
    clearTimeout(resetTimer);
    release();
    field.classList.remove('sweeping');
    for (const {node} of cells.values()) node.classList.remove('open');
    showDetail(center);
    status.textContent = '';
  }

  function inspect(tile, pointer) {
    clearTimeout(resetTimer);
    if (tile !== current) {
      const nearby = current && Math.abs(tile.col - current.col) <= 1 && Math.abs(tile.row - current.row) <= 1;
      clearTimeout(liftTimer);
      anchor = null;
      current?.node.classList.remove('active');
      current = tile;
      // Entering directly at the raised center must not close and reopen it.
      showDetail(raised === tile ? tile : null);
      center.node.classList.add('open');
      field.classList.add('sweeping');
      uncover(tile);
      tile.node.classList.add('active');
      inspector.classList.toggle('tracking', !!nearby);
      inspector.setAttribute('transform', `translate(${tile.x} ${tile.y})`);
      inspector.classList.toggle('risk', tile.risk);
      inspector.classList.add('visible');
    }
    if (!pointer) {
      showDetail(tile);
      const remaining = field.querySelectorAll('.cell:not(.open) .cap').length;
      status.textContent = `Row ${tile.row + 1}, column ${tile.col + 1}. ${tile.risk ? 'Bug flagged' : 'Clear'}. ${remaining} unchecked.`;
      return;
    }
    if (raised === tile) return;
    if (!anchor || Math.hypot(pointer.clientX - anchor.x, pointer.clientY - anchor.y) > 5) {
      // Keep revealing on contact, but wait for the pointer to settle before lifting.
      anchor = {x: pointer.clientX, y: pointer.clientY};
      clearTimeout(liftTimer);
      liftTimer = setTimeout(() => showDetail(tile), dwellMs);
    }
  }

  // Hit test the board plane, independent of raised lids and flags.
  plane.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(plane.getScreenCTM().inverse());
    const tile = at(Math.floor(point.x), Math.floor(point.y));
    if (!tile) return;
    if (previous && tile !== current) {
      // Ignore small reversals on the seam between two tiles.
      if (Math.abs(point.x - current.col - .5) < .55 && Math.abs(point.y - current.row - .5) < .55) return;
      const dx = point.x - previous.x, dy = point.y - previous.y;
      const steps = Math.ceil(3 * Math.max(Math.abs(dx), Math.abs(dy)));
      for (let i = 1; i < steps; i++) {
        uncover(at(Math.floor(previous.x + dx * i / steps), Math.floor(previous.y + dy * i / steps)));
      }
    }
    previous = point;
    inspect(tile, event);
  });
  plane.addEventListener('pointerleave', event => {
    previous = null;
    if (!current || board.matches(':focus-visible')) return;
    // Give touch users time to see the tile after lifting their finger.
    if (event.pointerType !== 'touch') release();
    resetTimer = setTimeout(reset, event.pointerType === 'touch' ? 1800 : 720);
  });
  plane.addEventListener('pointercancel', reset);

  // One tab stop. Arrow keys follow the two axes of the isometric grid.
  const moves = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  board.tabIndex = 0;
  board.querySelector('#sweep-help').textContent += ' Use the arrow keys to explore. Escape resets the board.';
  board.addEventListener('focus', () => {
    if (board.matches(':focus-visible')) inspect(center);
  });
  board.addEventListener('blur', reset);
  board.addEventListener('keydown', event => {
    if (event.key === 'Escape') return reset();
    const step = moves[event.key];
    if (!step || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    previous = null;
    const {col, row} = current || center;
    const next = at(col + step[0], row + step[1]);
    if (next) inspect(next);
  });
})();
