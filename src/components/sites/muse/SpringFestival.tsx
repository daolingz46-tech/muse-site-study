import { useEffect, useState, type CSSProperties } from "react";
import { Snowflake } from "lucide-react";
import type { storeTabs } from "@/lib/store-tabs";

type Brand = (typeof storeTabs)[number]["id"];

// The coordinates use the original logo artboards, normalized to 320 units.
// Each snow bank follows a different ridge and moves with the mark.
const banks: Record<Brand, string[]> = {
  muse: [
    "M22 123Q28 99 47 85Q49 73 61 70C66 55 85 43 98 58Q106 64 101 78Q94 86 88 75C75 68 72 92 62 86Q51 85 49 99Q46 111 39 105Q34 125 22 123Z",
    "M125 111Q133 93 137 87C138 74 154 58 170 67Q186 71 181 94Q173 101 170 89Q167 80 160 88Q157 96 147 92Q145 111 138 104Q130 116 125 111Z",
    "M205 127Q216 96 229 98Q247 91 253 115C256 127 247 131 245 119Q240 111 232 118Q224 127 219 122Q212 135 205 127Z",
    "M271 174Q278 150 295 154Q306 156 306 170Q303 178 297 172Q290 162 282 174Q277 181 271 174Z",
  ],
  gpt: [
    "M52 84C52 73 62 67 72 65Q73 53 79 47Q83 29 102 20Q120 -2 151 5Q176 1 193 23C204 28 222 16 235 28Q253 26 269 51Q271 62 259 57Q244 45 237 49Q231 65 224 46Q206 38 190 44Q182 51 177 36Q164 25 151 26Q137 42 133 25Q109 21 91 49Q88 69 77 74Q73 95 66 82Q56 91 52 84Z",
    "M153 100C163 88 184 74 198 69Q209 65 220 79Q233 82 240 96Q237 103 227 97Q215 88 211 95Q204 99 201 89Q188 87 181 99Q178 108 171 100Q151 111 153 100Z",
  ],
  claude: [
    "M68 20Q65 -1 81 -4Q99 -11 109 6L119 26Q113 35 104 20Q98 18 97 29Q90 35 87 20Q76 11 68 20Z",
    "M170 30Q168 2 183 1Q201 -2 203 20Q201 32 195 24Q188 13 183 27Q177 41 170 30Z",
    "M233 59Q245 31 261 31Q284 29 280 54Q275 62 267 51Q259 48 256 64Q249 68 246 59Q232 71 233 59Z",
    "M23 77Q21 49 47 56Q61 60 71 80Q69 92 59 80Q51 76 49 84Q44 90 41 77Q34 71 23 77Z",
  ],
  mail: [
    "M9 125Q9 111 23 112Q32 106 46 111Q69 102 81 116Q87 119 89 134Q80 140 79 131Q72 123 60 125Q54 137 49 126Q39 121 32 127Q29 146 22 128Q10 134 9 125Z",
    "M95 144Q96 125 112 124Q128 124 131 141Q124 147 119 137Q110 144 109 137Q100 141 95 144Z",
    "M133 123Q135 111 145 114Q157 110 159 125Q156 132 149 125Q141 132 133 123Z",
    "M172 143Q179 113 205 129Q211 131 216 126Q244 117 249 141Q247 151 237 138Q232 134 226 140Q218 148 215 138Q207 140 203 146Q199 148 195 137Q184 134 179 145Q174 152 172 143Z",
    "M248 137Q245 122 260 124Q269 119 279 126Q298 120 303 137Q306 146 297 142Q288 134 282 142Q278 150 273 138Q265 133 260 139Q253 146 248 137Z",
  ],
  gmail: [
    "M20 84C18 63 30 44 54 47Q70 41 84 61Q100 65 106 80Q117 85 119 96Q116 107 102 94Q91 83 84 88Q76 91 74 78Q67 65 53 71Q49 84 42 77Q33 74 30 88Q25 95 20 84Z",
    "M195 95Q206 78 221 74Q229 59 242 55Q260 38 282 52Q297 56 297 82Q292 95 285 78Q277 64 270 71Q261 90 256 71Q243 68 232 85Q222 98 217 89Q196 108 195 95Z",
  ],
  gemini: [
    "M-4 14Q-1 -2 14 -2Q25 -11 45 -5Q60 -10 73 -5Q93 -10 113 1Q114 11 103 9Q96 6 85 10Q79 23 72 10Q64 6 56 12Q50 23 46 10Q24 6 15 13Q10 33 5 21Q-4 23 -4 14Z",
    "M181 5Q194 -5 213 -3Q223 -10 240 -4Q252 -12 270 -4Q311 -12 321 17Q322 28 312 20Q303 11 292 13Q283 29 277 12Q257 8 247 14Q239 29 233 10Q224 8 218 13Q210 18 205 10Q181 17 181 5Z",
  ],
};

