import type { ClockStyle } from "../../lib/clockStyle";

interface Props { style: ClockStyle; now: Date }

const stars = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 131 + 19) % 192 + 4, y: (i * i * 7 + 41 * i) % 178 + 11, r: .4 + i % 4 * .2,
}));
const angles = Array.from({length: 60}, (_,i) => i * 6);
const flower = Array.from({length: 360}, (_, i) => {
  const rad = Math.PI * i / 180;
  const r = 47 + 2.8 * Math.cos(rad * 12);
  return (50 + r * Math.cos(rad)).toFixed(2) + "% " + (50 + r * Math.sin(rad)).toFixed(2) + "%";
}).join(",");
export const petalMask = "polygon(" + flower + ")";

export function ClockArt({ style, now }: Props) {
  const color = style.accent;
  if (!style.artwork) return null;
  if (style.layout === "summit") return (
    <svg viewBox="0 0 420 230" preserveAspectRatio="none" className="clock-art">
      <g fill="#ffefdf">{stars.map(({x,y,r},i) => <circle key={i} cx={x*2.1} cy={y*.65} r={r*.86} opacity={.35+i%3*.23}/>)}</g>
      <circle cx="337" cy="142" r="52" fill={color} opacity=".11"/>
      <circle cx="337" cy="142" r="38" fill={color} />
      <path d="M0 105 27 119 48 109 118 150 139 142 175 155 223 134 248 145 298 124 355 158 420 114V230H0Z" fill="#573365" opacity=".53"/>
      <path d="M0 94 58 132 90 125 164 160 204 169 257 145 298 172 362 134 401 140 420 121V230H0Z" fill="#442753" opacity=".72"/>
      <path d="M0 118 67 157 93 150 147 181 202 175 256 193 311 175 371 150 420 162V230H0Z" fill="#34254b"/>
      <path d="M0 162Q60 170 150 211L215 206 306 194 420 158V230H0Z" fill="#191730"/>
      {Array.from({ length: 90 }, (_, i) => {
        const x = i * 4.8, h = 9 + (i*37 % 13) * (1 + Math.abs(220-x)/75);
        const y = 221 - Math.abs(210-x)*.24;
        return <path key={i} transform={`translate(${x} ${y}) scale(${h/40})`} d="M0-40 -5-24 -2-25 -7-14 -4-15 -9-4 -1-6 -1 0H1V-6L9-4 4-15 7-14 2-25 5-24Z" fill="#191730" />;
      })}
      <path d="M65 66q8 -1 12 4 2 -7 11 -9m-45 21q6 -1 9 2 4 -5 9 -5" fill="none" stroke="#291935" strokeWidth="2"/>
    </svg>
  );
  if (style.layout === "ribbon") return (
    <svg className="clock-art" viewBox="0 0 410 210" preserveAspectRatio="none" fill="none">
      {Array.from({length:56}, (_,i) => <path key={i}
        d={`M-12 ${10+i*2.3} C 87 ${-55+i*5.7} 295 ${340-i*4} 438 ${164+i*1.6}`}
        stroke={color} opacity={.1 + .68*(i/56)**2} strokeWidth=".95" />)}
      {Array.from({length:38}, (_,i) => <path key={i}
        d={`M${187+i*5} -18 Q${298+i*3} ${16+i*2} 432 ${115-i*1.4}`}
        stroke="#fdd8ff" opacity={.18+i*.009} strokeWidth="1.25" />)}
    </svg>
  );
  if (style.layout === "orbit") return (
    <svg viewBox="0 0 200 200" className="clock-art">
      {angles.map((a,i) => <path key={i} d={i%5 ? "M100 6v3":"M100 5v6"} stroke={color}
        strokeWidth={i%5 ? .7 : 1.6} opacity={i <= now.getSeconds() ? .96:.18} transform={`rotate(${a} 100 100)`} />)}
      {[(now.getHours()%12 + now.getMinutes()/60)/12,(now.getMinutes()+now.getSeconds()/60)/60].map((p,i) =>
        <g key={i} transform="rotate(-90 100 100)" fill="none" stroke={i ? style.digital.color : color} strokeWidth={i ? 2 : 6}>
          <circle cx="100" cy="100" r={83-i*9} opacity=".12"/>
          <circle cx="100" cy="100" r={83-i*9} pathLength="100" strokeDasharray={p*100+" 100"} strokeLinecap="round"/>
        </g>)}
    </svg>
  );
  if (style.layout === "lunar") return (
    <svg viewBox="0 0 200 200" className="clock-art" fill={color}>
      {stars.map(({x,y,r},i) => <circle key={i} cx={x} cy={y} r={r} opacity=".55"/>)}
      <circle cx="100" cy="100" r="95" stroke={color} fill="none" strokeWidth="1.5"/>
      <circle cx="100" cy="100" r="62" stroke={color} fill="none" strokeWidth=".6" opacity=".6"/>
      <path d="M102 49a16 16 0 1 0 13 22A17 17 0 0 1 102 49ZM112 46l1.5 6 6 1.5-6 1.5-1.5 6-1.5-6-6-1.5 6-1.5Z"/>
      <path d="m100 124 3 12 8 3-8 2-3 13-3-13-8-2 8-3Z"/>
    </svg>
  );
  if (style.layout === "petal") return (
    <svg viewBox="0 0 200 200" className="clock-art">
      {angles.filter((_,i)=>i%5===0).map(a => <ellipse key={a} cx="100" cy="54" rx="12" ry="38"
        transform={`rotate(${a} 100 100)`} fill={color} opacity=".44"/>)}
    </svg>
  );
  return null;
}

