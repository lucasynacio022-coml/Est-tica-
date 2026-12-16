const WA_NUMBER = '5579988233559';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- Header, nav, FAB ---------- */
const header = $('#siteHeader');
const fab = $('.wa-fab');
const navLinks = $$('.nav__link');
const navTargets = navLinks.map((l) => $(l.getAttribute('href'))).filter(Boolean);

function onScroll() {
  const y = window.scrollY;
  header.classList.toggle('is-scrolled', y > 30);
  fab.classList.toggle('is-visible', y > window.innerHeight * 0.8);
  const pos = y + 160;
  let active = 0;
  navTargets.forEach((sec, i) => { if (sec.offsetTop <= pos) active = i; });
  navLinks.forEach((l, i) => l.classList.toggle('is-active', i === active));
  updateHero();
}

const menuToggle = $('#menuToggle');
const mobileNav = $('#mobileNav');
function setMenu(open) {
  mobileNav.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  mobileNav.setAttribute('aria-hidden', String(!open));
}
menuToggle.addEventListener('click', () => setMenu(!mobileNav.classList.contains('is-open')));
$$('a', mobileNav).forEach((a) => a.addEventListener('click', () => setMenu(false)));

/* ---------- Reveal ---------- */
const revealIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } });
}, { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach((el) => revealIO.observe(el));

/* ---------- Modals ---------- */
let lastFocus = null;
function openModal(id) {
  closeModals();
  const m = document.getElementById(id);
  if (!m) return;
  lastFocus = document.activeElement;
  m.classList.add('is-open');
  m.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  setTimeout(() => $('input, select, button.modal__close', m)?.focus(), 50);
}
function closeModals() {
  $$('.modal.is-open, .lightbox.is-open').forEach((m) => { m.classList.remove('is-open'); m.setAttribute('aria-hidden', 'true'); });
  document.body.style.overflow = '';
  lastFocus?.focus?.();
  lastFocus = null;
}
document.addEventListener('click', (e) => {
  const wa = e.target.closest('[data-wa-modal]');
  if (wa) {
    e.preventDefault();
    const topic = wa.dataset.waTopic || 'Avaliação Facial Individualizada';
    const sel = $('#agendamentoTopic');
    if (![...sel.options].some((o) => o.value === topic)) sel.add(new Option(topic, topic));
    sel.value = topic;
    openModal('agendamentoModal');
    return;
  }
  const op = e.target.closest('[data-modal-open]');
  if (op) { openModal(op.dataset.modalOpen); return; }
  if (e.target.closest('[data-modal-close]')) closeModals();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModals(); setMenu(false); } });

function sendWhatsApp(text) {
  window.open(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
$('#agendamentoForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const d = new FormData(e.target);
  sendWhatsApp(`Olá! Gostaria de agendar com o Dr. Eryck Guimarães na Clínica Lapidar.\n\nNome: ${d.get('nome')}\nWhatsApp: ${d.get('whatsapp')}\nInteresse: ${d.get('interesse')}\nMelhor período: ${d.get('periodo')}`);
  e.target.reset();
  closeModals();
});
// Set WORKSHOP_CHECKOUT_URL (Kiwify/Hotmart/Stripe) to send people straight to checkout.
const WORKSHOP_CHECKOUT_URL = '';
$('#workshopForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const d = new FormData(e.target);
  if (WORKSHOP_CHECKOUT_URL) window.open(WORKSHOP_CHECKOUT_URL, '_blank', 'noopener');
  else sendWhatsApp(`Olá! Quero garantir minha vaga no Workshop Reologia na Prática Clínica (lote R$ 99,00).\n\nNome: ${d.get('nome')}\nWhatsApp: ${d.get('whatsapp')}\nE-mail: ${d.get('email')}\nÁrea: ${d.get('profissao')}`);
  closeModals();
});

