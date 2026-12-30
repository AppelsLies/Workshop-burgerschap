/* ================= activity 3: the code is lifted ================= */
// The names stay, but four layers get new, random signs. Together the group looks for patterns and gives
// every category and every sign a new name. Three roles steer the shared screen from a phone.

const A3_TEXT = {
  title: "The data has been shuffled!",
  body: "How do you connect with the other now?<br>Re-imagine your togetherness:<br>Name every category, and every sign within it.",
};
const A3_ROLES = {
  key: { ask: "Let me steer the filter", title: "You steer the filter", help: "Tap a sign: the portraits that carry it light up on the shared screen. Tap it again to let go." },
  sort: { ask: "Let me sort the portraits", title: "You sort the portraits", help: "Choose how the shared screen groups the portraits." },
  label: { ask: "Let me name the signs", title: "You name the signs", help: "Write what the group decides. Every name appears on the shared screen." },
};
const catName = (ci) => (S.a3 && S.a3.labels.cats[ci]) || "Category " + String.fromCharCode(65 + ci);
const codeName = (ci, j) => (S.a3 && S.a3.labels.codes[ci][j]) || "Sign " + (j + 1);
// the portrait of someone during activity 3: only the four lifted layers, with their new codes
function liftedAnswers(id) {
  const a = Array(QUESTIONS.length).fill(null), c = S.a3 && S.a3.codes[id];
  if (!c) return a;
  S.a3.cats.forEach((cat, ci) => { if (c[ci] != null) a[cat.layer] = cat.codes[c[ci]]; });
  return a;
}
// a small portrait that shows one sign only
function signMini(ci, j, opt = {}) {
  const cat = S.a3.cats[ci], a = Array(QUESTIONS.length).fill(null);
  a[cat.layer] = cat.codes[j];
  return portraitSVG({ answers: a, name: "", seed: 11 + ci * 7 + j }, identity, { static: true, noFace: true, noHead: true, label: codeName(ci, j), ...opt }).replace('viewBox="0 6 100 82"', `viewBox="${KEY_REGIONS[cat.layer]}"`);
}
// the shared screen follows the view that the role holders (or the facilitator) choose
function applyA3View() {
  // leaving activity 3: its filter and sorting do not stay behind on the shared screen
  if (S.phase !== "lifted" || !S.a3) { if (S._wasLifted) { S._wasLifted = false; S.filter = null; S.mode = "together"; } return; }
  S._wasLifted = true;
  const v = S.a3.view, layer = S.a3.cats[v.cat].layer;
  S.mode = v.mode; S.sortQ = layer; S.selected = null;
  S.filter = v.filter ? { q: S.a3.cats[v.filter.cat].layer, o: S.a3.cats[v.filter.cat].codes[v.filter.code] } : null;
}

