import { useState, useEffect, useRef } from "react";

/* ------------------------------------------------------------------ */
/*  ガムログ — one-tap gum tracker with a daily buddy you collect       */
/*                                                                    */
/*  · Tap to log a gum. Stay at or under your daily limit and the     */
/*    day's randomly-generated buddy joins your ずかん (collection).    */
/*  · Each day's buddy is seeded from the date: stable through the     */
/*    day, but a fresh color / accessory / rarity / name every day.    */
/*  · Over the limit? That buddy skips today — try again tomorrow.     */
/*  Records + collection auto-save across sessions.                    */
/* ------------------------------------------------------------------ */

const C = {
  cream: "#FFF6F0",
  creamDeep: "#FFE9DE",
  pink: "#FF5C9D",
  pinkSoft: "#FF9CC4",
  mint: "#39D2B4",
  mintSoft: "#B7F0E4",
  grape: "#3E2549",
  grapeSoft: "#8B6E97",
  cherry: "#FF3D5E",
  sun: "#FFC94D",
  gold: "#FFB020",
};

const DEFAULT = { limit: 10, history: {}, collection: {} };
const STORE_KEY = "gumlog:data:v2";
const DOW = ["日", "月", "火", "水", "木", "金", "土"];

const BODIES = [
  { name: "いちご", light: "#ffd0e0", main: "#FF6FA5", dark: "#e83f86" },
  { name: "そーだ", light: "#c9efff", main: "#57C4FF", dark: "#2b93e0" },
  { name: "めろん", light: "#d9f5c9", main: "#8FD860", dark: "#5fae35" },
  { name: "ぶどう", light: "#e3d4ff", main: "#A57BFF", dark: "#7a4fe0" },
  { name: "みかん", light: "#ffe3c2", main: "#FFAA4D", dark: "#e8842b" },
  { name: "れもん", light: "#fff3c2", main: "#FFD84D", dark: "#d9a91f" },
  { name: "みんと", light: "#c9fff0", main: "#3FE0C6", dark: "#1fb8a0" },
  { name: "ぴーち", light: "#ffdcd0", main: "#FF8A6F", dark: "#e8603f" },
  { name: "らむね", light: "#d0f0ff", main: "#7ad0f0", dark: "#3ba6cc" },
];
const SUFFIX = ["ぽん", "たん", "ちゃ", "りん", "まる", "ぴ", "ぽ", "むん"];
const ACCS = ["none", "bow", "star", "cap", "flower", "heart", "leaf"];
const ACC_COLORS = ["#FF3D5E", "#FFC94D", "#3FE0C6", "#57C4FF", "#A57BFF", "#FF6FA5"];

/* ------------------------------ helpers ---------------------------- */
function fmt(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
const todayKey = () => fmt(new Date());

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// deterministic buddy for a given date
function genBuddy(dateKey) {
  const rng = mulberry32(hashStr("gum-" + dateKey));
  const body = pick(rng, BODIES);
  const eyes = Math.floor(rng() * 4);
  const acc = pick(rng, ACCS);
  const accColor = pick(rng, ACC_COLORS);
  const rr = rng();
  const rarity = rr >= 0.94 ? "super" : rr >= 0.78 ? "rare" : "common";
  const suffix = pick(rng, SUFFIX);
  return { date: dateKey, body, eyes, acc, accColor, rarity, name: body.name + suffix };
}

const RARITY = {
  common: { label: "ふつう", color: C.grapeSoft, ring: "transparent" },
  rare: { label: "レア", color: "#3ba6cc", ring: "#8fd6ef" },
  super: { label: "キラ☆", color: C.gold, ring: C.gold },
};

/* ----------------------------- Buddy SVG --------------------------- */
function Accessory({ acc, color }) {
  switch (acc) {
    case "bow":
      return (
        <g>
          <path d="M50 18 L36 12 L36 26 Z" fill={color} />
          <path d="M50 18 L64 12 L64 26 Z" fill={color} />
          <circle cx="50" cy="19" r="4" fill={color} />
          <circle cx="50" cy="19" r="1.6" fill="#fff" opacity="0.7" />
        </g>
      );
    case "star":
      return <text x="68" y="24" fontSize="18" textAnchor="middle" fill={color}>★</text>;
    case "cap":
      return (
        <g>
          <path d="M30 20 a20 20 0 0 1 40 0 Z" fill={color} />
          <rect x="30" y="19" width="40" height="4" rx="2" fill={color} />
          <circle cx="50" cy="6" r="3" fill={color} />
        </g>
      );
    case "flower":
      return (
        <g transform="translate(66 14)">
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx={6 * Math.cos((a * Math.PI) / 180)} cy={6 * Math.sin((a * Math.PI) / 180)} r="4" fill={color} />
          ))}
          <circle cx="0" cy="0" r="3.2" fill={C.sun} />
        </g>
      );
    case "heart":
      return <text x="68" y="24" fontSize="17" textAnchor="middle" fill={color}>♥</text>;
    case "leaf":
      return (
        <path d="M50 14 q-9 -10 -2 -14 q9 4 2 14 z" fill="#6fc46b" transform="translate(0 2)" />
      );
    default:
      return null;
  }
}

