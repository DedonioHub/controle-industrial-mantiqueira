import {useId} from 'react'
export default function BrandLogo({ compact = false }: { compact?: boolean }) {
  const gold = useId()
  return (
    <svg className={compact ? 'brand-logo compact' : 'brand-logo'} viewBox="0 0 520 270" role="img" aria-label="Mantiqueira Pet">
      <defs>
        <linearGradient id={gold} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#f6d36c" />
          <stop offset="52%" stopColor="#d7aa37" />
          <stop offset="100%" stopColor="#a8791b" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={"url(#"+gold+")"} strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="4.5" d="M18 142 L58 118 L84 119 L114 94 L142 100 L170 75 L194 82 L222 44 L245 38 L270 4 L291 23 L311 21 L337 49 L357 47 L382 72 L407 76 L438 105 L494 143" />
        <path strokeWidth="3.5" d="M52 140 L132 112 L184 86 L222 67 L270 4 L289 61 L316 80 L349 91 L390 119 L462 145" />
        <path strokeWidth="3" d="M96 141 L169 116 L213 91 L260 51 L284 79 L306 105 L350 124 L386 144" />
        <path strokeWidth="2.3" d="M145 144 L210 119 L250 89 L271 60 L287 102 L326 141" />
        <path strokeWidth="2" d="M190 140 L236 117 L269 91 L287 124 L311 147" />
        <path strokeWidth="1.8" d="M285 27 L307 54 L323 68 L341 80 L361 91 L383 104 L407 114" />
        <path strokeWidth="1.6" d="M272 28 L250 60 L228 83 L205 99 L184 112" />
      </g>
      <text x="260" y="210" textAnchor="middle" textLength="475" lengthAdjust="spacingAndGlyphs" fill={"url(#"+gold+")"} fontFamily="Georgia, 'Times New Roman', serif" fontSize="67" letterSpacing="1">MANTIQUEIRA</text>
      <path d="M24 231 H356 M426 231 H500" fill="none" stroke={"url(#"+gold+")"} strokeWidth="1.7" />
      <text x="396" y="262" textAnchor="middle" fill={"url(#"+gold+")"} fontFamily="'Brush Script MT', 'Segoe Script', cursive" fontStyle="italic" fontSize="53">Pet</text>
    </svg>
  )
}