/* ---------- the phone ---------- */
let a3Timer = 0;
function renderLiftedPhone() {
  if (!S.a3 || !S.a3.codes[myId]) return false;
  stopSound();
  const a3 = S.a3, holds = Object.keys(a3.roles).filter(r => a3.roles[r] === myId);
  const me = { answers: liftedAnswers(myId), name: (S.live.get(myId) || {}).name, seed: hashStr(myId) };
  // arriving late: the others already gave meaning to some categories; choose where you belong
  const late = a3.ask && a3.ask[myId];
  if (late && late.length) {
    const ci = late[0], named = a3.cats[ci].codes.map((_, j) => j).filter(j => a3.labels.codes[ci][j]);
    phone.innerHTML = `<div class="ph-top"><span class="homelink">Hosting Data Portraits</span></div>
      <h2 style="font-size:22px">Welcome! The others already gave the signs new meanings.</h2>
      <p class="ph-text">When it comes to <b>${esc(a3.labels.cats[ci])}</b>, you are:</p>
      <div class="a3-choose">${named.map(j => `<button class="btn a3-opt" data-code="${j}">${signMini(ci, j)}<span>${esc(a3.labels.codes[ci][j])}</span></button>`).join("")}</div>
      <p class="ph-text" style="font-size:14px">${late.length > 1 ? `${late.length - 1} more to go.` : "This is the last one."} Where nothing has been named yet, you get a sign by chance.</p>`;
    phone.querySelectorAll("[data-code]").forEach(b => b.onclick = () => send({ t: "a3-choose", id: myId, cat: ci, code: +b.dataset.code }));
    return true;
  }
  let h = `<div class="ph-top"><span class="homelink">Hosting Data Portraits</span></div>
    <h2 style="font-size:22px">${A3_TEXT.title}</h2><p class="ph-text">${A3_TEXT.body}</p>
    <div class="ph-portrait a3-me">${portraitSVG(me, identity, { label: "Your shuffled portrait" })}</div>`;

  // someone asks for a role I hold
  for (const r of holds) {
    const q = a3.req[r];
    if (q) h += `<div class="a1-proposal"><p><b>${esc(nameOf(q.by))}</b> would like to take over: ${esc(A3_ROLES[r].title.replace("You ", "").toLowerCase())}.</p>
      <div class="ph-actions"><button class="btn primary" data-give="${r}">Hand over</button>${q.until ? `<button class="btn" disabled>One moment…</button>` : `<button class="btn" data-wait="${r}">One moment</button>`}</div></div>`;
  }
  // my controls
  for (const r of holds) {
    h += `<div class="host-card a3-control"><b>${A3_ROLES[r].title}</b><p class="ph-text">${A3_ROLES[r].help}</p>`;
    if (r === "key") h += a3.cats.map((c, ci) => `<div class="a3-row"><span>${esc(catName(ci))}</span><div class="a3-signs">${c.codes.map((_, j) => {
      const on = a3.view.filter && a3.view.filter.cat === ci && a3.view.filter.code === j;
      return `<button class="a3-sign" data-cat="${ci}" data-code="${j}" aria-pressed="${on}">${signMini(ci, j)}<small>${esc(codeName(ci, j))}</small></button>`; }).join("")}</div></div>`).join("");
    if (r === "sort") h += `<div class="host-buttons"><button class="btn" data-sort="-1" aria-pressed="${a3.view.mode === "together"}">All together</button>${a3.cats.map((_, ci) => `<button class="btn" data-sort="${ci}" aria-pressed="${a3.view.mode === "sort" && a3.view.cat === ci}">${esc(catName(ci))}</button>`).join("")}</div>`;
    if (r === "label") h += a3.cats.map((c, ci) => `<div class="a3-label"><input class="name-in" data-lcat="${ci}" maxlength="40" placeholder="Name category ${String.fromCharCode(65 + ci)}" value="${esc(a3.labels.cats[ci])}">
      <div class="a3-codes">${c.codes.map((_, j) => `<label class="a3-code">${signMini(ci, j)}<input data-lcat="${ci}" data-lcode="${j}" maxlength="40" placeholder="Sign ${j + 1}" value="${esc(a3.labels.codes[ci][j])}"></label>`).join("")}</div></div>`).join("");
    h += `<div class="ph-actions"><button class="btn ghost" data-release="${r}">Let someone else take this</button></div></div>`;
  }
  // roles I could ask for
  const ask = Object.keys(A3_ROLES).filter(r => !holds.includes(r));
  if (ask.length) h += `<div class="a3-ask">${ask.map(r => {
    const holder = a3.roles[r], q = a3.req[r], mine = q && q.by === myId;
    const sub = mine ? `Waiting for ${esc(nameOf(holder))}…` : holder ? `${esc(nameOf(holder))} has it now` : "free";
    return `<button class="btn" data-claim="${r}" ${mine ? "disabled" : ""}>${A3_ROLES[r].ask}<small>${sub}</small></button>`; }).join("")}</div>`;

  const typing = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.lcat != null
    ? { cat: document.activeElement.dataset.lcat, code: document.activeElement.dataset.lcode, value: document.activeElement.value } : null;
  phone.innerHTML = h + whereBtn();
  if (typing) { const sel = `[data-lcat="${typing.cat}"]` + (typing.code != null ? `[data-lcode="${typing.code}"]` : ":not([data-lcode])"); const i = phone.querySelector(sel); if (i) { i.value = typing.value; i.focus(); } }

  phone.querySelectorAll("[data-claim]").forEach(b => b.onclick = () => send({ t: "role-claim", id: myId, role: b.dataset.claim }));
  phone.querySelectorAll("[data-give]").forEach(b => b.onclick = () => send({ t: "role-answer", id: myId, role: b.dataset.give, give: true }));
  phone.querySelectorAll("[data-wait]").forEach(b => b.onclick = () => send({ t: "role-answer", id: myId, role: b.dataset.wait, give: false }));
  phone.querySelectorAll("[data-release]").forEach(b => b.onclick = () => send({ t: "role-release", id: myId, role: b.dataset.release }));
  phone.querySelectorAll(".a3-sign").forEach(b => b.onclick = () => {
    const f = a3.view.filter, ci = +b.dataset.cat, j = +b.dataset.code;
    send({ t: "view", id: myId, filter: f && f.cat === ci && f.code === j ? null : { cat: ci, code: j } });
  });
  phone.querySelectorAll("[data-sort]").forEach(b => b.onclick = () => { const c = +b.dataset.sort; send({ t: "view", id: myId, mode: c < 0 ? "together" : "sort", cat: Math.max(0, c) }); });
  phone.querySelectorAll("[data-lcat]").forEach(i => {
    const save = () => send({ t: "label", id: myId, cat: +i.dataset.lcat, code: i.dataset.lcode != null ? +i.dataset.lcode : -1, text: i.value });
    i.onchange = save; i.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); save(); i.blur(); } };
    i.onfocus = () => send({ t: "a3-focus", id: myId, cat: +i.dataset.lcat });
  });
  // when I asked for a role and the holder does not answer (20 s) or asked for a moment (30 s), take it over
  clearTimeout(a3Timer);
  for (const r of Object.keys(a3.req)) {
    const q = a3.req[r]; if (q.by !== myId) continue;
    const due = (q.until || q.at + 20000) - Date.now();
    a3Timer = setTimeout(() => send({ t: "role-claim", id: myId, role: r }), Math.max(500, due + 300));
  }
  return true;
}

