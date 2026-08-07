// The official Evolut mark (white E on a black rounded square), served from
// public/. Reuses the .kf-logo sizing from the design system.
export default function Logo({ className = "kf-logo" }: { className?: string }) {
  return <img className={className} src="/evolut-logo-black.png" alt="Evolut" />;
}