/* ---------- Lightbox ---------- */
$$('.result').forEach((card) => card.addEventListener('click', () => {
  const img = new Image();
  img.src = card.dataset.img;
  img.alt = card.dataset.title;
  $('#lbImg').replaceChildren(img);
  $('#lbTag').textContent = card.dataset.tag;
  $('#lbTitle').textContent = card.dataset.title;
  $('#lbDesc').textContent = card.dataset.desc;
  $('#lbCta').dataset.waTopic = card.dataset.title;
  lastFocus = card;
  const lb = $('#lightbox');
  lb.classList.add('is-open');
  lb.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  $('.modal__close', lb).focus();
}));

/* ---------- FAQ tabs ---------- */
$$('[data-faq]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-faq]').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-selected', String(x === b)); });
  $$('[data-faq-panel]').forEach((p) => { p.hidden = p.dataset.faqPanel !== b.dataset.faq; });
}));

/* ---------- Rheology simulator ---------- */
const RHEO = {
  alto: { plano: 'Supraperiosteal (malar, mento e ângulo mandibular)', leitura: 'Alta capacidade de projeção e resistência à deformação sob tensão muscular intensa.',
    f: { '0.1': [420, 68, '0.16'], '1.0': [580, 81, '0.14'], '10': [690, 92, '0.13'], '100': [790, 108, '0.14'] } },
  medio: { plano: 'Subcutâneo intermediário (sulco nasogeniano, lábios estruturados e têmporas)', leitura: 'Equilíbrio entre sustentação e maleabilidade para áreas de expressão facial dinâmica.',
    f: { '0.1': [185, 52, '0.28'], '1.0': [255, 64, '0.25'], '10': [315, 76, '0.24'], '100': [375, 91, '0.24'] } },
  baixo: { plano: 'Subdérmico superficial (olheiras, linhas finas e hidratação labial suave)', leitura: 'Máxima integração tecidual e baixíssimo risco de irregularidade em regiões de pele fina.',
    f: { '0.1': [64, 29, '0.45'], '1.0': [92, 38, '0.41'], '10': [118, 47, '0.40'], '100': [146, 59, '0.40'] } },
};
const rheo = { profile: 'alto', freq: '1.0' };
function renderRheo() {
  const prof = RHEO[rheo.profile];
  const [g1, g2, tan] = prof.f[rheo.freq];
  $('#valG1').textContent = `${g1} Pa`;
  $('#valG2').textContent = `${g2} Pa`;
  $('#valTan').textContent = tan;
  $('#valPlano').textContent = prof.plano;
  $('#valLeitura').textContent = prof.leitura;
  const keys = ['0.1', '1.0', '10', '100'];
  const xs = [45, 155, 265, 375];
  const y = (v) => (126 - (v / 850) * 102).toFixed(1);
  const pts = (i) => keys.map((k, j) => `${xs[j]},${y(prof.f[k][i])}`).join(' ');
  const ax = xs[keys.indexOf(rheo.freq)];
  $('#rheoChart').innerHTML = `
    <line x1="28" y1="126" x2="395" y2="126" stroke="rgba(255,255,255,.14)"/>
    <line x1="28" y1="75" x2="395" y2="75" stroke="rgba(255,255,255,.06)" stroke-dasharray="4 4"/>
    <line x1="28" y1="24" x2="395" y2="24" stroke="rgba(255,255,255,.06)" stroke-dasharray="4 4"/>
    <line x1="${ax}" y1="20" x2="${ax}" y2="126" stroke="rgba(212,167,85,.4)" stroke-dasharray="3 3"/>
    <polyline fill="none" stroke="#d4a755" stroke-width="2.5" stroke-linejoin="round" points="${pts(0)}"/>
    <polyline fill="none" stroke="#8fb3ff" stroke-width="2" stroke-dasharray="5 4" points="${pts(1)}"/>
    <circle cx="${ax}" cy="${y(g1)}" r="5" fill="#f7d781"/>
    <circle cx="${ax}" cy="${y(g2)}" r="4" fill="#8fb3ff"/>
    <text x="34" y="16" fill="#d4a755" font-size="10" font-family="Montserrat" font-weight="700">G' ELÁSTICO</text>
    <text x="120" y="16" fill="#8fb3ff" font-size="10" font-family="Montserrat" font-weight="700">G'' VISCOSO</text>
    ${keys.map((k, j) => `<text x="${xs[j]}" y="143" fill="rgba(255,255,255,.45)" font-size="9.5" text-anchor="middle" font-family="Montserrat">${k} rad/s</text>`).join('')}`;
}
$$('[data-profile]').forEach((b) => b.addEventListener('click', () => {
  rheo.profile = b.dataset.profile;
  $$('[data-profile]').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-selected', String(x === b)); });
  renderRheo();
}));
$$('[data-freq]').forEach((b) => b.addEventListener('click', () => {
  rheo.freq = b.dataset.freq;
  $$('[data-freq]').forEach((x) => x.classList.toggle('is-active', x === b));
  renderRheo();
}));
renderRheo();