// mode: 'live' uses level for expression; 'rest' uses buddy.eyes resting look
function Buddy({ buddy, size, level = 1, mode = "rest", suffix = "x" }) {
  const gid = `bg-${buddy.date}-${suffix}`;
  const over = mode === "live" && level >= 4;
  const shocked = mode === "live" && level === 5;

  // --- eyes ---
  let eyes;
  const happyClosed = (
    <>
      <path d="M31 50 q6 -7 12 0" stroke={C.grape} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M57 50 q6 -7 12 0" stroke={C.grape} strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  );
  if (mode === "live") {
    if (level === 0) eyes = happyClosed;
    else {
      const er = shocked ? 6.6 : 5;
      eyes = (
        <>
          <circle cx="38" cy="51" r={er} fill={C.grape} />
          <circle cx="62" cy="51" r={er} fill={C.grape} />
          <circle cx="36.5" cy="49" r="1.7" fill="#fff" />
          <circle cx="60.5" cy="49" r="1.7" fill="#fff" />
        </>
      );
    }
  } else {
    // rest look by buddy.eyes
    if (buddy.eyes === 2) eyes = happyClosed;
    else {
      const er = buddy.eyes === 3 ? 6 : 5;
      eyes = (
        <>
          <circle cx="38" cy="51" r={er} fill={C.grape} />
          <circle cx="62" cy="51" r={er} fill={C.grape} />
          <circle cx="36.5" cy="49" r="1.7" fill="#fff" />
          <circle cx="60.5" cy="49" r="1.7" fill="#fff" />
          {buddy.eyes === 1 && (
            <>
              <text x="30" y="47" fontSize="8" fill="#fff">✦</text>
              <text x="66" y="47" fontSize="8" fill="#fff">✦</text>
            </>
          )}
        </>
      );
    }
  }

  // --- mouth ---
  let mouth;
  if (mode === "live") {
    if (level <= 1) mouth = <path d="M40 63 q10 12 20 0" stroke={C.grape} strokeWidth="4.5" fill="none" strokeLinecap="round" />;
    else if (level === 2) mouth = <path d="M42 65 q8 7 16 0" stroke={C.grape} strokeWidth="4.5" fill="none" strokeLinecap="round" />;
    else if (level === 3) mouth = <path d="M42 66 q8 -5 16 0" stroke={C.grape} strokeWidth="4.5" fill="none" strokeLinecap="round" />;
    else if (level === 4) mouth = <ellipse cx="50" cy="66" rx="5.5" ry="6.5" fill={C.grape} />;
    else mouth = <ellipse cx="50" cy="67" rx="8" ry="10" fill={C.grape} />;
  } else {
    mouth = <path d="M41 63 q9 10 18 0" stroke={C.grape} strokeWidth="4.5" fill="none" strokeLinecap="round" />;
  }

  const sweat = mode === "live" && level >= 3 ? <path d="M74 46 q4 7 0 11 q-4 -4 0 -11 z" fill="#7ecbff" /> : null;
  const bodyMain = over ? C.cherry : buddy.body.main;
  const bodyLight = over ? "#ff9db0" : buddy.body.light;
  const bodyDark = over ? "#e01f42" : buddy.body.dark;

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: "block", overflow: "visible" }}>
      <defs>
        <radialGradient id={gid} cx="0.36" cy="0.30" r="0.75">
          <stop offset="0" stopColor={bodyLight} />
          <stop offset="0.6" stopColor={bodyMain} />
          <stop offset="1" stopColor={bodyDark} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="55" r="39" fill={`url(#${gid})`} />
      <ellipse cx="38" cy="36" rx="11" ry="7" fill="rgba(255,255,255,0.5)" />
      <Accessory acc={buddy.acc} color={buddy.accColor} />
      {eyes}
      {mouth}
      {sweat}
      {buddy.rarity === "super" && (
        <g>
          <text x="16" y="34" fontSize="11" fill={C.gold}>✦</text>
          <text x="82" y="70" fontSize="9" fill={C.gold}>✦</text>
          <text x="78" y="34" fontSize="8" fill={C.sun}>✦</text>
        </g>
      )}
      {buddy.rarity === "rare" && <text x="80" y="34" fontSize="9" fill="#8fd6ef">✦</text>}
    </svg>
  );
}