/* ---------- the shared screen ---------- */
function renderKeyLifted() {
  const k = document.getElementById("keyPanel"), a3 = S.a3;
  // the facilitator is typing a name in the key: leave the panel alone until they are done
  if (k.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const side = innerWidth > 900;
  stage.style.marginRight = side ? `calc(${Math.min(420, Math.round(innerWidth * .32))}px + 32px)` : "";
  document.getElementById("stageWrap").style.setProperty("--side", side ? Math.min(420, Math.round(innerWidth * .32)) + "px" : "0px");
  document.querySelector("#v-screen .toolbar").style.marginRight = side ? (Math.min(420, Math.round(innerWidth * .32)) + 36) + "px" : "";
  const holders = Object.entries(a3.roles).filter(([, id]) => id).map(([r, id]) => `${esc(nameOf(id))} ${r === "key" ? "steers the filter" : r === "sort" ? "sorts" : "names"}`);
  k.innerHTML = `<h3>How to read: the new code</h3>${holders.length ? `<p class="key-tip">${holders.join(" · ")}</p>` : ""}` + a3.cats.map((c, ci) => `<div class="key-row">
      ${host ? `<input class="a3-host-in" data-hcat="${ci}" maxlength="40" placeholder="Category ${String.fromCharCode(65 + ci)}" value="${esc(a3.labels.cats[ci])}">` : `<b class="${a3.labels.cats[ci] ? "" : "a3-unnamed"}">${esc(catName(ci))}</b>`}
      <div class="minis">${c.codes.map((_, j) => {
        const on = a3.view.filter && a3.view.filter.cat === ci && a3.view.filter.code === j;
        return `<button class="kf" data-cat="${ci}" data-code="${j}" aria-pressed="${on}" ${host ? "" : "tabindex=\"-1\""}><figure>${signMini(ci, j)}<figcaption class="${a3.labels.codes[ci][j] ? "" : "a3-unnamed"}">${host ? `<textarea class="a3-host-in small" rows="2" data-hcat="${ci}" data-hcode="${j}" maxlength="40" placeholder="Sign ${j + 1}">${esc(a3.labels.codes[ci][j])}</textarea>` : esc(codeName(ci, j))}</figcaption></figure></button>`;
      }).join("")}</div></div>`).join("");
  k.hidden = false; k.classList.toggle("side", side);
  if (host) {
    k.querySelectorAll(".kf").forEach(b => b.onclick = (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const f = a3.view.filter, ci = +b.dataset.cat, j = +b.dataset.code;
      hostCmd("view", { filter: f && f.cat === ci && f.code === j ? null : { cat: ci, code: j } });
    });
    k.querySelectorAll(".a3-host-in").forEach(i => {
      const save = () => hostCmd("label", { cat: +i.dataset.hcat, code: i.dataset.hcode != null ? +i.dataset.hcode : -1, text: i.value });
      i.onchange = save; i.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); save(); i.blur(); } };
      i.onclick = (e) => e.stopPropagation();
      i.onfocus = () => hostCmd("a3-focus", { cat: +i.dataset.hcat });
    });
  }
}
// groups for sorting during activity 3: one column per sign of the chosen category, with its new name
function a3SortGroups(items) {
  const ci = S.a3.view.cat, cat = S.a3.cats[ci];
  return { groups: cat.codes.map(v => items.filter(p => p.answers[cat.layer] === v)), names: cat.codes.map((_, j) => esc(codeName(ci, j))) };
}
