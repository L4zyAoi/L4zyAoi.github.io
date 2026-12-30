(() => {
  const loader = document.getElementById("loader");
  const statusEl = document.getElementById("status");
  const pctEl = document.getElementById("pct");
  const UNLOAD_MS = 500;
  const LOADED_HOLD = 600;
  const MONITOR_GREY_MS = 500;
  const SCREEN_ON_MS = 500;
  const MONITOR_FADE_MS = 900;
  const SKELETON_HOLD = 300;
  const INSERT_MS = 700;
  let state,
    total,
    done,
    inserted,
    tasks = [],
    introActive = false,
    run = 0;
  const root = document.documentElement;

  const quick = document.getElementById("quick");
  const FLAG = "intro-v1";          // bump to show the intro again after a redesign
  const ASSET_TIMEOUT = 8000;       // one hung request must never trap visitors
  const QUICK_AFTER = 400;          // for return visits: light loader only if loading takes longer than this
  const QUICK_MIN = 400;            // ...and once shown, stay at least this long (should be no flickering)

  // Everything on the page except the overlays is inert while one is up.
  const setInert = (on) =>
    [...document.body.children]
      .filter((el) => el !== loader && el !== quick && el.tagName !== "SCRIPT")
      .forEach((el) => {
        el.inert = on;
      });
  const ready = () => document.dispatchEvent(new Event("page:ready"));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const label = { unload: "Unload", loading: "Loading", loaded: "Loaded" };

  function setState(s) {
    state = s;
    loader.dataset.state = s;
    statusEl.textContent = label[s];
  }
  function render() {
    if (state === "unload") return;
    const p = total ? done / total : 0;
    loader.style.setProperty("--p", p);
    pctEl.textContent = Math.round(p * 100) + "%";
  }
  async function maybeFinish(id) {
    if (id !== run || state !== "loading" || !inserted || done < total) return;
    setState("loaded");
    render();
    loader.setAttribute("aria-busy", "false");
    await sleep(LOADED_HOLD);
    if (id !== run) return;
    loader.classList.add("monitor-on");
    await sleep(MONITOR_GREY_MS);
    if (id !== run) return;
    loader.classList.add("screen-on");
    await sleep(SCREEN_ON_MS);
    if (id !== run) return;
    loader.classList.add("monitor-out");
    await sleep(MONITOR_FADE_MS + SKELETON_HOLD);
    if (id === run) endIntro();
  }

  function markSeen() {
    try {
      localStorage.setItem(FLAG, "1");
    } catch {}
    root.classList.replace("intro", "no-intro");
  }
  function endIntro() {
    introActive = false;
    loader.classList.add("hide");
    setInert(false);
    ready();
    markSeen(); // set on completion, so a refresh mid-intro still shows
  }
  function skip() {
    if (!introActive) return;
    run++;
    endIntro();
  }

  // Register any promise as a piece of work the page is waiting on.
  function track(p) {
    const id = run;
    total++;
    tasks.push(
      Promise.race([Promise.resolve(p), sleep(ASSET_TIMEOUT)])
        .catch(() => {})
        .finally(() => {
          if (id !== run) return;
          done++;
          render();
          maybeFinish(id);
        }),
    );
    return p;
  }

  function trackPage() {
    document.querySelectorAll('img:not([loading="lazy"])').forEach((img) =>
      track(
        img.complete
          ? 0
          : new Promise((r) => {
              img.addEventListener("load", r, { once: true });
              img.addEventListener("error", r, { once: true });
            }),
      ),
    );
    if (document.fonts) track(document.fonts.ready);
    track(
      document.readyState === "complete"
        ? 0
        : new Promise((r) => addEventListener("load", r, { once: true })),
    );
  }

  async function start({ force = false } = {}) {
    const id = ++run;
    total = done = 0;
    inserted = false;
    tasks = [];
    introActive = force || root.classList.contains("intro");
    quick.classList.remove("show");
    if (!introActive) return runQuick(id);
    loader.classList.toggle("force", force);
    setInert(true);
    loader.classList.remove("hide", "monitor-on", "screen-on", "monitor-out");
    loader.setAttribute("aria-busy", "true");
    loader.style.setProperty("--p", 0);
    pctEl.textContent = "0%";
    setState("unload");

    trackPage();

    await sleep(UNLOAD_MS);
    if (id !== run) return;
    setState("loading");
    await sleep(INSERT_MS);
    if (id !== run) return;
    inserted = true;
    render();
    maybeFinish(id);
  }

  // Returning visitors: nothing if page load is quick, a light loader only if it's slower than usual.
  async function runQuick(id) {
    trackPage();
    let shownAt = 0;
    const timer = setTimeout(() => {
      shownAt = performance.now();
      setInert(true);
      quick.classList.add("show");
    }, QUICK_AFTER);
    await Promise.all(tasks);
    clearTimeout(timer);
    if (id !== run) return;
    if (shownAt)
      await sleep(Math.max(0, QUICK_MIN - (performance.now() - shownAt)));
    if (id !== run) return;
    quick.classList.remove("show");
    setInert(false);
    ready();
  }

  document.getElementById("skip").addEventListener("click", skip);
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") skip();
  });
  window.CartridgeLoader = { track, start };
  start();
})();