/* --------------------------- Reveal modal -------------------------- */
function Reveal({ buddy, remaining, onNext }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    const t = setTimeout(() => setOpen(true), 260);
    return () => clearTimeout(t);
  }, [buddy.date]);
  const rar = RARITY[buddy.rarity];

  const d = new Date(buddy.date + "T00:00:00");
  const dateLabel = `${d.getMonth() + 1}/${d.getDate()}（${DOW[d.getDay()]}）`;

  return (
    <div style={overlay}>
      <div style={{ ...revealCard, borderColor: rar.ring }}>
        <div style={{ fontFamily: BODY, color: C.grapeSoft, fontSize: 13, fontWeight: 700 }}>
          {dateLabel} 目標達成！ 🎉
        </div>
        <div style={{ position: "relative", height: 170, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {open &&
            [...Array(10)].map((_, i) => (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: `${10 + Math.random() * 80}%`,
                  top: `${10 + Math.random() * 70}%`,
                  fontSize: 10 + Math.random() * 10,
                  color: [C.sun, C.pink, C.mint, "#8fd6ef"][i % 4],
                  animation: `pop-spark .6s ease-out ${i * 0.03}s both`,
                }}
              >
                ✦
              </span>
            ))}
          <div
            style={{
              transform: open ? "scale(1)" : "scale(0.2)",
              opacity: open ? 1 : 0,
              transition: "transform .5s cubic-bezier(.2,1.5,.4,1), opacity .3s",
            }}
          >
            <Buddy buddy={buddy} size={130} mode="rest" suffix="reveal" />
          </div>
        </div>
        <div
          style={{
            display: "inline-block",
            fontFamily: BODY,
            fontWeight: 800,
            fontSize: 12,
            color: "#fff",
            background: rar.color,
            padding: "3px 12px",
            borderRadius: 999,
            marginBottom: 6,
          }}
        >
          {rar.label}
        </div>
        <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 24, color: C.grape }}>
          {buddy.name}
        </div>
        <div style={{ fontFamily: BODY, color: C.grapeSoft, fontSize: 13, marginTop: 2 }}>
          が なかまに くわわった！
        </div>
        <button onClick={onNext} style={revealBtn}>
          {remaining > 1 ? `つぎへ（あと${remaining - 1}）` : "やったー！"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ resolve ---------------------------- */
function resolveAwards(d) {
  const today = todayKey();
  const coll = { ...(d.collection || {}) };
  const newly = [];
  for (const key of Object.keys(d.history || {})) {
    if (key >= today) continue; // only completed (past) days
    if (d.history[key] <= d.limit && !coll[key]) {
      const b = genBuddy(key);
      b.count = d.history[key];
      coll[key] = b;
      newly.push(b);
    }
  }
  if (!newly.length) return { data: d, newly: [] };
  newly.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { data: { ...d, collection: coll }, newly };
}

function calcStreak(coll) {
  let s = 0;
  const d = new Date();
  d.setDate(d.getDate() - 1);
  while (coll[fmt(d)]) {
    s++;
    d.setDate(d.getDate() - 1);
  }
  return s;
}

/* -------------------------------- App ------------------------------ */
export default function GumLog() {
  const [data, setData] = useState(null);
  const [ready, setReady] = useState(false);
  const [particles, setParticles] = useState([]);
  const [queue, setQueue] = useState([]);
  const bubbleRef = useRef(null);
  const pid = useRef(0);
  const reduce = useRef(false);

  useEffect(() => {
    reduce.current =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let loaded = DEFAULT;
    try {
      const raw = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(STORE_KEY) : null;
      if (raw) loaded = { ...DEFAULT, ...JSON.parse(raw) };
    } catch (e) {
      loaded = DEFAULT;
    }
    const { data: resolved, newly } = resolveAwards(loaded);
    setData(resolved);
    if (newly.length) {
      setQueue(newly);
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(resolved));
      } catch (e) {}
    }
    setReady(true);
  }, []);

  function persist(next) {
    setData(next);
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
      }
    } catch (e) {}
  }

  if (!ready || !data) {
    return (
      <div style={{ ...wrap, alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center", color: C.grapeSoft, fontFamily: BODY }}>
          <div style={{ fontSize: 44 }}>🫧</div>
          <div style={{ marginTop: 8, fontWeight: 700 }}>よみこみ中…</div>
        </div>
        <Fonts />
      </div>
    );
  }

  const tk = todayKey();
  const count = data.history[tk] || 0;
  const limit = data.limit;
  const r = limit > 0 ? count / limit : count;
  const buddy = genBuddy(tk);

  let level;
  if (count === 0) level = 0;
  else if (r < 0.5) level = 1;
  else if (r < 0.8) level = 2;
  else if (r < 1) level = 3;
  else if (count === limit) level = 4;
  else level = 5;

  const over = count > limit;
  const bubbleSize = 150 + Math.min(r, 1.4) * 88;
  const faceSize = bubbleSize;

  const statusTitle = over
    ? `きょうはオーバー… ＋${count - limit}個`
    : count === limit
    ? "ちょうどリミット！ここでストップ"
    : level >= 3
    ? "リミットが近いよ"
    : level === 0
    ? "まだゼロ。えらい！"
    : "いい調子";

  const statusSub = over
    ? `${buddy.name} は また あした あそびにくるって 🥤`
    : `目標を守れたら ${buddy.name} が なかまになるよ ✨`;

  function spawnParticles() {
    if (reduce.current) return;
    const batch = [];
    for (let i = 0; i < 3; i++) {
      pid.current += 1;
      batch.push({ id: pid.current, x: 30 + Math.random() * 40, size: 12 + Math.random() * 16, dur: 700 + Math.random() * 500 });
    }
    setParticles((p) => [...p, ...batch]);
    const ids = batch.map((b) => b.id);
    setTimeout(() => setParticles((p) => p.filter((x) => !ids.includes(x.id))), 1300);
  }
  function pop() {
    if (reduce.current || !bubbleRef.current || !bubbleRef.current.animate) return;
    bubbleRef.current.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.09)" }, { transform: "scale(0.98)" }, { transform: "scale(1)" }],
      { duration: 320, easing: "cubic-bezier(.2,1.4,.4,1)" }
    );
  }

  function addGum() {
    persist({ ...data, history: { ...data.history, [tk]: count + 1 } });
    pop();
    spawnParticles();
  }
  function undo() {
    if (count <= 0) return;
    persist({ ...data, history: { ...data.history, [tk]: count - 1 } });
  }
  function setLimit(v) {
    persist({ ...data, limit: Math.max(1, Math.min(99, v)) });
  }

  // week
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = fmt(d);
    days.push({ k, label: DOW[d.getDay()], count: data.history[k] || 0, isToday: i === 0 });
  }
  const maxBar = Math.max(limit, ...days.map((x) => x.count), 1);

  // collection
  const collected = Object.values(data.collection || {}).sort((a, b) => (a.date < b.date ? 1 : -1));
  const streak = calcStreak(data.collection || {});
  const onPace = !over;

  return (
    <div style={wrap}>
      <div style={{ width: "100%", maxWidth: 440, margin: "0 auto" }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 4 }}>
          <div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 27, color: C.grape, letterSpacing: "-0.5px" }}>
              ガムログ <span style={{ fontSize: 21 }}>🫧</span>
            </div>
            <div style={{ fontFamily: BODY, color: C.grapeSoft, fontSize: 12 }}>きょうの相棒と 目標いないを めざそう</div>
          </div>
          <div
            style={{
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 14,
              color: streak > 0 ? "#e8842b" : C.grapeSoft,
              background: "#fff",
              borderRadius: 999,
              padding: "6px 12px",
              boxShadow: "0 4px 12px rgba(62,37,73,0.08)",
              whiteSpace: "nowrap",
            }}
          >
            🔥 {streak}日
          </div>
        </div>

        {/* buddy stage */}
        <div style={{ position: "relative", height: 290, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 2 }}>
          {particles.map((p) => (
            <span key={p.id} style={{ position: "absolute", bottom: 44, left: `${p.x}%`, fontSize: p.size, pointerEvents: "none", animation: `rise ${p.dur}ms ease-out forwards` }}>
              🫧
            </span>
          ))}
          <div
            ref={bubbleRef}
            style={{
              width: bubbleSize,
              height: bubbleSize,
              transition: "width .35s cubic-bezier(.2,1.2,.4,1), height .35s cubic-bezier(.2,1.2,.4,1)",
              animation: reduce.current ? "none" : over ? "wobble .5s ease-in-out infinite" : "float 4s ease-in-out infinite",
              filter: "drop-shadow(0 16px 26px rgba(62,37,73,0.20))",
            }}
          >
            <Buddy buddy={buddy} size={faceSize} level={level} mode="live" suffix="main" />
          </div>
          <div
            style={{
              position: "absolute",
              bottom: 6,
              fontFamily: DISP,
              fontWeight: 600,
              fontSize: 14,
              color: C.grape,
              background: "#fff",
              padding: "3px 12px",
              borderRadius: 999,
              boxShadow: "0 4px 10px rgba(62,37,73,0.08)",
            }}
          >
            きょうの相棒 · {buddy.name}
          </div>
        </div>

        {/* status + count + progress */}
        <div style={{ textAlign: "center", marginTop: 2 }}>
          <div style={{ fontFamily: BODY, color: over ? C.cherry : C.grape, fontWeight: 800, fontSize: 16 }}>{statusTitle}</div>
          <div style={{ fontFamily: BODY, color: C.grapeSoft, fontSize: 12.5, marginTop: 2 }}>{statusSub}</div>
          <div style={{ fontFamily: DISP, fontWeight: 700, color: over ? C.cherry : C.grape, fontSize: 40, marginTop: 8, lineHeight: 1 }}>
            {count}
            <span style={{ fontSize: 18, color: C.grapeSoft }}> / {limit} 個</span>
          </div>
          <div style={{ margin: "12px auto 0", width: "78%", height: 12, borderRadius: 999, background: C.creamDeep, overflow: "hidden" }}>
            <div
              style={{
                width: `${Math.min(r, 1) * 100}%`,
                height: "100%",
                borderRadius: 999,
                background: over ? C.cherry : level >= 3 ? C.sun : `linear-gradient(90deg, ${C.mint}, ${C.pink})`,
                transition: "width .35s ease, background .3s",
              }}
            />
          </div>
        </div>

        {/* main action */}
        <button
          onClick={addGum}
          style={mainBtn}
          onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.97)")}
          onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
          onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
          onTouchStart={(e) => (e.currentTarget.style.transform = "scale(0.97)")}
          onTouchEnd={(e) => (e.currentTarget.style.transform = "scale(1)")}
        >
          もぐもぐ ＋1 🫧
        </button>
        <button onClick={undo} disabled={count <= 0} style={{ ...undoBtn, borderColor: count <= 0 ? C.creamDeep : C.pinkSoft, color: count <= 0 ? C.grapeSoft : C.pink, opacity: count <= 0 ? 0.55 : 1, cursor: count <= 0 ? "default" : "pointer" }}>
          ↩ ひとつ取り消す
        </button>

        {/* pace hint */}
        <div style={{ textAlign: "center", marginTop: 10, fontFamily: BODY, fontSize: 12.5, fontWeight: 700, color: onPace ? C.mint : C.grapeSoft }}>
          {onPace ? "▲ このまま目標を守れば +1コレクション" : "きょうは達成ならず。あすまた新しい相棒が登場！"}
        </div>

        {/* collection */}
        <div style={card}>
          <div style={cardHead}>
            <span>ずかん</span>
            <span style={{ color: C.grapeSoft, fontWeight: 700 }}>{collected.length}匹</span>
          </div>
          {collected.length === 0 ? (
            <div style={{ textAlign: "center", padding: "18px 6px", fontFamily: BODY, color: C.grapeSoft, fontSize: 13 }}>
              まだ からっぽ。<br />きょうの目標を守って はじめての相棒をゲットしよう！
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 10 }}>
              {collected.map((b) => {
                const rar = RARITY[b.rarity];
                const d = new Date(b.date + "T00:00:00");
                return (
                  <div key={b.date} style={{ textAlign: "center" }}>
                    <div
                      style={{
                        borderRadius: 16,
                        padding: 4,
                        background: b.rarity === "common" ? C.cream : "#fff",
                        boxShadow: b.rarity === "common" ? "none" : `0 0 0 2px ${rar.ring}, 0 4px 10px ${rar.ring}55`,
                      }}
                    >
                      <Buddy buddy={b} size={58} mode="rest" suffix={"c" + b.date} />
                    </div>
                    <div style={{ fontFamily: BODY, fontSize: 10.5, fontWeight: 700, color: C.grape, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {b.name}
                    </div>
                    <div style={{ fontFamily: BODY, fontSize: 9, color: C.grapeSoft }}>
                      {d.getMonth() + 1}/{d.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* week */}
        <div style={card}>
          <div style={cardHead}>
            <span>この1週間</span>
            <span style={{ color: C.grapeSoft, fontWeight: 700 }}>合計 {days.reduce((a, b) => a + b.count, 0)}個</span>
          </div>
          <div style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 8, height: 110, marginTop: 6 }}>
            <div style={{ position: "absolute", left: 0, right: 0, bottom: `${(limit / maxBar) * 92}px`, borderTop: `2px dashed ${C.grapeSoft}`, opacity: 0.5 }}>
              <span style={{ position: "absolute", right: 0, top: -15, fontSize: 10, color: C.grapeSoft, fontFamily: BODY, fontWeight: 700 }}>リミット</span>
            </div>
            {days.map((d) => {
              const h = Math.max(4, (d.count / maxBar) * 92);
              const dOver = d.count > limit;
              const success = !dOver && !!(data.collection || {})[d.k];
              return (
                <div key={d.k} style={{ flex: 1, textAlign: "center" }}>
                  <div style={{ height: 92, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
                    <div style={{ width: "70%", height: h, borderRadius: "8px 8px 4px 4px", background: dOver ? C.cherry : d.isToday ? C.pink : success ? C.mint : C.pinkSoft, transition: "height .3s ease" }} title={`${d.count}個`} />
                  </div>
                  <div style={{ fontFamily: BODY, fontSize: 11, marginTop: 4, fontWeight: d.isToday ? 800 : 600, color: d.isToday ? C.grape : C.grapeSoft }}>{d.label}</div>
                  <div style={{ fontFamily: BODY, fontSize: 10, color: C.grapeSoft }}>{d.count}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* limit */}
        <div style={card}>
          <div style={cardHead}>
            <span>1日のリミット</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
            <button onClick={() => setLimit(limit - 1)} style={stepBtn}>−</button>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 30, color: C.grape }}>
              {limit}
              <span style={{ fontSize: 14, color: C.grapeSoft }}> 個/日</span>
            </div>
            <button onClick={() => setLimit(limit + 1)} style={stepBtn}>＋</button>
          </div>
        </div>

        <div style={{ textAlign: "center", fontFamily: BODY, fontSize: 11, color: C.grapeSoft, margin: "16px 0 8px" }}>
          記録・図鑑は自動保存 · 相棒は毎日ランダムで登場
        </div>
      </div>

      {queue.length > 0 && (
        <Reveal
          buddy={queue[0]}
          remaining={queue.length}
          onNext={() => setQueue((q) => q.slice(1))}
        />
      )}

      <Fonts />
      <style>{`
        @keyframes float { 0%,100%{ transform: translateY(0) } 50%{ transform: translateY(-8px) } }
        @keyframes wobble { 0%,100%{ transform: rotate(-3deg) } 50%{ transform: rotate(3deg) } }
        @keyframes rise { 0%{ transform: translateY(0) scale(.6); opacity:0 } 20%{ opacity:1 } 100%{ transform: translateY(-150px) scale(1); opacity:0 } }
        @keyframes pop-spark { 0%{ transform: scale(0) rotate(0); opacity:0 } 40%{ opacity:1 } 100%{ transform: scale(1.4) rotate(40deg); opacity:0 } }
        button:focus-visible { outline: 3px solid ${C.grape}; outline-offset: 2px; }
      `}</style>
    </div>
  );
}

/* ------------------------------ styles ----------------------------- */
const DISP = "'Fredoka', system-ui, sans-serif";
const BODY = "'Nunito', system-ui, sans-serif";

const wrap = {
  minHeight: "100vh",
  boxSizing: "border-box",
  padding: "18px 16px 24px",
  background: `radial-gradient(circle at 15% 0%, ${C.mintSoft} 0%, transparent 42%), radial-gradient(circle at 92% 8%, #ffe0ec 0%, transparent 40%), ${C.cream}`,
  display: "flex",
  flexDirection: "column",
};
const card = { marginTop: 16, background: "#fff", borderRadius: 22, padding: "16px 16px 14px", boxShadow: "0 8px 22px rgba(62,37,73,0.07)" };
const cardHead = { display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: DISP, fontWeight: 600, fontSize: 15, color: C.grape };
const mainBtn = {
  marginTop: 18,
  width: "100%",
  border: "none",
  borderRadius: 26,
  padding: "20px 0",
  fontFamily: DISP,
  fontWeight: 700,
  fontSize: 22,
  color: "#fff",
  cursor: "pointer",
  background: `linear-gradient(180deg, ${C.pink}, #e83f86)`,
  boxShadow: "0 12px 24px rgba(255,92,157,0.4)",
  WebkitTapHighlightColor: "transparent",
  touchAction: "manipulation",
};
const undoBtn = { marginTop: 10, width: "100%", border: `2px solid ${C.pinkSoft}`, background: "transparent", borderRadius: 18, padding: "11px 0", fontFamily: BODY, fontWeight: 700, fontSize: 15, color: C.pink, WebkitTapHighlightColor: "transparent" };
const stepBtn = { width: 48, height: 48, borderRadius: 16, border: "none", background: C.creamDeep, color: C.grape, fontSize: 24, fontWeight: 700, cursor: "pointer", fontFamily: DISP, WebkitTapHighlightColor: "transparent" };
const overlay = { position: "fixed", inset: 0, background: "rgba(62,37,73,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 50, backdropFilter: "blur(2px)" };
const revealCard = { background: C.cream, borderRadius: 28, padding: "22px 20px 20px", width: "100%", maxWidth: 320, textAlign: "center", border: "3px solid transparent", boxShadow: "0 20px 50px rgba(0,0,0,0.25)" };
const revealBtn = { marginTop: 14, width: "100%", border: "none", borderRadius: 18, padding: "13px 0", fontFamily: DISP, fontWeight: 700, fontSize: 17, color: "#fff", background: `linear-gradient(180deg, ${C.pink}, #e83f86)`, cursor: "pointer", boxShadow: "0 10px 20px rgba(255,92,157,0.4)" };

function Fonts() {
  return <style>{`@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800&display=swap');`}</style>;
}
