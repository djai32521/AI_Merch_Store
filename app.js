/* AI 굿즈 스토어 — 가상 브랜드 KITEFOLD SUPPLY의 WebGL·키네틱 스크롤 쇼핑몰 데모
 * 상품 이미지는 모두 Three.js로 실시간 렌더링, Gemini가 스타일링 추천과 굿즈 시안을 만듭니다.
 * 실제 판매·결제 기능은 없습니다(장바구니 체험 전용). */
import * as THREE from "three";

const $ = (s) => document.querySelector(s);
const API = "https://generativelanguage.googleapis.com/v1beta/models/";
const qs = new URLSearchParams(location.search);
const DEMO = qs.has("demo");
const state = {
  lang: qs.get("lang") || localStorage.getItem("ams.lang") || "ko",
  key: localStorage.getItem("ams.key") || "",
  model: localStorage.getItem("ams.model") || "gemini-2.5-flash",
  cart: JSON.parse(localStorage.getItem("ams.cart") || "[]"),
  filter: "all", look: null, design: null,
};
const t = (k) => I18N[state.lang][k] ?? k;
const P = (id) => PRODUCTS.find((p) => p.id === id);
const pName = (p) => p[state.lang][0];
const won = (n) => state.lang === "ko" ? Math.round(n).toLocaleString("ko-KR") + "원" : "₩" + Math.round(n).toLocaleString("en-US");
const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hex = (s, d) => (/^#[0-9a-f]{6}$/i.test(s || "") ? s : d);
const saveCart = () => localStorage.setItem("ams.cart", JSON.stringify(state.cart));
function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove("on"), 2600); }

/* ---------- Gemini 호출 ---------- */
async function gemini(text, schema, temperature = 0.8) {
  if (!state.key) throw new Error(t("needKey"));
  const body = { contents: [{ role: "user", parts: [{ text }] }], generationConfig: { temperature } };
  if (schema) Object.assign(body.generationConfig, { responseMimeType: "application/json", responseSchema: schema });
  const r = await fetch(API + encodeURIComponent(state.model) + ":generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": state.key },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || r.statusText);
  const out = j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  return schema ? JSON.parse(out) : out;
}
const IDS = PRODUCTS.map((p) => p.id);
const STYLIST_SCHEMA = {
  type: "OBJECT",
  properties: {
    headline: { type: "STRING", description: "short title of the look incl. total price" },
    picks: { type: "ARRAY", items: { type: "OBJECT", properties: {
      id: { type: "STRING", enum: IDS }, color: { type: "INTEGER", description: "index 0-2 of the product's colors" },
      reason: { type: "STRING", description: "one sentence why" } }, required: ["id", "color", "reason"] } },
    tip: { type: "STRING" },
  },
  required: ["headline", "picks", "tip"],
};
const DESIGN_SCHEMA = {
  type: "OBJECT",
  properties: {
    product: { type: "STRING", enum: ["tee", "crew", "tote", "mug", "cap", "note", "bottle"] },
    name: { type: "STRING" }, print: { type: "STRING", description: "main print text, max 16 characters" },
    sub: { type: "STRING", description: "small second line, max 24 characters" },
    bg: { type: "STRING", description: "product base color hex #rrggbb" }, ink: { type: "STRING", description: "print ink color hex, high contrast with bg" },
    accent: { type: "STRING", description: "accent color hex" }, description: { type: "STRING", description: "2 sentences" },
    price: { type: "INTEGER", description: "KRW price" },
  },
  required: ["product", "name", "print", "sub", "bg", "ink", "accent", "description", "price"],
};