const charms = {
  muse: { x: 267, y: 225, kind: "福" },
  gpt: { x: 274, y: 202, kind: "lamp" },
  gemini: { x: 298, y: 127, kind: "春" },
  claude: { x: 270, y: 201, kind: "coin" },
  mail: { x: 286, y: 164, kind: "letter" },
  gmail: { x: 266, y: 230, kind: "吉" },
};

function Charm({ kind }: { kind: string }) {
  return <g className="spring-charm">
    <path fill="none" stroke="#b71b15" strokeWidth="3" d="M0 2C-8 -10 9 -10 0 2V27M0 70V90"/>
    <circle cy="12" r="5" fill="url(#spring-gold)"/>
    <path fill="url(#spring-red)" d="M-5 86Q-9 99 -10 111Q0 115 10 111L5 86Z"/>
    <path stroke="#ffb130" fill="none" d="M-5 91L-7 111M-2 91L-3 112M1 91L1 112M4 91L6 111"/>
    <rect x="-6" y="81" width="12" height="9" rx="4" fill="url(#spring-gold)"/>
    <g transform="translate(0 46)" stroke="url(#spring-gold)" strokeWidth="2.5" fill="url(#spring-red)">
      {kind === "lamp" ? <>
        <rect x="-15" y="-29" width="30" height="58" rx="5" fill="url(#spring-gold)"/>
        <ellipse rx="33" ry="23"/>
        <ellipse rx="20" ry="23" fill="none" strokeWidth="1.4"/>
        <ellipse rx="7" ry="23" fill="none" strokeWidth="1"/>
      </> : kind === "coin" ? <>
        <circle r="28" fill="url(#spring-gold)" stroke="#ce6716"/>
        <circle r="22" fill="none" stroke="#d77e15"/>
        <rect x="-9" y="-9" width="18" height="18" rx="2" stroke="#fff4b1"/>
      </> : kind === "letter" ? <>
        <rect x="-22" y="-28" width="44" height="56" rx="5"/>
        <path d="M-22 -19Q0 6 22 -19"/>
        <circle cy="-9" r="6" fill="url(#spring-gold)"/>
      </> : <>
        <rect x="-23" y="-23" width="46" height="46" rx="5" transform="rotate(45)"/>
        <rect x="-19" y="-19" width="38" height="38" rx="3" transform="rotate(45)" strokeWidth="1" fill="none"/>
        <text y="10" textAnchor="middle" fontFamily="KaiTi, STKaiti, serif" fontWeight="bold" fontSize="28" fill="#fff1a4" stroke="none">{kind}</text>
      </>}
    </g>
  </g>;
}

export function WinterMark({ brand }: { brand: Brand }) {
  const { x, y, kind } = charms[brand];
  return <svg className="spring-mark" viewBox={brand === "gemini" ? "0 0 320 152" : "0 0 320 320"} aria-hidden="true">
    {banks[brand].map(d => <path key={d} d={d} fill="url(#spring-frost)" stroke="#fff" strokeWidth="1.1"/>)}
    <g transform={`translate(${x} ${y}) rotate(-8)`}><Charm kind={kind}/></g>
  </svg>;
}

