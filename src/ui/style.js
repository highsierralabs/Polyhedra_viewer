// style: the controls' stylesheet, as text. Owner: T05 (plans/T05-ui-show.md, M1). src/ui
// puts it in a style element inside #psv-ui at run time (the shell holds only base styles).
// Every rule is scoped to #psv-ui, except the one that hides the cursor (a class on the
// root element of the page, set only while the controls are hidden and the pointer rests).
//
// The look: quiet glass over a dark picture. Small type, thin lines, one cyan accent that
// echoes the LEDs; the picture stays the brightest thing on the screen.

const A = '127,231,255'; // the accent, as r,g,b
const SAFE_T = 'max(10px,env(safe-area-inset-top))';
const SAFE_R = 'max(10px,env(safe-area-inset-right))';
const SAFE_B = 'max(10px,env(safe-area-inset-bottom))';
const SAFE_L = 'max(10px,env(safe-area-inset-left))';

export const CSS = `
html.psv-nocursor,html.psv-nocursor *{cursor:none!important}
#psv-ui [hidden]{display:none!important}
#psv-ui{font-size:12px;line-height:1.35;color:#cfd0dc}
#psv-ui button,#psv-ui select,#psv-ui input{font:inherit;color:inherit;margin:0}
#psv-ui :focus{outline:none}
#psv-ui :focus-visible{outline:2px solid rgb(${A});outline-offset:2px}
#psv-ui .psv-btn{background:rgba(10,10,18,.74);border:1px solid rgba(255,255,255,.13);border-radius:7px;padding:6px 10px;cursor:pointer;line-height:1.2;white-space:nowrap;transition:border-color .15s,color .15s,background-color .15s}
#psv-ui .psv-btn:hover{border-color:rgba(${A},.5);color:#fff}
#psv-ui .psv-btn[aria-pressed=true],#psv-ui .psv-btn[aria-expanded=true]{border-color:rgba(${A},.6);color:#fff;background:rgba(${A},.10)}
#psv-ui .psv-bar{position:absolute;top:${SAFE_T};right:${SAFE_R};display:flex;gap:6px;align-items:center}
#psv-ui .psv-bar .psv-btn{min-height:32px}
#psv-ui .psv-chev{display:inline-block;width:5px;height:5px;margin:0 2px 2px 7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg)}
#psv-ui [aria-expanded=true] .psv-chev{transform:translateY(3px) rotate(225deg)}
#psv-ui .psv-panel{position:absolute;top:calc(${SAFE_T} + 42px);right:${SAFE_R};width:296px;box-sizing:border-box;max-height:calc(100% - ${SAFE_T} - ${SAFE_B} - 42px);overflow:auto;overscroll-behavior:contain;padding:2px 14px 12px;background:rgba(8,8,14,.80);border:1px solid rgba(255,255,255,.08);border-radius:12px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.18) transparent}
#psv-ui .psv-group+.psv-group{border-top:1px solid rgba(255,255,255,.06)}
#psv-ui .psv-h{margin:11px 0 6px;font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#a4a7bf}
#psv-ui .psv-row{margin:6px 0}
#psv-ui .psv-sliders{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
#psv-ui .psv-sliders>:only-child,#psv-ui .psv-sliders>:last-child:nth-child(odd){grid-column:1/-1}
#psv-ui .psv-panel.psv-more{-webkit-mask-image:linear-gradient(#000 calc(100% - 40px),transparent);mask-image:linear-gradient(#000 calc(100% - 40px),transparent)}
#psv-ui .psv-title{position:absolute;top:${SAFE_T};left:${SAFE_L};max-width:calc(100% - 300px);white-space:nowrap;overflow:hidden;margin:0;padding:8px 2px;font-size:12px;font-weight:600;letter-spacing:.12em;line-height:1.25;color:rgba(232,249,255,.62);pointer-events:none;text-shadow:0 0 8px rgba(0,0,0,.8)}
#psv-ui .psv-line{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:3px}
#psv-ui .psv-label{color:#c0c2d2}
#psv-ui .psv-val{color:#e8f9ff;font-variant-numeric:tabular-nums}
#psv-ui .psv-chips{display:flex;flex-wrap:wrap;gap:5px}
#psv-ui .psv-fam{flex-basis:100%;display:flex;align-items:center;gap:7px;margin:3px 0 0}
#psv-ui .psv-fam-name{font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.55}
#psv-ui .psv-qm{position:relative;flex:none;width:18px;height:18px;padding:0;border-radius:50%;font-size:11px;font-weight:600;line-height:16px;text-align:center;color:#a4a7bf;background:rgba(255,255,255,.03)}
#psv-ui .psv-qm::after{content:'';position:absolute;inset:-7px}
#psv-ui .psv-help.psv-info{left:auto;top:calc(${SAFE_T} + 42px);right:calc(${SAFE_R} + 306px);transform:none;width:min(400px,calc(100% - 336px));max-height:calc(100% - ${SAFE_T} - ${SAFE_B} - 42px)}
#psv-ui .psv-info .psv-note{margin:0 0 8px;color:#c4c6d6}
#psv-ui .psv-members{margin:6px 0 0;padding:0;list-style:none}
#psv-ui .psv-members li{margin:0 0 5px;color:#b0b2c4}
#psv-ui .psv-members b{font-weight:600;color:#e4e5ee}
#psv-ui .psv-chip{padding:5px 9px;background:rgba(255,255,255,.03)}
#psv-ui .psv-select{position:relative;display:block}
#psv-ui .psv-select select{-webkit-appearance:none;appearance:none;width:100%;padding:6px 26px 6px 9px;color:#e4e5ee;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.13);border-radius:7px;cursor:pointer}
#psv-ui .psv-select select:hover{border-color:rgba(${A},.5)}
#psv-ui .psv-select option{background:#111118;color:#e4e5ee}
#psv-ui .psv-select::after{content:'';position:absolute;right:11px;top:50%;width:5px;height:5px;border-right:1.5px solid #9a9db0;border-bottom:1.5px solid #9a9db0;transform:translateY(-75%) rotate(45deg);pointer-events:none}
#psv-ui .psv-range{-webkit-appearance:none;appearance:none;display:block;width:100%;height:18px;background:transparent;cursor:pointer;--p:50%}
#psv-ui .psv-range::-webkit-slider-runnable-track{height:2px;border-radius:1px;background:linear-gradient(90deg,rgba(${A},.85) var(--p),rgba(255,255,255,.16) var(--p))}
#psv-ui .psv-range::-moz-range-track{height:2px;border-radius:1px;background:linear-gradient(90deg,rgba(${A},.85) var(--p),rgba(255,255,255,.16) var(--p))}
#psv-ui .psv-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:12px;height:12px;margin-top:-5px;border:none;border-radius:50%;background:#eafcff;box-shadow:0 0 6px rgba(${A},.75)}
#psv-ui .psv-range::-moz-range-thumb{width:12px;height:12px;border:none;border-radius:50%;background:#eafcff;box-shadow:0 0 6px rgba(${A},.75)}
#psv-ui .psv-switch{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;padding:6px 9px;text-align:left}
#psv-ui .psv-track{position:relative;flex:none;width:28px;height:16px;border-radius:8px;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.18);box-sizing:border-box;transition:background-color .15s}
#psv-ui .psv-track::after{content:'';position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#9a9db0;transition:transform .15s,background-color .15s}
#psv-ui [aria-checked=true] .psv-track{background:rgba(${A},.30);border-color:rgba(${A},.7)}
#psv-ui [aria-checked=true] .psv-track::after{transform:translateX(12px);background:#eafcff;box-shadow:0 0 6px rgba(${A},.8)}
#psv-ui .psv-wide{display:block;width:100%;text-align:center}
#psv-ui .psv-pair{display:flex;gap:6px}
#psv-ui .psv-pair .psv-btn{flex:1}
#psv-ui .psv-status{margin:6px 0 0;font-size:12px;color:#b0b2c4}
#psv-ui .psv-status[data-state=on]{color:#a8f0cc}
#psv-ui .psv-status[data-state=denied],#psv-ui .psv-status[data-state=unavailable],#psv-ui .psv-status[data-state=error]{color:#ffb8a8}
#psv-ui .psv-note{margin:6px 0 0;font-size:12px;color:#a6a8bb}
#psv-ui>.psv-notice{position:absolute;left:50%;top:calc(${SAFE_T} + 46px);transform:translateX(-50%);box-sizing:border-box;max-width:min(560px,calc(100% - 24px));width:max-content;padding:8px 14px;border-radius:9px;background:rgba(8,8,14,.84);border:1px solid rgba(${A},.28);color:#e8f9ff;font-size:12.5px;text-align:center;opacity:0;transition:opacity .6s;pointer-events:none}
#psv-ui>.psv-notice.psv-on{opacity:1;transition-duration:.15s}
#psv-ui .psv-help{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);box-sizing:border-box;width:min(440px,calc(100% - 24px));max-height:calc(100% - 96px);overflow:auto;padding:14px 18px 16px;background:rgba(8,8,14,.92);border:1px solid rgba(255,255,255,.10);border-radius:12px}
#psv-ui .psv-help-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#psv-ui .psv-help h2{margin:0;font-size:13px;font-weight:600;color:#e8f9ff}
#psv-ui .psv-keys{display:grid;grid-template-columns:max-content 1fr;gap:5px 14px;margin:8px 0 0;align-items:baseline}
#psv-ui .psv-keys dt{margin:0;white-space:nowrap;color:#a9abbd}
#psv-ui .psv-keys dd{margin:0;color:#d8d9e4}
#psv-ui kbd{display:inline-block;min-width:1.1em;padding:1px 5px;font:inherit;font-size:11px;text-align:center;color:#e8f9ff;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.2);border-bottom-width:2px;border-radius:4px}
#psv-ui .psv-help .psv-h{margin-top:14px}
@media (max-width:600px){
#psv-ui .psv-panel{top:auto;left:${SAFE_L};right:${SAFE_R};bottom:${SAFE_B};width:auto;max-height:30vh;padding:0 12px 10px}
#psv-ui .psv-title{font-size:11px;letter-spacing:.06em}
#psv-ui .psv-help.psv-info{left:${SAFE_L};right:${SAFE_R};width:auto;max-height:calc(70vh - ${SAFE_T} - ${SAFE_B} - 52px)}
}
@media (max-width:479px){#psv-ui .psv-title{display:none}}
@media (hover:none) and (pointer:coarse){#psv-ui .psv-keysec{display:none}}
@media (prefers-reduced-motion:reduce){#psv-ui *,#psv-ui *::after{transition:none!important;animation:none!important}}
`;