/* ---------- 3D 상품 생성 ---------- */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
function printTex(text = "KITEFOLD", sub = "SUPPLY CO.", ink = "#111111", aspect = 1, accent = "#ff5a1f") {
  const W = 512 * aspect, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  g.fillStyle = accent; g.strokeStyle = ink; g.lineWidth = 7;
  const kx = W / 2, ky = 120; // 연(kite) 마크
  g.beginPath(); g.moveTo(kx, ky - 70); g.lineTo(kx + 62, ky); g.lineTo(kx, ky + 70); g.lineTo(kx - 62, ky); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(kx, ky - 70); g.lineTo(kx, ky + 70); g.moveTo(kx - 62, ky); g.lineTo(kx + 62, ky); g.stroke();
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
  let fs = 120; g.font = `900 ${fs}px 'Malgun Gothic','Apple SD Gothic Neo',sans-serif`;
  while (g.measureText(text).width > W * 0.9 && fs > 30) { fs -= 4; g.font = `900 ${fs}px 'Malgun Gothic','Apple SD Gothic Neo',sans-serif`; }
  g.fillText(text, W / 2, 300);
  g.font = `700 40px 'Malgun Gothic','Apple SD Gothic Neo',sans-serif`; g.fillText(sub, W / 2, 400);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
}
const decal = (tex) => new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
function teeShape(long) {
  const s = new THREE.Shape();
  s.moveTo(-0.35, 1.1); s.lineTo(-0.9, 0.95);
  if (long) { s.lineTo(-1.45, 0.25); s.lineTo(-1.5, -0.95); s.lineTo(-1.15, -0.98); s.lineTo(-0.92, 0.05); }
  else { s.lineTo(-1.55, 0.45); s.lineTo(-1.25, 0.02); s.lineTo(-0.9, 0.3); }
  s.lineTo(-0.88, -1.1); s.lineTo(0.88, -1.1);
  if (long) { s.lineTo(0.92, 0.05); s.lineTo(1.15, -0.98); s.lineTo(1.5, -0.95); s.lineTo(1.45, 0.25); }
  else { s.lineTo(0.9, 0.3); s.lineTo(1.25, 0.02); s.lineTo(1.55, 0.45); }
  s.lineTo(0.9, 0.95); s.lineTo(0.35, 1.1); s.quadraticCurveTo(0, 0.82, -0.35, 1.1);
  return s;
}
function buildProduct(kind, color, d = {}) {
  const g = new THREE.Group(), ink = d.ink || (new THREE.Color(color).getHSL({}).l > 0.55 ? "#111111" : "#f5f1e8"), accent = d.accent || "#ff5a1f";
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const body = std(color);
  if (kind === "tee" || kind === "crew") {
    const geo = new THREE.ExtrudeGeometry(teeShape(kind === "crew"), { depth: 0.28, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 4, curveSegments: 16 });
    geo.translate(0, 0, -0.14); add(geo, body);
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 24, Math.PI), std(new THREE.Color(color).multiplyScalar(0.8))); rib.rotation.z = Math.PI; rib.position.set(0, 1.12, 0.12); rib.scale.y = 0.75; g.add(rib);
    const big = kind === "tee";
    add(new THREE.PlaneGeometry(big ? 1.15 : 0.5, big ? 1.15 : 0.5), decal(printTex(d.print, d.sub, ink, 1, accent)), big ? 0 : 0.42, big ? 0.15 : 0.5, 0.245);
  } else if (kind === "mug") {
    add(new THREE.CylinderGeometry(0.62, 0.58, 1.3, 48), body);
    add(new THREE.CircleGeometry(0.56, 40).rotateX(-Math.PI / 2), std("#3b2a20"), 0, 0.6, 0);
    const h = add(new THREE.TorusGeometry(0.33, 0.085, 12, 24, Math.PI), body, 0.62, 0, 0); h.rotation.z = -Math.PI / 2;
    add(new THREE.CylinderGeometry(0.627, 0.587, 0.95, 48, 1, true, -Math.PI * 0.42, Math.PI * 0.84), decal(printTex(d.print, d.sub, ink, 1.6, accent)));
  } else if (kind === "cap") {
    const crown = add(new THREE.SphereGeometry(0.85, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), body); crown.scale.y = 0.82;
    const brim = add(new THREE.CylinderGeometry(0.8, 0.8, 0.05, 40, 1, false, -Math.PI / 2, Math.PI), std(new THREE.Color(color).multiplyScalar(0.85)), 0, 0.02, 0.5); brim.scale.set(1.0, 1, 1.05);
    add(new THREE.SphereGeometry(0.07, 12, 8), std(accent), 0, 0.7, 0);
    const pl = add(new THREE.PlaneGeometry(0.75, 0.75), decal(printTex(d.print, d.sub, ink, 1, accent)), 0, 0.36, 0.74); pl.rotation.x = -0.55;
  } else if (kind === "beanie") {
    add(new THREE.SphereGeometry(0.78, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), body, 0, 0.12, 0).scale.y = 1.1;
    add(new THREE.CylinderGeometry(0.82, 0.8, 0.5, 40), std(new THREE.Color(color).multiplyScalar(0.88)), 0, -0.1, 0);
    add(new THREE.IcosahedronGeometry(0.28, 2), std(accent, { flatShading: true }), 0, 1.05, 0);
    add(new THREE.PlaneGeometry(0.42, 0.42), decal(printTex(d.print, d.sub, ink, 1, accent)), 0, -0.1, 0.83);
  } else if (kind === "bottle") {
    const pts = [[0, -1.1], [0.4, -1.1], [0.45, -1.02], [0.45, 0.5], [0.32, 0.78], [0.26, 0.86], [0, 0.86]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(pts, 48), std(color, { metalness: 0.5, roughness: 0.35 }));
    add(new THREE.CylinderGeometry(0.28, 0.28, 0.32, 32), std(accent), 0, 1.0, 0);
    add(new THREE.CylinderGeometry(0.455, 0.455, 1.0, 48, 1, true, -Math.PI * 0.45, Math.PI * 0.9), decal(printTex(d.print, d.sub, ink, 1.2, accent)), 0, -0.25, 0);
  } else if (kind === "tote") {
    add(new THREE.BoxGeometry(1.5, 1.6, 0.12), body, 0, -0.2, 0);
    for (const z of [0.05, -0.05]) { const h = add(new THREE.TorusGeometry(0.34, 0.04, 8, 24, Math.PI), std(new THREE.Color(color).multiplyScalar(0.8)), 0, 0.6, z); }
    add(new THREE.PlaneGeometry(1.2, 1.2), decal(printTex(d.print, d.sub, ink, 1, accent)), 0, -0.25, 0.065);
  } else if (kind === "note") {
    add(new THREE.BoxGeometry(1.3, 1.8, 0.2), body);
    add(new THREE.BoxGeometry(1.24, 1.74, 0.21), std("#fffdf6"), 0.04, 0, 0);
    add(new THREE.BoxGeometry(1.32, 1.82, 0.03), body, 0, 0, 0.105);
    add(new THREE.BoxGeometry(0.06, 1.84, 0.24), std("#111"), 0.48, 0, 0);
    add(new THREE.PlaneGeometry(1.0, 1.0), decal(printTex(d.print, d.sub, ink, 1, accent)), -0.05, 0.25, 0.122);
  }
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const k = 2.3 / Math.max(sz.x, sz.y); g.children.forEach((m) => { m.position.sub(c); });
  const wrap = new THREE.Group(); wrap.add(g); wrap.scale.setScalar(k); return wrap;
}

