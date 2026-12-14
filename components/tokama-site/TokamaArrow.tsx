export function TokamaArrow({ direction = "up-right" }: { direction?: "up-right" | "down" | "right" | "left" }) {
  const paths = { "up-right": "M6 18 18 6M6 6h12v12", down: "M12 3v18m-6-6 6 6 6-6", right: "M3 12h18m-6-6 6 6-6 6", left: "M21 12H3m6-6-6 6 6 6" };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}><path d={paths[direction]} /></svg>;
}
