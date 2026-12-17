import s from "./plaza.module.css";

const cut = "M22 3 H368 a15 15 0 0 0 30 0 H464 Q484 3 484 23 V198 Q484 218 464 218 H398 a15 15 0 0 0 -30 0 H22 Q2 218 2 198 V23 Q2 3 22 3Z";

export default function Pass({ demo = false }: { demo?: boolean }) {
  return <div className={s.art} aria-hidden="true">
    <div className={s.ring} /><div className={s.ring} />
    <div className={s.ticket}>
      <svg viewBox="0 0 490 230" fill="none">
        <defs>
          <linearGradient id="edge" x1="0" y1="0" x2="1" y2=".12">
            {["#5274cc","#ecffff","#3174cd","#fac9ff","#9484e9","#84aafa","#3889dd","#ecffff","#697bc3"].map((c,i)=><stop key={i} offset={i/8} stopColor={c}/>)}
          </linearGradient>
          <linearGradient id="foil" x1=".07" y1=".91" x2=".95" y2=".28">
            {["#79abff","#bce7ff","#fefaff","#d9c2ff","#c6bafd","#d3edff","#acffe7","#f5fde0","#f1d4ff","#8cbbff"].map((c,i)=><stop key={i} offset={i/9} stopColor={c}/>)}
          </linearGradient>
          <linearGradient id="chrome" x1=".1" y1="0" x2=".22" y2="1">
            <stop stopColor="#1c368e"/><stop offset=".46" stopColor="#334fb6"/><stop offset=".6" stopColor="#0e1d69"/><stop offset="1" stopColor="#354ea8"/>
          </linearGradient>
          <pattern id="lines" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M0 0H4" stroke="#fff" strokeOpacity=".38" />
          </pattern>
          <clipPath id="pass-clip"><path d={cut}/></clipPath>
        </defs>
        <path d={cut} transform="translate(2 7)" fill="url(#edge)" stroke="#548bea" />
        <path d={cut} transform="translate(1 4)" fill="url(#edge)" stroke="white"/>
        <path d={cut} fill="url(#foil)" stroke="white" strokeWidth="4"/>
        <g clipPath="url(#pass-clip)">
          <path d="M383 0H490V225H383Z" fill="#fff" opacity=".32" />
          <rect width="490" height="220" fill="url(#lines)" />
          {Array.from({length:25},(_,i)=><ellipse key={i} cx="281" cy="109" rx={62+3*i} ry={51+i*1.6} stroke="white" strokeWidth=".9" opacity=".75" transform={`rotate(${-53+i*4} 281 109)`}/>)}
          <path d="M383 28V192" stroke="#4862b3" strokeDasharray="4 5"/>
          <g fill="url(#chrome)" fontFamily="var(--font-anton), Impact, sans-serif">
            <text x="25" y="114" fontSize="78" letterSpacing="-2">{demo ? "DEMO" : "ON AIR"}</text>
            <text x="25" y="191" fontSize="86" letterSpacing="-2">{demo ? "DAY" : "PASS"}</text>
          </g>
          <g fontWeight="800" fill="#243e94">
            <text x="28" y="34" fontSize="13" letterSpacing="2.5">ON AIR PLANET</text>
            <text x="320" y="34" fontSize="14" letterSpacing="1">{demo ? "2027" : "OAP"}</text>
            <text x="356" textAnchor="end" y="196" fontSize="12" letterSpacing="2">{demo ? "ADMIT ONE" : "STARTUP"}</text>
            <text transform="translate(467 184) rotate(-90)" fontSize="11" letterSpacing="3">{demo ? "OAP  2027  0114" : "ONAIR PLANET"}</text>
          </g>
          {Array.from({length:58},(_,i)=><path key={i} d={`M406 ${27+i*2.9}h43`} stroke="#1b3380" strokeWidth={.6+(i*23%7)*.28}/>)}
        </g>
        <path d={cut} stroke="white" strokeWidth="2"/>
        <image href="/orbit/planet.webp" x="222" y="49" width="122" height="122" />
        <g transform="rotate(-19 283 110)">
          <path d="M225 96 C153 109 176 132 283 132 S413 109 341 96" stroke="#599fef" strokeWidth="6"/>
          <path d="M225 96 C153 109 176 132 283 132 S413 109 341 96" stroke="white" strokeWidth="3"/>
          <circle cx="235" cy="130" r="5" fill="white"/>
        </g>
      </svg>
    </div>
    <i/><i/><i/><b/><b/>
  </div>;
}