/* ---------- 스테이지 (렌더러 + 조명 + 그림자) ---------- */
const shadowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
function makeStage(canvas, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!opt.keep });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.4, 6.4); camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight("#ffffff", "#c9bda8", 1.6));
  const key = new THREE.DirectionalLight("#fff4e6", 2.4); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight("#bcd7ff", 1.4); rim.position.set(-4, 2, -3); scene.add(rim);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = -1.35; scene.add(sh);
  const root = new THREE.Group(); scene.add(root);
  const st = { renderer, scene, camera, root, shadow: sh, rotY: 0.5, rotX: 0, dragging: false, visible: true,
    set(obj) { root.children.slice().forEach((o) => { root.remove(o); dispose(o); }); if (obj) root.add(obj); },
    size(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    render() { renderer.render(scene, camera); } };
  if (opt.drag) {
    let lx = 0, ly = 0;
    canvas.addEventListener("pointerdown", (e) => { st.dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => { if (!st.dragging) return; st.rotY += (e.clientX - lx) * 0.01; st.rotX = Math.max(-0.6, Math.min(0.6, st.rotX + (e.clientY - ly) * 0.006)); lx = e.clientX; ly = e.clientY; });
    canvas.addEventListener("pointerup", () => (st.dragging = false));
  }
  return st;
}
function dispose(o) { o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => { mt.map?.dispose(); mt.dispose(); }); } }); }

