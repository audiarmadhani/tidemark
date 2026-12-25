import { BEACHES, type Beach } from "../beaches";
import type { Game, Tool } from "./game";
import { SCOOPS } from "./game";
import { LAST, LENGTH, OUT, TIDES, TURN, stageOf } from "./tides";

const pictures = import.meta.glob<string>("../pictures/*.webp", { eager: true, query: "?url", import: "default" });
const icon = (d: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`;
const TOOLS: { id: Tool; name: string; hint: string; icon: string }[] = [
  { id: "dig", name: "Dig", hint: "Hold to dig. The sand goes into your pail.", icon: icon('<path d="M21 4l7 7"/><path d="M24.500 7.500L13 19"/><path d="M15.500 14.500l5 5c-1 6-5 8.500-15 9 .5-10 3-14 10-14z" class="f"/>') },
  { id: "pile", name: "Pile", hint: "Hold to pour sand from your pail. Fresh piles are loose, and loose sand washes away.", icon: icon('<path d="M3 27c5-1 7-13 13-13s8 12 13 13z" class="f"/><path d="M16 3v7M13 7.500l3 3 3-3"/>') },
  { id: "smooth", name: "Pat", hint: "Rub sand until the ring closes. Then it is packed hard and lasts.", icon: icon('<path d="M4 27h24"/><path d="M8 21v-7a2 2 0 014 0V8a2 2 0 014 0V7a2 2 0 014 0v2a2 2 0 014 0v8c0 4-2 6-5 6h-5c-3 0-6-1-6-2z" class="f"/>') },
  { id: "tower", name: "Tower", hint: "Click to turn out a bucket tower. It takes about four scoops and comes out packed.", icon: icon('<path d="M7 27l2.500-15h13L25 27z" class="f"/><path d="M9.500 12V7h3.400v2.600h1.500V7h3.200v2.600h1.500V7h3.400v5"/>') },
];

export interface Asks { tool(t: Tool): void; send(): void; hurry(): void; again(): void; fresh(): void; onward(): void; next(): void; undo(): void; free(on: boolean): void; mute(): boolean; choose(n: number): void; go(b: Beach): void; look(): void; /** Another beach is on its way. */ busy(): boolean; /** A dialog is about to cover the beach. */ opened(): void; /** What a side of the beach is called from where the player looks. */ side(x: number, z: number): string }

export function createHud(ask: Asks) {
  const root = document.createElement("div"); root.id = "hud";
  root.innerHTML = `
    <header><h1>Tidemark <small id="place"></small></h1><p id="line" role="status"></p></header>
    <nav id="more" aria-label="Game"><button data-do="undo" title="Undo (Z)">Undo</button><button data-do="beaches" title="All beaches (B)">Beaches</button><button data-do="free" aria-pressed="false" title="No flag and no limits. Your game waits for you.">Free build</button><button data-do="fresh" title="This beach again, untouched">Start over</button><button data-do="mute" aria-pressed="false" title="Sound (N)">Mute</button><button data-do="help" title="Controls (H)" aria-label="Controls">?</button></nav>
    <div id="cheer" role="status"><b></b><span></span></div>
    <section id="store" aria-label="Sand"><div id="pail" aria-hidden="true"><svg viewBox="0 0 64 60"><defs><clipPath id="cut"><path d="M8 10h48l-6 44H14z"/></clipPath></defs><path d="M8 10h48l-6 44H14z" class="tin"/><g clip-path="url(#cut)"><path id="fill" d="M0 4q16-7 32 0t32 0v70H0z"/></g><path d="M5 10h54" class="rim"/></svg></div><p><b id="have"></b> in the pail<br><span id="rest"><b id="left"></b> left to dig</span></p></section>
    <div id="tools" role="toolbar" aria-label="Tools">${TOOLS.map((t, n) => `<button data-tool="${t.id}" title="${t.hint} (${n + 1})">${t.icon}<span>${t.name}</span></button>`).join("")}</div>
    <section id="sea" aria-label="Tide"><ol id="tides"></ol><button id="send">Send the tide</button></section>
    <dialog id="card" aria-labelledby="card-title"><h2 id="card-title"></h2><p></p><div></div></dialog>
    <dialog id="beaches" aria-labelledby="beaches-title"><h2 id="beaches-title">Beaches</h2><ul></ul><button data-do="close">Back to the sand</button></dialog>
    <dialog id="help" aria-labelledby="help-title"><h2 id="help-title" tabindex="-1" autofocus>Keep the flag standing</h2><p>Five tides come in, each one higher. Before each you have ${SCOOPS} scoops of sand to dig, pile and pat. Then you send the tide yourself. Sand in the pail is kept for later; scoops you did not dig are not.</p><h2>Controls</h2>
      <dl class="keys"><dt>1 to 4</dt><dd>dig, pile, pat, tower</dd><dt>Hold left button</dt><dd>work the sand</dd><dt>Right-drag</dt><dd>turn the view</dd><dt>Wheel</dt><dd>zoom</dd><dt>W A S D</dt><dd>move the view</dd><dt>Q E</dt><dd>turn the view</dd><dt>R</dt><dd>reset the view</dd><dt>Z</dt><dd>undo</dd><dt>B</dt><dd>beaches</dd><dt>N</dt><dd>sound</dd></dl>
      <dl class="fingers"><dt>One finger</dt><dd>work the sand</dd><dt>Two fingers</dt><dd>move, turn and zoom</dd><dt>One finger beside the beach</dt><dd>turn the view</dd></dl>
      <h2>Reading the beach</h2><p>The dotted line shows where the next tide comes to rest. Its waves run up over the blue-grey sand. Rough pale sand is loose and washes away; smooth darker sand is packed.</p><button data-do="close">Back to the sand</button> <button data-do="look">Reset the view</button></dialog>
    <dialog id="halt" aria-labelledby="halt-title"><h2 id="halt-title">The picture stopped</h2><p>The graphics card let go of the game. Your beach was saved a moment ago.</p><button data-do="reload">Load it again</button></dialog>`;
  document.body.append(root);
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!, card = $<HTMLDialogElement>("#card"), list = $<HTMLDialogElement>("#beaches"), help = $<HTMLDialogElement>("#help"), cheer = $("#cheer");
  let again = "", urgent = false, said = "", until = 0, seen = "", cheering = 0, shownAt = 0, scoops = SCOOPS, wasFree = false, game: Game | null = null;
  const act: Record<string, () => void> = {
    look: () => { act.close(); ask.look(); }, reload: () => location.reload(), undo: ask.undo, again: ask.again, fresh: ask.fresh, onward: ask.onward, next: ask.next,
    free: () => ask.free($('[data-do="free"]').getAttribute("aria-pressed") !== "true"),
    mute: () => $('[data-do="mute"]').setAttribute("aria-pressed", String(ask.mute())),
    beaches: () => { if (list.open) return list.close(); help.close(); ask.opened(); if (game) beaches(game); list.showModal(); (list.querySelector('[aria-current="true"]') as HTMLElement | null)?.focus(); }, help: () => { if (help.open) return help.close(); list.close(); ask.opened(); help.showModal(); }, close: () => { list.close(); help.close(); },
  };
  root.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (ask.busy()) return;
    if (!b) { if (e.target === list || e.target === help) act.close(); return; }
    // after a mouse click the keys go back to the beach; someone using the keyboard keeps their place
    if (e.detail) b.blur();
    if (b.dataset.tool) ask.tool(b.dataset.tool as Tool);
    if (b.id === "send") { if (b.dataset.hurry) ask.hurry(); else ask.send(); }
    if (b.dataset.tide) { ask.choose(+b.dataset.tide); if (!e.detail) again = b.dataset.tide; }
    if (b.dataset.beach) { act.close(); if (b.dataset.beach !== game?.beach.id) ask.go(BEACHES.find((x) => x.id === b.dataset.beach)!); }
    const d = b.dataset.do; if (!d) return;
    if (["again", "onward", "next"].includes(d) || (d === "fresh" && card.open)) card.close();
    act[d]();
  });
  const count = (n: number) => n === Infinity ? "Plenty" : n < 0.95 && n > 0.05 ? "Under 1 scoop" : `${Math.round(n)} scoop${Math.round(n) === 1 ? "" : "s"}`;
  const put = (s: string, text: string) => { const e = $(s); if (e.textContent !== text) e.textContent = text; };
  const show = (title: string, text: string, buttons: [string, string][]) => { card.querySelector("h2")!.textContent = title; card.querySelector("p")!.textContent = text; card.querySelector("div")!.innerHTML = buttons.map(([d, t]) => `<button data-do="${d}">${t}</button>`).join(""); card.classList.toggle("won", title === "Still standing"); if (!card.open) card.show(); };
  const beaches = (g: Game) => list.querySelector("ul")!.innerHTML = BEACHES.map((b) => { const n = Math.min(TIDES, g.held[b.id] ?? 0), pic = pictures[`../pictures/${b.id}.webp`]; return `<li><button data-beach="${b.id}" aria-current="${b === g.beach}">${pic ? `<img src="${pic}" alt="" width="480" height="300">` : "<i></i>"}<b>${b.name}</b><span>${b.line}</span><span class="pips" aria-label="${n ? `${n} of ${TIDES} tides held` : "Not played yet"}">${Array.from({ length: TIDES }, (_, k) => `<i class="${k < n ? "on" : ""}"></i>`).join("")}</span></button></li>`; }).join("");
  /** One thing to try next time, by what went wrong. */
  const adviceFor = (g: Game) => (g.why === "sand" ? "Pat the sand round the stones until it is hard, or keep fast water off it." : { sea: "Pat the front wall until the ring closes, or dig a moat before it to take the force.", land: "Close the wall at the back too, or dig a channel so the water has somewhere to go.", near: "Carry the wall round that side, and pat it.", far: "Carry the wall round that side, and pat it." }[g.from]) + (g.scoops + g.pail < 6 ? " You get your castle back, with a few scoops to mend it." : " You get your castle back as it was.");
  const lineFor = (g: Game) => {
    const tide = g.tideNow, left = g.pail > 0.05 || g.scoops > 0.05;
    if (g.phase === "build") return g.free ? "Build what you like. Pick a tide and send it whenever you want." : `Tide ${g.tide + 1}. ${tide.word}${!g.tide && left && !Object.values(g.held).some(Boolean) ? " Dig, pile up a wall in front of the flag, pat it hard, then send the tide." : ""}`;
    if (g.phase === "fell") return "The sea got through.";
    if (g.phase === "won") return "All five tides held.";
    const stage = stageOf(tide, g.t);
    if (!g.free && g.wet < 2) return left ? "Water at the flag's stones. Close the gap." : "Water at the flag's stones.";
    return stage === "big" ? "A large wave is coming." : stage === "rising" ? left ? "The tide is coming in. You can still dig and patch." : "The tide is coming in. You can still pat." : stage === "high" ? (left ? "High water. Patch what it takes." : "High water. Pat what still stands.") : stage === "turning" ? "The tide is turning, but its last waves still bite." : "The tide is going out.";
  };
  return {
    /** A line of help that gives way to the usual one after a while. */
    say(text: string, seconds = 5, now = false) { said = text; urgent = now; until = performance.now() + seconds * 1000; },
    act,
    /** Words over the middle of the beach for a moment. */
    cheer(title: string, more = "") { cheer.querySelector("b")!.textContent = title; cheer.querySelector("span")!.textContent = more; cheer.classList.add("on"); clearTimeout(cheering); cheering = window.setTimeout(() => cheer.classList.remove("on"), 2600); },
    get blocked() { return list.open || help.open; },
    /** Asks for a second look at the pail, when it is what stops the player. */
    nudge() { const s = $("#store"); s.classList.remove("nudge"); void s.offsetWidth; s.classList.add("nudge"); },
    update(g: Game) {
      game = g;
      const now = performance.now(), alarm = g.phase === "tide" && g.hold < 0.75 && !g.free && g.t < LAST + 2;
      for (const b of root.querySelectorAll<HTMLButtonElement>("[data-tool]")) { b.setAttribute("aria-pressed", String(b.dataset.tool === g.tool)); b.classList.toggle("short", (b.dataset.tool === "pile" && g.pail < 0.05) || (b.dataset.tool === "tower" && g.pail < g.towerCost) || (b.dataset.tool === "dig" && g.scoops < 0.05)); }
      // a new allowance counts up, so it is seen to arrive
      scoops = g.free ? Infinity : wasFree || g.scoops < scoops ? g.scoops : Math.min(g.scoops, scoops + Math.max(0, now - shownAt) / 45); wasFree = g.free; shownAt = now;
      put("#have", count(g.pail)); put("#left", count(scoops)); put("#place", g.beach.name);
      $("#fill").style.transform = `translateY(${50 - Math.min(1, g.pail / SCOOPS) * 42}px)`;
      const send = $<HTMLButtonElement>("#send"), quick = g.canHurry;
      send.disabled = g.phase !== "build" && !quick; send.dataset.hurry = quick ? "1" : ""; put("#send", quick ? "Let it run out" : g.phase === "tide" ? (g.t > OUT || g.hurry ? "Tide going out" : g.t > TURN ? "Tide turning" : "Tide coming in") : "Send the tide");
      $<HTMLButtonElement>('[data-do="undo"]').disabled = !g.canUndo;
      $('[data-do="free"]').setAttribute("aria-pressed", String(g.free));
      const marks = `${g.beach.id}${g.tide}${g.phase}${g.free}`;
      if (marks !== seen) {
        const from = seen; seen = marks;
        const five = Array.from({ length: TIDES }, (_, n) => { const done = !g.free && n < g.tide, label = `Tide ${n + 1}${done ? ", held" : ""}`, look = `class="${done ? "done" : n === g.tide ? "now" : ""}" style="--h:${36 + n * 16}%"`; return g.free ? `<li><button data-tide="${n}" ${look} aria-pressed="${n === g.tide}" aria-label="${label}" title="${label}"${g.phase === "build" ? "" : " disabled"}></button></li>` : `<li ${look}><span>${label}</span></li>`; });
        $("#tides").innerHTML = five.join("") + (g.tide >= TIDES && !g.free ? `<li class="more">${g.tide + 1}</li>` : "");
        if (again) { root.querySelector<HTMLElement>(`[data-tide="${again}"]`)?.focus(); again = ""; }
        if (from && list.open) beaches(g);
        const best = Math.max(g.tide, g.held[g.beach.id] ?? 0);
        if (g.phase === "fell") setTimeout(() => { if (g.phase === "fell") show("The flag is down", `${g.why === "sand" ? "The sea washed the sand out from under it" : `Water ran too hard around it, mostly from ${{ sea: "the sea side", land: "behind", near: ask.side(0, 1), far: ask.side(0, -1) }[g.from]},`} in tide ${g.tide + 1}.${best > g.tide ? ` Your best here is ${best} ${best === 1 ? "tide" : "tides"}.` : ""} ${adviceFor(g)}`, [["again", "Try this tide again"], ["fresh", "Start over"]]); }, 1300);
        else if (g.phase === "won") setTimeout(() => { if (g.phase === "won") show("Still standing", `The flag at ${g.beach.name} held through all five tides. The sea has more, if you want it.`, [["next", "Next beach"], ["onward", "Stay for rougher tides"]]); }, 2600);
        else if (card.open) card.close();
      }
      const bar = root.querySelector<HTMLElement>("#tides .now, #tides .more"); if (bar) bar.style.setProperty("--now", `${g.phase === "tide" ? Math.min(100, (g.t / LENGTH) * 100) : 0}%`);
      put("#line", urgent && now < until ? said : alarm ? (g.pail > 0.05 ? "The flag is leaning! Pile sand where the water comes in." : g.scoops > 0.05 ? "The flag is leaning! Dig, and pile it where the water comes in." : "The flag is leaning, and there is no sand left to pile!") : now < until ? said : lineFor(g));
      root.classList.toggle("alarm", alarm); root.classList.toggle("over", g.phase === "fell" || g.phase === "won");
    },
    listBeaches: beaches,
    /** The graphics device is gone. */
    halt() { act.close(); card.close(); const d = $<HTMLDialogElement>("#halt"); d.addEventListener("cancel", (e) => e.preventDefault()); d.showModal(); },
    tools: TOOLS,
  };
}
