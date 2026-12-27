export const INK = "var(--text-primary)";
export const GREY = "var(--line-strong)";
export const ORANGE = "var(--orange)";

export const Sheet = ({ w, h, r = 10, ...rest }) => <rect width={w} height={h} rx={r} fill="var(--surface)" stroke={GREY} {...rest} />;
export const Bar = ({ w, h = 6, fill = GREY, ...rest }) => <rect width={w} height={h} rx={h / 2} fill={fill} {...rest} />;
export const Line = (props) => <path fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props} />;
export const Say = ({ soft, bold, ...rest }) => <text fontSize="12" fontWeight={bold ? 600 : 400} fill={soft ? "var(--grey-500)" : INK} {...rest} />;

/** A line that draws itself when the picture plays. */
export const Draw = ({ at = 0, ...rest }) => <Line pathLength="1" className="ws-draw" style={{ "--at": `${at}ms` }} {...rest} />;