/* ---------- 썸네일 (오프스크린 렌더) ---------- */
const thumbStage = makeStage(document.createElement("canvas"), { keep: true }); thumbStage.size(480, 480);
const thumbs = {};
function thumb(kind, color, d = {}, keyStr) {
  const k = keyStr || `${kind}|${color}|${d.print || ""}|${d.ink || ""}`;
  if (thumbs[k]) return thumbs[k];
  const obj = buildProduct(kind, color, d); obj.rotation.set(0.08, -0.45, 0); thumbStage.set(obj); thumbStage.render();
  return (thumbs[k] = thumbStage.renderer.domElement.toDataURL("image/png"));
}
const itemThumb = (it) => it.custom ? thumb(it.custom.product, it.custom.bg, it.custom) : thumb(P(it.id).kind, P(it.id).colors[it.ci]);

/* ---------- 히어로: 스크롤 연동 3D + 키네틱 타이포 ---------- */
const hero = makeStage($("#heroGl"));
const HERO = [["tee", "#ff5a1f"], ["mug", "#0f766e"], ["cap", "#1e3a8a"]].map(([k, c]) => { const o = buildProduct(k, c); hero.root.add(o); return o; });
const WORDS = ["WEAR", "SIP", "TOP"];
let heroP = 0, lastY = scrollY, vel = 0, mqX = [0, 0], curWord = -1;
function heroLayout() {
  const w = innerWidth, h = innerHeight; hero.size(w, h);
  hero.camera.fov = w < 640 ? 44 : 32; hero.camera.updateProjectionMatrix();
}
function setWord(i) {
  if (i === curWord) return; curWord = i;
  $("#kinetic").innerHTML = WORDS[i].split("").map((ch) => `<span>${ch}</span>`).join("");
  document.querySelectorAll(".ch").forEach((el) => el.classList.toggle("on", +el.dataset.ch === i));
  document.querySelectorAll("#heroDots i").forEach((el, k) => el.classList.toggle("on", k === i));
}
function heroFrame(now) {
  const sec = $(".hero"), range = sec.offsetHeight - innerHeight;
  const target = Math.max(0, Math.min(2, (scrollY - sec.offsetTop) / range * 2.6));
  heroP += (target - heroP) * 0.12;
  const idx = Math.max(0, Math.min(2, Math.round(heroP))); setWord(idx);
  const mobile = innerWidth < 640, baseX = mobile ? 0 : 1.3, baseY = mobile ? 0.8 : 0.1;
  HERO.forEach((o, i) => {
    const d = heroP - i, a = Math.abs(d);
    o.visible = a < 0.95;
    o.position.set(baseX + d * (mobile ? 0 : 0.6), baseY + d * 3.2, -a * 1.5);
    o.rotation.set(0.12 + Math.sin(now * 0.0007 + i) * 0.05, -0.5 + heroP * 2.4 + now * 0.00025 + d * 0.8, d * -0.3);
    o.scale.setScalar((mobile ? 0.62 : 0.8) * (1 - Math.min(1, a) * 0.35));
  });
  hero.shadow.position.set(baseX, baseY - 1.4, 0); hero.shadow.material.opacity = 1 - Math.min(1, Math.abs(heroP - idx) * 2);
  // 키네틱: 글자마다 스크롤 위치·속도에 따라 다르게 움직임
  const frac = heroP - idx;
  document.querySelectorAll("#kinetic span").forEach((s, k) => {
    s.style.transform = `translateY(${frac * (k + 1) * -60}px) skewX(${Math.max(-18, Math.min(18, vel * 0.25))}deg) rotate(${frac * (k % 2 ? 8 : -8)}deg)`;
  });
  hero.render();
}

