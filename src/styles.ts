// The prototype's editorial visual language, kept as shared constants. Inline
// styles were deliberately retained from the artifact so the rendered result is
// pixel-identical; this module centralises the palette and the injected CSS.

export const ink = "#17233B";
export const paper = "#F6F5F0";
export const rule = "#DAD6CA";
export const gold = "#B0893B";

export const GLOBAL_CSS = `
  .cc-serif { font-family: Georgia, 'Times New Roman', serif; }
  .cc-mono { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; }
  .cc-input { width: 100%; box-sizing: border-box; background: #FFFFFF; border: 1px solid ${rule}; border-radius: 2px; padding: 12px 14px; font-size: 14px; color: ${ink}; outline: none; transition: border-color .15s; font-family: inherit; }
  .cc-input:focus { border-color: ${gold}; box-shadow: 0 0 0 3px rgba(176,137,59,.15); }
  .cc-tab { padding: 9px 18px; font-size: 13px; letter-spacing: .04em; border: 1px solid ${rule}; background: transparent; color: ${ink}; cursor: pointer; border-radius: 2px; }
  .cc-tab.active { background: ${ink}; color: ${paper}; border-color: ${ink}; }
  .cc-run { background: ${ink}; color: ${paper}; border: none; border-radius: 2px; padding: 13px 28px; font-size: 14px; letter-spacing: .05em; cursor: pointer; }
  .cc-run:disabled { opacity: .4; cursor: not-allowed; }
  .cc-run:not(:disabled):hover { background: #22304E; }
  .cc-ghost { background: transparent; border: 1px solid ${rule}; border-radius: 2px; padding: 6px 12px; font-size: 12px; cursor: pointer; color: ${ink}; }
  .cc-ghost:hover { border-color: ${gold}; }
  .cc-stamp { display: inline-block; border: 2px solid currentColor; border-radius: 2px; padding: 2px 10px; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; transform: rotate(-2deg); }
  @media (prefers-reduced-motion: reduce) { .cc-pulse, .cc-skeleton { animation: none !important; } }
  @keyframes ccpulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }
  .cc-pulse { animation: ccpulse 1.4s ease-in-out infinite; }
  @keyframes ccshimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .cc-skeleton { background: linear-gradient(90deg, #EEEBE3 25%, #F6F4EE 37%, #EEEBE3 63%); background-size: 800px 100%; animation: ccshimmer 1.4s linear infinite; border-radius: 2px; }
  body { margin: 0; }
`;

export const labelStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: ".06em",
  textTransform: "uppercase",
  display: "block",
  marginBottom: 6,
};
