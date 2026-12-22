/**
 * A tennis court plan in fine lines, drawn to real proportions (23.77 m × 10.97 m doubles court).
 * `upright` turns it for narrow screens. The lines draw in once when the page opens.
 */
export default function Court({ upright = false, className = '' }) {
  const m = 40
  const L = 23.77 * m, W = 10.97 * m, S = 8.23 * m, SV = 6.4 * m
  const pad = 24
  const w = L + pad * 2, h = W + pad * 2
  const x0 = pad, y0 = pad, cx = x0 + L / 2, cy = y0 + W / 2
  const lines = [
    [x0, y0, x0 + L, y0], [x0, y0 + W, x0 + L, y0 + W], [x0, y0, x0, y0 + W], [x0 + L, y0, x0 + L, y0 + W],
    [x0, cy - S / 2, x0 + L, cy - S / 2], [x0, cy + S / 2, x0 + L, cy + S / 2],
    [cx - SV, cy - S / 2, cx - SV, cy + S / 2], [cx + SV, cy - S / 2, cx + SV, cy + S / 2],
    [cx - SV, cy, cx + SV, cy],
    [x0, cy, x0 + 0.1 * m * 3, cy], [x0 + L - 0.1 * m * 3, cy, x0 + L, cy],
  ]
  const body = <g fill="none" strokeLinecap="square">
    {lines.map(([a, b, c, d], i) => <path key={i} className="CourtLine" pathLength="1" style={{ '--i': i }} d={`M${a} ${b}L${c} ${d}`} />)}
    <path className="CourtNet" pathLength="1" d={`M${cx} ${y0 - 14}L${cx} ${y0 + W + 14}`} />
    <circle className="CourtPost" cx={cx} cy={y0 - 14} r="3.5" /><circle className="CourtPost" cx={cx} cy={y0 + W + 14} r="3.5" />
  </g>
  return upright
    ? <svg className={`Court ${className}`} viewBox={`0 0 ${h} ${w}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform={`translate(${h} 0) rotate(90)`}>{body}</g></svg>
    : <svg className={`Court ${className}`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">{body}</svg>
}