/* ---------- 마키 (스크롤 속도에 반응) ---------- */
function setupMarquee() { document.querySelectorAll(".mqIn").forEach((el) => (el.textContent = t("marquee").repeat(6))); }
function marqueeFrame() {
  document.querySelectorAll(".marquee .mqIn").forEach((el, i) => {
    const dir = i % 2 ? 1 : -1, half = el.scrollWidth / 2;
    mqX[i] = (mqX[i] + dir * (0.6 + Math.abs(vel) * 0.35)) % half; if (mqX[i] > 0) mqX[i] -= half;
    el.style.transform = `translateX(${mqX[i]}px) skewX(${Math.max(-14, Math.min(14, -vel * 0.3))}deg)`;
  });
  $("#grid").style.transform = `skewY(${Math.max(-2.5, Math.min(2.5, vel * 0.04))}deg)`;
}

/* ---------- 상품 그리드 ---------- */
function renderGrid() {
  const list = PRODUCTS.filter((p) => state.filter === "all" || p.cat === state.filter);
  $("#grid").innerHTML = list.map((p) => `<div class="card" data-id="${p.id}">${p.id === "tee" || p.id === "mug" ? `<span class="badge">BEST</span>` : ""}
    <div class="img"><img alt="${esc(pName(p))}" src="${thumb(p.kind, p.colors[0])}"></div>
    <div class="meta"><b>${esc(pName(p))}</b><div class="pr">${won(p.price)}</div><div class="cs">${p.colors.map((c) => `<i style="background:${c}"></i>`).join("")}</div></div></div>`).join("");
}
$("#grid").addEventListener("pointermove", (e) => {
  const c = e.target.closest(".card"); if (!c) return; const r = c.getBoundingClientRect();
  c.style.transform = `perspective(700px) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 12}deg) rotateX(${-((e.clientY - r.top) / r.height - 0.5) * 12}deg) translateY(-4px)`;
});
$("#grid").addEventListener("pointerout", (e) => { const c = e.target.closest(".card"); if (c && !c.contains(e.relatedTarget)) c.style.transform = ""; });
$("#grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) openProduct(c.dataset.id); });
$("#filters").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; state.filter = b.dataset.f; document.querySelectorAll("#filters button").forEach((x) => x.classList.toggle("on", x === b)); renderGrid(); });

/* ---------- 상품 상세 (드래그 회전 3D) ---------- */
const pv = makeStage($("#pGl"), { drag: true });
const sel = { id: null, ci: 0, size: null, qty: 1 };
function openProduct(id, ci = 0) {
  const p = P(id); Object.assign(sel, { id, ci, size: p.sizes[Math.min(1, p.sizes.length - 1)], qty: 1 });
  $("#pName").textContent = pName(p); $("#pDesc").textContent = p[state.lang][1]; $("#pPrice").textContent = won(p.price);
  renderSel(); $("#pDlg").showModal();
  const r = $("#pGl").getBoundingClientRect(); pv.size(r.width || 500, r.height || 500); pv.rotY = 0.5; pv.rotX = 0;
}
function renderSel() {
  const p = P(sel.id);
  $("#pColors").innerHTML = p.colors.map((c, i) => `<button style="background:${c}" class="${i === sel.ci ? "on" : ""}" data-ci="${i}" aria-label="${c}"></button>`).join("");
  $("#pSizes").innerHTML = p.sizes.map((s) => `<button class="${s === sel.size ? "on" : ""}" data-s="${s}">${s}</button>`).join("");
  $("#qVal").textContent = sel.qty; pv.set(buildProduct(p.kind, p.colors[sel.ci]));
}
$("#pColors").onclick = (e) => { const b = e.target.closest("button"); if (b) { sel.ci = +b.dataset.ci; renderSel(); } };
$("#pSizes").onclick = (e) => { const b = e.target.closest("button"); if (b) { sel.size = b.dataset.s; renderSel(); } };
$("#qMinus").onclick = () => { sel.qty = Math.max(1, sel.qty - 1); $("#qVal").textContent = sel.qty; };
$("#qPlus").onclick = () => { sel.qty = Math.min(9, sel.qty + 1); $("#qVal").textContent = sel.qty; };
$("#pAdd").onclick = () => { addToCart({ id: sel.id, ci: sel.ci, size: sel.size, qty: sel.qty }); $("#pDlg").close(); };
$("#pClose").onclick = () => $("#pDlg").close();
$("#pDlg").addEventListener("click", (e) => { if (e.target === $("#pDlg")) $("#pDlg").close(); });
document.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => openProduct(b.dataset.open)));

