// Illustrative layout. Orange flags record discoveries, not successful repairs.
(() => {
  const board = document.querySelector('.minefield');
  const field = board.querySelector('.field');
  const plane = field.querySelector('#sweep-plane');
  const inspector = field.querySelector('#inspector');
  const lift = inspector.querySelector('.lift');
  const status = board.querySelector('#sweep-state');
  const cells = new Map();
  for (const node of field.querySelectorAll('.cell')) {
    const [col, row] = Array.from(node.dataset.pos, Number);
    const {e: x, f: y} = node.transform.baseVal[0].matrix;
    const risk = node.classList.contains('risk');
    cells.set(node.dataset.pos, {node, col, row, x, y, risk, cap: node.querySelector('.cap')});
  }
  const at = (col, row) => cells.get(`${col}${row}`);
  const center = at(3, 3);
  const flags = Array.from(cells.values()).filter(tile => tile.risk);
  let current, previous, liftTimer, resetTimer;

  // Only covered, clear tiles away from any bug can start a chain reaction.
  for (const tile of cells.values()) {
    const adjacent = Array.from(cells.values()).filter(other => other !== tile &&
      Math.abs(tile.col - other.col) <= 1 && Math.abs(tile.row - other.row) <= 1);
    tile.reveal = tile.cap && !tile.risk && !adjacent.some(other => other.risk)
      ? adjacent.filter(other => other.cap) : [];
  }

  // Reveal one patch in distance order. The active tile never waits for a wave.
  function uncover(start) {
    const queue = [[start, 0]];
    for (const [tile, depth] of queue) {
      if (tile.node.classList.contains('open')) continue;
      tile.node.classList.add('open');
      tile.cap?.style.setProperty('--lag', `${depth * 45}ms`);
      for (const next of tile.reveal) queue.push([next, depth + 1]);
    }
  }

  function release() {
    clearTimeout(liftTimer);
    current?.node.classList.remove('active');
    for (const flag of flags) flag.node.classList.remove('folded');
    current = null;
    inspector.classList.remove('visible', 'inspecting');
  }

  function reset() {
    clearTimeout(resetTimer);
    release();
    previous = null;
    field.classList.remove('sweeping');
    for (const {node} of cells.values()) node.classList.remove('open');
    status.textContent = '';
  }

  function inspect(tile, keyboard = false) {
    clearTimeout(resetTimer);
    if (tile === current) return;
    release();
    current = tile;
    // The bug in the opening illustration leaves a flag like any other.
    center.node.classList.add('open');
    field.classList.add('sweeping');
    uncover(tile);
    tile.node.classList.add('active');
    // Fold a foreground pennant down to its bug when it would obscure the tile.
    for (const flag of flags) {
      if (flag.y > tile.y && flag.y - tile.y < 120 && Math.abs(flag.x + 18 - tile.x) < 70) {
        flag.node.classList.add('folded');
      }
    }
    inspector.setAttribute('transform', `translate(${tile.x} ${tile.y})`);
    // Scale the cutaway near the back edge to keep the raised lid in frame.
    const height = tile.risk ? 280 : 122;
    lift.setAttribute('transform', `scale(${Math.min(1, (tile.y - 6) / height)})`);
    inspector.classList.toggle('risk', tile.risk);
    inspector.classList.add('visible');
    // A quick pass leaves marks. Pausing over a tile lifts its code cover.
    if (keyboard) {
      inspector.classList.add('inspecting');
      const remaining = field.querySelectorAll('.cell:not(.open) .cap').length;
      status.textContent = `Row ${tile.row + 1}, column ${tile.col + 1}. ${tile.risk ? 'Bug flagged' : 'Clear'}. ${remaining} unchecked.`;
    } else {
      liftTimer = setTimeout(() => inspector.classList.add('inspecting'), 115);
    }
  }

  // Hit test the board plane, independent of raised lids and flags.
  plane.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(plane.getScreenCTM().inverse());
    const tile = at(Math.floor(point.x), Math.floor(point.y));
    if (!tile) return;
    // Fill skipped cells between samples of the same stroke.
    if (previous && tile !== current) {
      const dx = point.x - previous.x, dy = point.y - previous.y;
      const steps = Math.ceil(3 * Math.max(Math.abs(dx), Math.abs(dy)));
      for (let i = 1; i < steps; i++) {
        uncover(at(Math.floor(previous.x + dx * i / steps), Math.floor(previous.y + dy * i / steps)));
      }
    }
    previous = point;
    inspect(tile);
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
    if (board.matches(':focus-visible')) inspect(center, true);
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
    if (next) inspect(next, true);
  });
})();
