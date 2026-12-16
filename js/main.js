const WA_NUMBER = '5579988233559';
// Coloque aqui o link de checkout do workshop (Kiwify/Hotmart/Stripe) para enviar direto ao pagamento.
const WORKSHOP_CHECKOUT_URL = '';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Header, navegação, FAB ---------- */
const header = $('#siteHeader');
const fab = $('.fab');
const navLinks = $$('.nav__link');
const navTargets = navLinks.map((l) => $(l.getAttribute('href')));

function onScroll() {
  const y = window.scrollY;
  header.classList.toggle('is-scrolled', y > 30);
  fab.classList.toggle('is-visible', y > hero.offsetHeight - window.innerHeight * 0.5);
  const pos = y + window.innerHeight * 0.35;
  let active = -1;
  navTargets.forEach((sec, i) => { if (sec && sec.offsetTop <= pos) active = i; });
  navLinks.forEach((l, i) => l.classList.toggle('is-active', i === active && navTargets[i].offsetTop + navTargets[i].offsetHeight > pos));
  updateHero();
}

const menuToggle = $('#menuToggle');
const mobileNav = $('#mobileNav');
function setMenu(open) {
  mobileNav.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  mobileNav.setAttribute('aria-hidden', String(!open));
  mobileNav.inert = !open;
  document.body.style.overflow = open ? 'hidden' : '';
}
menuToggle.addEventListener('click', () => setMenu(!mobileNav.classList.contains('is-open')));
$$('a', mobileNav).forEach((a) => a.addEventListener('click', () => setMenu(false)));

/* ---------- Revelar ao rolar ---------- */
const revealIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } });
}, { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach((el) => revealIO.observe(el));

/* ---------- Modais ---------- */
let lastFocus = null;
function openModal(id) {
  closeModals();
  const m = document.getElementById(id);
  if (!m) return;
  lastFocus = document.activeElement;
  m.classList.add('is-open');
  m.setAttribute('aria-hidden', 'false');
  m.inert = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => $('input, select, button.modal__close', m)?.focus(), 60);
}
function closeModals() {
  $$('.modal.is-open, .lightbox.is-open').forEach((m) => { m.classList.remove('is-open'); m.setAttribute('aria-hidden', 'true'); m.inert = true; });
  document.body.style.overflow = '';
  lastFocus?.focus?.({ preventScroll: true });
  lastFocus = null;
}
document.addEventListener('click', (e) => {
  const wa = e.target.closest('[data-wa-modal]');
  if (wa) {
    e.preventDefault();
    setMenu(false);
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
  lb.inert = false;
  document.body.style.overflow = 'hidden';
  $('.modal__close', lb).focus();
}));

/* ---------- Comparador antes/depois ---------- */
const slider = $('#baSlider');
const range = $('input', slider);
range.addEventListener('input', () => slider.style.setProperty('--pos', `${range.value}%`));

/* ---------- Zonas (toque alterna antes/depois) ---------- */
$$('.zone__img').forEach((z) => {
  z.addEventListener('click', () => z.classList.toggle('is-on'));
  z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); z.classList.toggle('is-on'); } });
});

/* ---------- FAQ ---------- */
$$('[data-faq]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-faq]').forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-selected', String(x === b)); });
  $$('[data-faq-panel]').forEach((p) => { p.hidden = p.dataset.faqPanel !== b.dataset.faq; });
}));