/* ---------- 장바구니 (데모 전용, 결제 없음) ---------- */
function addToCart(it, silent) {
  const key = it.custom ? "custom:" + it.custom.name : `${it.id}:${it.ci}:${it.size}`;
  const ex = state.cart.find((c) => c.key === key);
  if (ex) ex.qty = Math.min(9, ex.qty + it.qty); else state.cart.push({ key, ...it });
  saveCart(); renderCart(); if (!silent) { toast(t("added")); bump(); }
}
function bump() { $("#cartCount").animate([{ transform: "scale(1)" }, { transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 400 }); }
const itemPrice = (it) => (it.custom ? it.custom.price : P(it.id).price);
function renderCart() {
  const n = state.cart.reduce((a, c) => a + c.qty, 0); $("#cartCount").textContent = n;
  $("#cartList").innerHTML = state.cart.length ? state.cart.map((it, i) => {
    const name = it.custom ? it.custom.name : pName(P(it.id)), meta = it.custom ? `${t("custom")} · ${esc(it.custom.print)}` : `${t("color")} ${it.ci + 1} · ${esc(it.size)}`;
    return `<div class="ci"><img alt="" src="${itemThumb(it)}"><div><b>${esc(name)}</b><span>${meta}</span><div>${won(itemPrice(it) * it.qty)}</div></div>
      <div class="q"><button data-d="-1" data-i="${i}">−</button><b>${it.qty}</b><button data-d="1" data-i="${i}">+</button></div></div>`;
  }).join("") : `<p class="muted">${t("cartEmpty")}</p>`;
  const sub = state.cart.reduce((a, c) => a + itemPrice(c) * c.qty, 0);
  $("#cartSum").innerHTML = `<div><span>${t("subtotal")}</span><b>${won(sub)}</b></div><div><span>${t("ship")}</span><span>${t("shipFree")}</span></div><div class="t"><span>${t("total")}</span><span>${won(sub)}</span></div>`;
  $("#checkout").disabled = !state.cart.length;
}
$("#cartList").onclick = (e) => {
  const b = e.target.closest("button[data-d]"); if (!b) return; const it = state.cart[+b.dataset.i];
  it.qty += +b.dataset.d; if (it.qty <= 0) state.cart.splice(+b.dataset.i, 1); saveCart(); renderCart();
};
const openCart = () => { $("#cart").classList.add("open"); $("#scrim").classList.add("on"); };
const closeCart = () => { $("#cart").classList.remove("open"); $("#scrim").classList.remove("on"); };
$("#cartBtn").onclick = openCart; $("#cartClose").onclick = closeCart; $("#scrim").onclick = closeCart;
$("#cartClear").onclick = () => { state.cart = []; saveCart(); renderCart(); };
$("#checkout").onclick = () => $("#demoDlg").showModal();
$("#demoKeep").onclick = () => $("#demoDlg").close();
$("#demoOk").onclick = () => { $("#demoDlg").close(); state.cart = []; saveCart(); renderCart(); closeCart(); toast(t("demoDone")); };

/* ---------- AI 스타일리스트 ---------- */
function catalogText() {
  return JSON.stringify(PRODUCTS.map((p) => ({ id: p.id, name: p[state.lang][0], about: p[state.lang][1], category: p.cat, priceKRW: p.price, colors: p.colors })));
}
async function runStylist(e) {
  e?.preventDefault();
  const q = $("#stIn").value.trim() || $("#stIn").placeholder.replace(/^(예|e\.g\.)[:.]?\s*/, "");
  if (!state.key && !DEMO) { toast(t("needKey")); openKey(); return; }
  $("#stMsg").textContent = t("stThinking");
  try {
    if (!state.key) { await new Promise((r) => setTimeout(r, 700)); state.look = structuredClone(DEMO_AI[state.lang].stylist); $("#stMsg").textContent = t("demoNote"); }
    else {
      state.look = await gemini(`You are the in-house stylist of KITEFOLD SUPPLY, a fictional merch brand in a demo store. Customer request: "${q}".
Choose 1-4 products ONLY from this catalog (use exact ids and a color index 0-2), respect the budget if given, and explain each pick in one sentence. Headline should include the total in KRW.
Catalog: ${catalogText()}
Write all text in ${t("lang")}.`, STYLIST_SCHEMA);
      $("#stMsg").textContent = "";
    }
    state.look.picks = (state.look.picks || []).filter((k) => P(k.id)).map((k) => ({ ...k, color: Math.max(0, Math.min(2, k.color | 0)) }));
    renderLook();
  } catch (err) { $("#stMsg").textContent = `${t("fail")}: ${err.message}`; }
}
function renderLook() {
  const L = state.look; if (!L) { $("#stOut").innerHTML = ""; return; }
  $("#stOut").innerHTML = `<h3>✦ ${esc(L.headline)}</h3>${L.picks.map((k) => { const p = P(k.id); return `<div class="pick"><img alt="" src="${thumb(p.kind, p.colors[k.color])}"><div><b>${esc(pName(p))}</b><span>${esc(k.reason)}</span></div><b>${won(p.price)}</b></div>`; }).join("")}
    <div class="tip">💡 ${esc(L.tip)}</div><button class="dark" id="stAdd">${t("stAll")}</button>`;
  $("#stAdd").onclick = () => { L.picks.forEach((k) => addToCart({ id: k.id, ci: k.color, size: P(k.id).sizes[Math.min(1, P(k.id).sizes.length - 1)], qty: 1 }, true)); renderCart(); toast(t("added")); bump(); };
}
$("#stForm").onsubmit = runStylist;

/* ---------- AI 굿즈 디자이너 ---------- */
const ds = makeStage($("#dsGl"), { drag: true });
async function runDesigner(e) {
  e?.preventDefault();
  const q = $("#dsIn").value.trim() || $("#dsIn").placeholder.replace(/^(예|e\.g\.)[:.]?\s*/, "");
  if (!state.key && !DEMO) { toast(t("needKey")); openKey(); return; }
  $("#dsMsg").textContent = t("dsThinking");
  try {
    let d;
    if (!state.key) { await new Promise((r) => setTimeout(r, 700)); d = structuredClone(DEMO_AI[state.lang].designer); $("#dsMsg").textContent = t("demoNote"); }
    else {
      d = await gemini(`You are a merch designer for KITEFOLD SUPPLY, a fictional brand in a demo store. Create ONE original merch concept for: "${q}".
Pick the best product type, a short catchy print text (max 16 chars, can be English or ${t("lang")}), a tiny sub line, and a 3-color palette (product base, ink with strong contrast, accent).
Do not use real brand names, logos, celebrities or copyrighted characters. Name/description in ${t("lang")}. Price in KRW between 15000 and 69000.`, DESIGN_SCHEMA, 1.0);
      $("#dsMsg").textContent = "";
    }
    d.bg = hex(d.bg, "#1f2937"); d.ink = hex(d.ink, "#fde68a"); d.accent = hex(d.accent, "#ff5a1f");
    d.print = String(d.print || "KITEFOLD").slice(0, 18); d.sub = String(d.sub || "").slice(0, 28); d.price = Math.max(10000, Math.min(99000, d.price | 0 || 30000));
    state.design = d; renderDesign();
  } catch (err) { $("#dsMsg").textContent = `${t("fail")}: ${err.message}`; }
}
function renderDesign() {
  const d = state.design;
  if (!d) { ds.set(buildProduct("tee", "#f5f1e8")); $("#dsInfo").innerHTML = ""; return; }
  ds.set(buildProduct(d.product, d.bg, d)); ds.rotY = 0.3;
  $("#dsInfo").innerHTML = `<span class="tag">${t("custom")} · ${esc(d.product.toUpperCase())}</span><h3>${esc(d.name)}</h3><p class="muted">${esc(d.description)}</p>
    <div class="pal"><i style="background:${d.bg}"></i><i style="background:${d.ink}"></i><i style="background:${d.accent}"></i></div>
    <div class="row"><b style="font-size:22px">${won(d.price)}</b><button class="dark" id="dsAdd">${t("dsAdd")}</button></div>`;
  $("#dsAdd").onclick = () => addToCart({ id: "custom", custom: { ...d }, qty: 1 });
}
$("#dsForm").onsubmit = runDesigner;
let dsOn = true;
new IntersectionObserver((en) => (dsOn = en[0].isIntersecting)).observe($("#dsGl"));

/* ---------- 렌더링 · 루프 ---------- */
function render() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $("#langBtn").textContent = state.lang === "ko" ? "EN" : "한국어";
  if (DEMO && !state.key) { if (state.look) state.look = structuredClone(DEMO_AI[state.lang].stylist); if (state.design) state.design = structuredClone(DEMO_AI[state.lang].designer); }
  setupMarquee(); renderGrid(); renderCart(); renderLook(); renderDesign(); curWord = -1;
}
function resize() { heroLayout(); const r = $("#dsGl").getBoundingClientRect(); ds.size(r.width, r.height); }
addEventListener("resize", resize);
function loop(now) {
  const y = scrollY; vel += (Math.max(-80, Math.min(80, y - lastY)) - vel) * 0.2; if (Math.abs(vel) < 0.05) vel = 0; lastY = y;
  heroFrame(now); marqueeFrame();
  if (dsOn) { ds.root.rotation.set(ds.rotX, ds.rotY += ds.dragging ? 0 : 0.006, 0); ds.render(); }
  if ($("#pDlg").open) { pv.root.rotation.set(pv.rotX, pv.rotY += pv.dragging ? 0 : 0.004, 0); pv.render(); }
  requestAnimationFrame(loop);
}