/* ---------- Map (lazy) ---------- */
const mapSlot = $('#mapSlot');
new IntersectionObserver((entries, io) => {
  if (!entries[0].isIntersecting) return;
  io.disconnect();
  const f = document.createElement('iframe');
  f.src = mapSlot.dataset.src;
  f.title = 'Mapa da Clínica Lapidar em Aracaju';
  f.loading = 'lazy';
  f.referrerPolicy = 'no-referrer-when-downgrade';
  mapSlot.replaceChildren(f);
}, { rootMargin: '400px' }).observe(mapSlot);

$('#year').textContent = new Date().getFullYear();

/* ---------- Hero 3D ---------- */
const hero = $('.hero3d');
const heroCanvas = $('#heroCanvas');
const ring = $('.hero3d__ring');
const deg = $('#heroDeg');
const baFill = $('#baFill');
const baLabels = $$('[data-ba]');
const steps = $$('#heroSteps li');
const meterBars = $$('[data-meter]');
const meterVals = $$('[data-meter-val]');
let hero3d = null;

function heroProgress() {
  const r = hero.getBoundingClientRect();
  const total = r.height - window.innerHeight;
  return total > 0 ? clamp(-r.top / total, 0, 1) : 0;
}

function updateHero() {
  const p = heroProgress();
  hero3d?.setProgress(p);
  ring.style.setProperty('--p', p.toFixed(4));
  deg.textContent = `${Math.round(p * 360)}°`;
  baFill.style.width = `${(smooth(p, 0.18, 0.82) * 100).toFixed(1)}%`;
  baLabels[0].classList.toggle('is-on', p < 0.5);
  baLabels[1].classList.toggle('is-on', p >= 0.5);
  const step = p < 0.12 ? 0 : p < 0.62 ? 1 : 2;
  steps.forEach((li, i) => li.classList.toggle('is-active', i === step));
  // Expression-line intensity shown in the panel (the 3D shader uses the same curve).
  const offs = [0, 0.04, 0.08];
  meterBars.forEach((b, i) => {
    const w = 1 - smooth(p, 0.18 + offs[i], 0.78 + offs[i]);
    const v = 8 + 92 * w;
    b.style.transform = `scaleX(${(v / 100).toFixed(3)})`;
    meterVals[i].textContent = `${Math.round(v)}%`;
  });
}

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch { return false; }
}

function showFallback() {
  const img = new Image();
  img.className = 'hero3d__fallback';
  img.src = 'assets/img/hero-3d.webp';
  img.alt = 'Ilustração 3D de rosto feminino com pele suavizada após toxina botulínica';
  heroCanvas.replaceChildren(img);
  hero.classList.add('is-ready');
}

async function initHero() {
  if (!webglOK()) { showFallback(); return; }
  try {
    const { createHero } = await import('./hero3d.js');
    hero3d = await createHero(heroCanvas, { modelUrl: 'assets/models/bust.glb' });
    const setOffset = () => hero3d.setOffset(window.innerWidth > 980 ? 0.14 : 0);
    setOffset();
    window.addEventListener('resize', setOffset);
    hero.classList.add('is-ready');
    updateHero();
  } catch (err) {
    console.error(err);
    showFallback();
  }
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', updateHero);
onScroll();
initHero();
