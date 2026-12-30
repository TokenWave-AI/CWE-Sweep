(() => {
  const toggle = document.getElementById("menu-toggle");
  const nav = document.getElementById("site-nav");
  document.documentElement.classList.add("js");
  function menu(open) {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.querySelector("span").textContent = open ? "Close" : "Menu";
  }
  toggle.addEventListener("click", () => menu(!nav.classList.contains("open")));
  nav.addEventListener("click", () => menu(false));
  document.addEventListener("click", (event) => {
    if (nav.classList.contains("open") && !event.target.closest("header")) menu(false);
  });
  document.addEventListener("focusin", (event) => {
    if (nav.classList.contains("open") && !event.target.closest("header")) menu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      menu(false);
      toggle.focus();
    }
  });
  window.matchMedia("(max-width: 780px)").addEventListener("change", () => menu(false));

  const links = Array.from(nav.querySelectorAll('a[href^="#"]'));
  const sections = links.map(link => document.querySelector(link.hash));
  const progress = document.getElementById("progress");
  let current = -1;
  function updateProgress() {
    const height = document.documentElement.scrollHeight - innerHeight;
    const scrolled = height > 0 ? Math.min(1, Math.max(0, scrollY / height)) : 0;
    const threshold = Math.min(innerHeight * .32, 190);
    let active = -1;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= threshold) active = index;
    });
    if (scrolled >= .995) active = sections.length - 1;
    if (active !== current) {
      links.forEach((link, i) => {
        if (i === active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      current = active;
    }
    progress.style.transform = "scaleX(" + scrolled + ")";
  }
  window.addEventListener("scroll", updateProgress, { passive: true });
  new ResizeObserver(updateProgress).observe(document.body);
  updateProgress();
})();

(() => {
  const controls = document.querySelectorAll(".switch button");
  const rows = Array.from(document.querySelectorAll(".distribution li"), item => {
    const bar = item.querySelector("meter");
    return {bar, number:item.querySelector("b"), repositories:bar.value, sites:Number(item.dataset.sites)};
  });
  for (const button of controls) {
    button.addEventListener("click", () => {
      const unit = button.dataset.unit;
      const max = Math.max(...rows.map(row => row[unit]));
      const total = rows.reduce((count, row) => count + row[unit], 0);
      for (const row of rows) {
        row.bar.max = max;
        row.bar.value = row[unit];
        row.number.textContent = row[unit];
      }
      for (const other of controls) other.setAttribute("aria-pressed", String(other === button));
      document.getElementById("chart-title").textContent =
        total + (unit === "sites" ? " annotated weakness sites" : " repositories");
    });
  }
})();


// Desktop and mobile sort the same rows. The original source order breaks ties.
(() => {
  const rankings = document.getElementById('rankings');
  const rows = Array.from(rankings.rows);
  const headers = Array.from(document.querySelectorAll('.metric'));
  const order = document.getElementById('order');
  const direction = document.getElementById('direction');
  const metrics = Array.from(order.options, option => option.textContent);
  let selected = 0, ascending = false;

  function sort(index, reverse = index === selected) {
    ascending = reverse ? !ascending : index === 4;
    selected = index;
    order.value = String(index);
    direction.classList.toggle('ascending', ascending);
    direction.setAttribute('aria-label', ascending ? 'Sort descending' : 'Sort ascending');
    headers.forEach(header => header.removeAttribute('aria-sort'));
    headers[index].setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
    const score = row => parseFloat(row.cells[index + 3].textContent);
    const sorted = [...rows].sort((a, b) => (score(a) - score(b)) * (ascending ? 1 : -1));
    sorted.forEach((row, rank) => {
      row.cells[0].textContent = String(rank + 1).padStart(2, '0');
      row.querySelector('.selected')?.classList.remove('selected');
      row.cells[index + 3].classList.add('selected');
    });
    rankings.replaceChildren(...sorted);
  }
  headers.forEach((header, i) => {
    header.setAttribute('aria-label', metrics[i]);
    const button = document.createElement('button');
    const label = document.createElement('span');
    label.append(...header.childNodes);
    button.type = 'button';
    button.setAttribute('aria-label', `Sort by ${metrics[i]}`);
    button.append(label, direction.firstElementChild.cloneNode(true));
    button.addEventListener('click', () => sort(i));
    header.append(button);
  });
  order.addEventListener('change', () => sort(Number(order.value)));
  direction.addEventListener('click', () => sort(selected));
  sort(0, false);

  document.querySelector('.export').addEventListener('click', () => {
    const data = [['Agent system', 'Harness', ...metrics.map(metric => `${metric} (%)`)]];
    for (const row of rankings.rows) {
      const system = row.cells[1];
      const scores = Array.from(row.cells).slice(3).map(cell => cell.textContent.replace('%', ''));
      data.push([system.firstChild.textContent, system.lastElementChild.textContent, ...scores]);
    }
    const csv = data.map(row => row.map(cell => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'CWE-Sweep-leaderboard.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
})();

// Open the same player from the cover and the article. Without JS the film plays inline.
(() => {
  const dialog = document.getElementById('player');
  if (!dialog.showModal) return;
  const video = document.querySelector('.film-frame video');
  const cover = document.querySelector('.film-cover');
  dialog.append(video);
  cover.hidden = false;
  for (const trigger of [document.querySelector('.watch'), cover]) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.showModal();
      video.play().catch(() => { /* Native controls remain available. */ });
    });
  }
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => video.pause());
})();