const roman = ["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"];

export function AnalogFace({ style, now }: Props) {
  const a = style.analog;
  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds/60;
  const hours = now.getHours()%12 + minutes/60;
  const petal = style.layout === "petal", studio = style.layout === "studio", lunar = style.layout === "lunar";
  const bold = studio || petal;
  const labels = a.face === "roman" || a.face === "numerals";
  return <svg viewBox="0 0 200 200" className="clock-art">
    {a.faceColor && <circle cx="100" cy="100" r="94" fill={a.faceColor}/>}
    {a.face !== "minimal" && angles.map((angle,i) => {
      const hour = i%5 === 0;
      if (petal && hour && !labels) return <circle key={i} cx="100" cy="24" r={i%15 ? 2.6 : 4} fill={a.tickColor} transform={`rotate(${angle} 100 100)`} />;
      if (petal || (!studio && !lunar && (!hour || labels))) return null;
      return <path key={i} d={hour ? "M100 10V18":"M100 10V14"} transform={`rotate(${angle} 100 100)`}
        stroke={a.tickColor} strokeWidth={hour ? (bold ? 2.7:1.6) : 1} opacity={hour ? 1 : .65} strokeLinecap="round"/>;
    })}
    {labels && roman.map((text,i) => {
      if (studio && a.face === "numerals" && i%3 !== 0) return null;
      const rad = i * Math.PI / 6, radius = studio ? 63 : 73;
      return <text key={i} x={100 + radius*Math.sin(rad)} y={100 - radius*Math.cos(rad)}
        textAnchor="middle" dominantBaseline="central" fill={a.tickColor}
        fontFamily={a.face === "roman" ? "Fraunces Variable,serif" : "Space Grotesk Variable,sans-serif"}
        fontSize={studio ? 25 : lunar ? 13 : 16} fontWeight={studio ? 700 : 400}>{a.face === "roman" ? text : i || 12}</text>;
    })}
    {studio && style.artwork && <circle cx="100" cy="66" r="4.3" fill={style.accent}/>}
    <g strokeLinecap="round">
      <path d="M100 104V57" stroke={a.handHour} strokeWidth={bold?9:5} transform={`rotate(${hours*30} 100 100)`}/>
      <path d="M100 104V31" stroke={a.handMinute} strokeWidth={bold?6:3} transform={`rotate(${minutes*6} 100 100)`}/>
      {a.showSecondHand && <g transform={`rotate(${seconds*6} 100 100)`}>
        <path d="M100 118V24" stroke={a.handSecond} strokeWidth="1.8"/>
        {bold && <circle cx="100" cy="24" r="4" fill={a.handSecond}/>}
      </g>}
    </g>
    <circle cx="100" cy="100" r={bold?5:3} fill={a.showSecondHand ? a.handSecond : style.accent}/>
  </svg>;
}