/* ---------- 이벤트 ---------- */
function openKey() { $("#keyIn").value = state.key; $("#modelIn").value = state.model; $("#keyDlg").showModal(); }
$("#keyBtn").onclick = openKey;
$("#keySave").onclick = () => {
  state.key = $("#keyIn").value.trim(); state.model = $("#modelIn").value.trim() || "gemini-2.5-flash";
  localStorage.setItem("ams.key", state.key); localStorage.setItem("ams.model", state.model); toast(t("saved"));
};
$("#langBtn").onclick = () => { state.lang = state.lang === "ko" ? "en" : "ko"; localStorage.setItem("ams.lang", state.lang); render(); };

// 스크린샷·영상 제작용 훅
window.__ams = { openProduct, openCart, closeCart, state, runStylist, runDesigner };

render(); resize();
if (DEMO) {
  if (!state.cart.length) { addToCart({ id: "tee", ci: 2, size: "M", qty: 1 }, true); addToCart({ id: "mug", ci: 1, size: "350ml", qty: 2 }, true); }
  if (!state.key) { state.look = structuredClone(DEMO_AI[state.lang].stylist); state.design = structuredClone(DEMO_AI[state.lang].designer); renderLook(); renderDesign(); }
  toast(t("demoNote"));
}
requestAnimationFrame(loop);