export function FestivalWindow() {
  return <svg className="spring-window" aria-hidden="true" viewBox="0 0 320 320">
    <defs>
      <linearGradient id="spring-gold" x2="1" y2=".4">
        <stop stopColor="#d48323"/><stop offset=".32" stopColor="#fff2a6"/><stop offset=".63" stopColor="#ffca53"/><stop offset="1" stopColor="#df8620"/>
      </linearGradient>
      <linearGradient id="spring-red" x2=".9" y2=".7">
        <stop stopColor="#ff7544"/><stop offset=".45" stopColor="#f53120"/><stop offset="1" stopColor="#bb0817"/>
      </linearGradient>
      <linearGradient id="spring-frost" x2=".1" y2="1">
        <stop stopColor="white"/><stop offset=".6" stopColor="#f6fdff"/><stop offset="1" stopColor="#b6d8f5"/>
      </linearGradient>
      <linearGradient id="spring-moon" x2="0" y2="1">
        <stop stopColor="#ffdcab" stopOpacity=".62"/><stop offset=".7" stopColor="#fffbf2" stopOpacity=".38"/><stop offset="1" stopColor="white" stopOpacity=".75"/>
      </linearGradient>
      <path id="spring-cloud" d="M-43 11H31C51 11 49 -5 38 -5Q28 -5 30 3Q36 7 38 0M27 4C33 -17 9 -17 9 -5Q9 1 15 -1M9 -12C2 -28 -15 -20 -13 -9C-27 -15 -40 0 -28 4H16Q24 4 22 -3M-12 -3H0M-21 17H19"/>
      <path id="spring-star" d="M0 -9Q1 -1 7 0Q1 1 0 9Q-1 1 -7 0Q-1 -1 0 -9Z"/>
    </defs>
    <circle cx="160" cy="160" r="143" fill="url(#spring-moon)" stroke="#eab570" strokeWidth=".8"/>
    <circle cx="160" cy="160" r="150" fill="none" stroke="url(#spring-gold)" strokeDasharray="145 40 7 3 7 34" strokeWidth="1.5"/>
    <g fill="none" stroke="#e5a34d" strokeLinecap="round" strokeWidth="1.65">
      <use href="#spring-cloud" transform="translate(16 211) scale(1.05)"/>
      <use href="#spring-cloud" transform="translate(301 77) scale(-.84 .84)"/>
    </g>
    <g fill="#eda127">
      <use href="#spring-star" x="39" y="66"/>
      <use href="#spring-star" x="292" y="226"/>
      <use href="#spring-star" x="64" y="282"/>
      <use href="#spring-star" x="248" y="26"/>
    </g>
  </svg>;
}

const flakes = Array.from({ length: 76 }, (_, i) => ({
  left: `${(i * 37.37) % 100}%`,
  width: 2 + (i * 17) % 6,
  animationDuration: `${10 + (i * 19) % 15}s`,
  animationDelay: `-${(i * 11.17) % 24}s`,
  "--drift": `${(i * 29) % 130 - 65}px`,
} as CSSProperties));

export function Snowfall() {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("muse-pause-snow") === "1") queueMicrotask(() => setPaused(true));
    } catch { /* Private browsing may block storage. */ }
  }, []);

  return <>
    <div className="spring-snow" aria-hidden="true" hidden={paused}>
      {flakes.map((style, i) => <i key={i} style={style}/>)}
    </div>
    <button type="button" className="spring-toggle" aria-label="飘雪" aria-pressed={!paused}
      title={paused ? "开启飘雪" : "关闭飘雪"} onClick={() => {
        setPaused(!paused);
        try { localStorage.setItem("muse-pause-snow", paused ? "0" : "1"); } catch { /* Use in-memory state. */ }
      }}>
      <Snowflake size={16} aria-hidden="true"/><span>飘雪</span>
    </button>
  </>;
}

export function SpringScene() {
  return <div className="spring-scene" aria-hidden="true">
    <div className="spring-bough"><i/><i/></div>
    <div className="spring-bough"><i/></div>
  </div>;
}

const wishes = ["羊年大吉", "三阳开泰", "喜气洋洋", "灵感满格", "万事胜意", "福满新春", "岁岁安康", "财源广进"];

export function RamGreeting() {
  const [index, setIndex] = useState(0);
  return <button type="button" className="spring-greeting" onClick={() => setIndex(i => (i + 1) % wishes.length)}>
    <i key={index} aria-hidden="true" />
    <span><strong aria-live="polite">{wishes[index]}</strong>点福羊，换句祝福</span>
  </button>;
}
