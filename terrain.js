// An original landscape illustration. Surface heights are independent of benchmark scores.
(() => {
  const {sin, cos, exp, PI} = Math;
  const blue = '#0c54fa';
  const orange = '#ff5018';
  const width = 900, height = 580;
  let rows = 0;
  const cols = 240;
  const surface = [];

  function pen(id) {
    const canvas = document.getElementById(id);
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    ctx.lineJoin = 'round';
    return ctx;
  }
  const land = pen('land');
  const sweep = pen('sweep');
  const ridge = pen('ridge');

  function line(ctx, points, color, weight = 1, fill) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
  }
  function oval(ctx, [x, y], radius, fill, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * .54, 0, 0, PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  function flag(ctx, [x, y], h, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    oval(ctx, [0, 0], 15, 'white', orange);
    oval(ctx, [0, 0], 8, orange, orange);
    line(ctx, [[0, 0], [0, -h]], orange, 3);
    line(ctx, [[-1.5, -h - 1], [42, 13 - h], [-1.5, 26 - h]], null, 0, orange);
    ctx.restore();
  }

  // Warp two ground coordinates before projecting the ridges onto an oblique grid.
  const hills = [
    [.224, .287, .150, .185, 137], [.631, .29, .163, .187, 161],
    [.792, .82, .153, .143, 91], [.26, .74, .19, .148, 76],
    [.47, .535, .17, .137, 75], [.05, .68, .18, .18, 40],
    [.90, .055, .18, .148, 37], [.51, .89, .10, .14, 35],
  ];
  function elevation(u, v) {
    const x = u + .031 * cos(11*v - 3*u) + .012 * sin(15*u + 19*v);
    const y = v + .03 * sin(10*u + 2*v) + .008 * cos(19*v - 18*u);
    let h = 22 + 9*sin(15*x + 12*y) + 6*cos(19*x - 14*y) + 4*cos(23*x + 19*y)
      + 2*sin(38*u + 33*v) + 1.75*cos(40*v - 38*u);
    for (const [a, b, w, d, r] of hills) {
      h += r * exp(-(((x - a) / w) ** 2 + ((y - b) / d) ** 2));
    }
    return h;
  }
  function project(u, v, z = 0) {
    return [48 + 500*u + 300*v, 345 - 155*u + 189*v - z];
  }
  function cross([x, y], size) {
    line(land, [[x-size, y], [x+size, y]], '#83acff', 1.25);
    line(land, [[x, y-size], [x, y+size]], '#83acff', 1.25);
  }
  function drawGrid() {
    const grid = '#d3e3ff';
    for (let i = -2; i <= 12; i++) {
      line(land, [project(i/10, -.13), project(i/10, 1.14)], grid, .9);
      line(land, [project(-.15, i/10), project(1.17, i/10)], grid, .9);
    }
    for (let i = 0; i <= 4; i++) {
      for (let j = 0; j <= 4; j++) cross(project(.3*i - .1, .3*j - .1), 4);
    }
    for (let i = 0; i <= 100; i++) {
      const tick = i % 5 === 0 ? .067 : .05;
      line(land, [project(i/100, 1.04), project(i/100, 1 + tick)], '#699cfe');
      line(land, [project(-.04, i/100), project(-tick, i/100)], '#699cfe');
    }
    const fade = land.createRadialGradient(465, 328, 105, 465, 328, 460);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(.62, 'rgba(0,0,0,.1)');
    fade.addColorStop(1, 'black');
    land.globalCompositeOperation = 'destination-out';
    land.fillStyle = fade;
    land.fillRect(0, 0, width, height);
    const edge = land.createLinearGradient(0, 546, 0, height);
    edge.addColorStop(0, 'transparent');
    edge.addColorStop(1, 'black');
    land.fillStyle = edge;
    land.fillRect(0, 0, width, height);
    land.globalCompositeOperation = 'source-over';
    for (const [u, v, l] of [[0, 0, 131], [1, 0, 125], [1, 1, 182], [0, 1, 180], [1, .53, 182]]) {
      const [x, y] = project(u, v);
      land.setLineDash([4, 5]);
      line(land, [[x, y+10], [x, y-l]], '#83acff', .95);
      land.setLineDash([]);
      cross([x, y-l], 5);
    }
  }
  function drawLandscape() {
    const w = land.canvas.clientWidth;
    const density = w < 455 ? 74 : w < 600 ? 100 : w < 710 ? 122 : 146;
    if (rows === density) return;
    rows = density;
    const weight = 146 / rows;
    surface.length = 0;
    land.clearRect(0, 0, width, height);
    sweep.canvas.classList.remove('active');
    drawGrid();
    // Fill each profile before stroking it, so the near slopes hide the far ones.
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const row = Array.from({length: cols + 1}, (_, i) => project(i/cols, v, elevation(i/cols, v)));
      surface.push(row);
      line(land, [...row, project(1, v), project(0, v)], null, 0, 'white');
      line(land, row, blue, (j % 14 === 0 ? 1.55 : 1.15) * weight);
      if (j > 0) {
        for (let i = 0; i <= cols; i += 12) {
          line(land, [surface[j-1][i], row[i]], '#266cff', .8 * weight);
        }
      }
    }
    for (const [u,v,h] of [[.23, .285, 70], [.644, .30, 79], [.78, .8, 59]]) {
      flag(land, project(u, v, elevation(u, v)), h, 1 + .12 * (weight - 1));
    }
  }

  // Reuse the same elevation field at eye level on the closing page.
  function drawRidge() {
    const y = (u, v) => 145 + 34*v - .62*elevation(u, v);
    for (let j = 0; j <= 45; j++) {
      const v = .15 + j / 62;
      const row = Array.from({length: cols + 1}, (_, i) => [520*i/cols, y(i/cols, v)]);
      line(ridge, [...row, [520, 180], [0, 180]], null, 0, '#10141c');
      line(ridge, row, '#6e9bff', 1.15);
    }
    flag(ridge, [520 * .65, y(.65, .30)], 60, .62);
  }
  // A close crop of the linework for the film jacket.
  function drawCover() {
    const ink = pen('close-up');
    const color = ink.createLinearGradient(0, 0, 640, 360);
    color.addColorStop(0, '#143fc5');
    color.addColorStop(.7, '#0c57fd');
    color.addColorStop(1, '#1651de');
    ink.fillStyle = color;
    ink.fillRect(0, 0, 640, 360);
    for (let j = 0; j <= 145; j++) {
      const v = j / 145;
      const row = Array.from({length: 220}, (_, i) => {
        const x = 3*i;
        const u = .06 + x / 905;
        return [x, 123 + 432*v - x*.206 - 1.85*elevation(u + .28*v, v)];
      });
      line(ink, [...row, [657, 650], [0, 650]], null, 0, color);
      line(ink, row, j % 9 === 0 ? '#e0f4ff' : '#8cbaff', j % 9 === 0 ? 1.7 : .9);
    }
  }
  drawLandscape();
  new ResizeObserver(drawLandscape).observe(land.canvas);
  drawRidge();
  drawCover();

  // Choose the visible profile under the cursor. X is linear within each row.
  function nearest(x, y) {
    let best = 90 ** 2, found;
    for (let j = rows; j >= 0; j--) {
      const col = Math.round((x - surface[j][0][0]) * cols / 500);
      const i = Math.max(0, Math.min(cols, col));
      const [px, py] = surface[j][i];
      const distance = (x-px) ** 2 + (y-py) ** 2;
      if (distance < best) {
        best = distance;
        found = {i, j};
        if (best < 2) break;
      }
    }
    return found;
  }
  function highlight({i, j}) {
    sweep.clearRect(0, 0, width, height);
    const row = surface[j];
    const end = project(-.06, j/rows);
    const [x, y] = row[i];
    line(sweep, [...row, project(1, j/rows), end], null, 0, 'rgba(255,81,24,.11)');
    sweep.setLineDash([4, 4]);
    line(sweep, [end, row[0]], orange, 1.6);
    line(sweep, [[x, y], project(i/cols, j/rows)], orange, 1.6);
    sweep.setLineDash([]);
    line(sweep, row, 'white', 6);
    line(sweep, row, orange, 3.1);
    oval(sweep, end, 5, orange, orange);
    oval(sweep, row[i], 14, 'white', orange);
    oval(sweep, row[i], 7, orange, orange);
    sweep.canvas.classList.add('active');
  }
  let pending = 0;
  function clear() {
    cancelAnimationFrame(pending);
    pending = 0;
    sweep.canvas.classList.remove('active');
  }
  let position;
  function follow(event) {
    if (event.pointerType === 'touch') return;
    position = event;
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      const rect = sweep.canvas.getBoundingClientRect();
      const point = nearest((position.clientX - rect.left) * width / rect.width,
        (position.clientY - rect.top) * height / rect.height);
      if (point) highlight(point);
      else clear();
    });
  }
  sweep.canvas.addEventListener('pointermove', follow);
  sweep.canvas.addEventListener('pointerleave', clear);
  sweep.canvas.addEventListener('pointercancel', clear);
})();
