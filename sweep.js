// The illustration has its own fixed layout, independent of the benchmark data.
(() => {
  const field = document.querySelector('.field');
  const cells = Array.from(field.querySelectorAll('.cell'), node => {
    const [x, y] = Array.from(node.dataset.pos, Number);
    return {node, x, y};
  });
  let current = null;

  // Inspect a small neighborhood. The lock opens the entire board, center first.
  function inspect(target) {
    if (target === current) return;
    current = target;
    const unlock = target?.id === 'padlock';
    const [u, v] = Array.from(target?.dataset.pos || '33', Number);
    field.classList.toggle('unlocked', unlock);
    for (const {node, x, y} of cells) {
      const d = Math.hypot(x - u, y - v);
      const open = !!target && (unlock || d <= 1.45);
      node.classList.toggle('target', node === target);
      node.classList.toggle('open', open);
      if (open) node.style.setProperty('--delay', `${Math.round(d * 55)}ms`);
    }
  }
  field.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const target = event.target.closest('.cell, #padlock');
    if (target || !event.target.closest('#matrix, #board-plate')) inspect(target);
  });
  field.addEventListener('pointerleave', () => inspect(null));
  field.addEventListener('pointercancel', () => inspect(null));
})();
