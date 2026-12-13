// Optional pointer accent. Off by default and switched on in Display.
// It is decoration only: the system pointer stays visible and does all the
// work, the orb ignores clicks (pointer-events: none), and it never runs on
// touch screens or when reduced motion is on.
let orb = null;
let raf = 0;
let target = { x: -100, y: -100 };
let pos = { x: -100, y: -100 };
const fine = () => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;

function onMove(e) {
  if (e.pointerType && e.pointerType !== 'mouse') return;
  target = { x: e.clientX, y: e.clientY };
  const over = e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, summary, label, .scene-canvas');
  orb.classList.toggle('over', !!over);
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  raf = 0;
  pos.x += (target.x - pos.x) * 0.35;
  pos.y += (target.y - pos.y) * 0.35;
  orb.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
  if (Math.abs(target.x - pos.x) > 0.3 || Math.abs(target.y - pos.y) > 0.3) raf = requestAnimationFrame(tick);
}
function onLeave() { if (orb) orb.style.transform = 'translate(-100px, -100px)'; }

export function setPointerAccent(on, reduced) {
  const want = on && !reduced && fine();
  if (want && !orb) {
    orb = document.createElement('div');
    orb.className = 'pointer-orb';
    orb.setAttribute('aria-hidden', 'true');
    document.body.append(orb);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
  } else if (!want && orb) {
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    orb.remove();
    orb = null;
  }
}