/* ---------- Simulador reológico ---------- */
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
    <line x1="28" y1="126" x2="395" y2="126" stroke="rgba(251,248,244,.16)"/>
    <line x1="28" y1="75" x2="395" y2="75" stroke="rgba(251,248,244,.07)" stroke-dasharray="4 4"/>
    <line x1="28" y1="24" x2="395" y2="24" stroke="rgba(251,248,244,.07)" stroke-dasharray="4 4"/>
    <line x1="${ax}" y1="20" x2="${ax}" y2="126" stroke="rgba(215,173,152,.45)" stroke-dasharray="3 3"/>
    <polyline fill="none" stroke="#d7ad98" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${pts(0)}"/>
    <polyline fill="none" stroke="#f1e6dc" stroke-width="1.6" stroke-dasharray="5 4" points="${pts(1)}"/>
    <circle cx="${ax}" cy="${y(g1)}" r="5" fill="#d7ad98"/>
    <circle cx="${ax}" cy="${y(g2)}" r="4" fill="#f1e6dc"/>
    <text x="34" y="14" fill="#d7ad98" font-size="10" font-family="Manrope" font-weight="700" letter-spacing="1">G' ELÁSTICO</text>
    <text x="122" y="14" fill="#f1e6dc" font-size="10" font-family="Manrope" font-weight="700" letter-spacing="1">G'' VISCOSO</text>
    ${keys.map((k, j) => `<text x="${xs[j]}" y="143" fill="rgba(251,248,244,.45)" font-size="9.5" text-anchor="middle" font-family="Manrope">${k} rad/s</text>`).join('')}`;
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

/* ---------- Mapa (carrega só quando chega perto) ---------- */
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

/* =========================================================
   HERO: retrato 3D que gira e rejuvenesce com a rolagem
   ========================================================= */
const hero = $('#home');
const sticky = $('.hero__sticky');
const portrait = $('#portrait');
const stackImgs = $$('#faceStack img');
const canvas = $('#faceCanvas');
const steps = $$('#timeline li');
const ticks = $$('#ticks > span:not(.ticks__bar)');
const bar = $('#heroBar');
const badge = $('.badge');
const stageNum = $('#stageNum');
const stageName = $('#stageName');
const seal = $('.seal');
const sealDeg = $('#sealDeg');
const words = $$('.hero__word');
const STAGES = ['Antes do botox', '3 a 7 dias', '14 dias', 'Resultado final'];
let face = null;
let shownStage = 0;

function heroProgress() {
  const r = hero.getBoundingClientRect();
  const total = r.height - window.innerHeight;
  return total > 0 ? clamp(-r.top / total, 0, 1) : 0;
}

// Etapas com pausas: 0 → 1 → 2 → 3
function stageAt(p) {
  return smooth(p, 0.08, 0.3) + smooth(p, 0.38, 0.58) + smooth(p, 0.66, 0.86);
}

function updateHero() {
  const p = heroProgress();
  const s = stageAt(p);
  const active = Math.min(3, Math.round(s));
  const yaw = reduceMotion ? 0 : 16 * Math.sin(2 * Math.PI * smooth(p, 0.0, 0.94));
  const pitch = reduceMotion ? 0 : -2.5 * Math.sin(Math.PI * p);
  const dots = smooth(p, 0.02, 0.09) * (1 - smooth(p, 0.22, 0.33));

  face?.set({ stage: s, yaw, pitch, dots, glow: smooth(p, 0.62, 0.92) });
  if (!face) stackImgs.forEach((img, i) => { img.style.opacity = i === 0 ? 1 : clamp(s - i + 1, 0, 1); });

  sticky.style.setProperty('--shine', p.toFixed(4));
  seal.style.setProperty('--turn', p.toFixed(4));
  bar.style.setProperty('--p', (s / 3).toFixed(4));
  words[0].style.transform = `translate3d(${(-p * 4).toFixed(2)}vw,0,0)`;
  words[1].style.transform = `translate3d(${(p * 4).toFixed(2)}vw,0,0)`;
  ticks.forEach((t, i) => t.classList.toggle('is-on', i <= active));
  steps.forEach((li, i) => { li.classList.toggle('is-active', i === active); li.classList.toggle('is-done', i < active); });

  if (active !== shownStage) {
    shownStage = active;
    stageNum.textContent = sealDeg.textContent = String(active + 1).padStart(2, '0');
    stageName.textContent = STAGES[active];
    badge.classList.remove('is-swap');
    void badge.offsetWidth;
    badge.classList.add('is-swap');
  }
}

function webglOK() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

async function initHero() {
  if (!webglOK()) return;
  try {
    const [{ createFace }, points] = await Promise.all([
      import('./face3d.js'),
      fetch('assets/face/points.json').then((r) => r.json()),
    ]);
    face = await createFace(canvas, { base: 'assets/face/', points });
    updateHero();
    face.jump();
    portrait.classList.add('is-3d');
  } catch (err) {
    console.warn('Retrato 3D indisponível, usando imagens:', err);
    face = null;
    updateHero();
  }
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
onScroll();
initHero();
