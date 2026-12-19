export function DrivingSchoolIllustration() {
  return (
    <svg
      viewBox="0 0 360 170"
      fill="none"
      className="h-auto w-full max-w-[260px]"
      aria-hidden="true"
    >
      {/* Asphalt Practice Circle */}
      <ellipse cx="180" cy="126" rx="156" ry="30" fill="#2A2D32" />
      <ellipse
        cx="180"
        cy="126"
        rx="128"
        ry="20"
        stroke="#F2B705"
        strokeWidth="2"
        strokeDasharray="8 6"
      />

      {/* L-Plate Red & White Striped Training Poles */}
      <rect x="44" y="46" width="5" height="68" rx="2.5" fill="#FFFFFF" />
      <rect x="44" y="46" width="5" height="16" rx="2" fill="#D32F2F" />
      <rect x="44" y="76" width="5" height="16" fill="#D32F2F" />
      <ellipse cx="46.5" cy="115" rx="9" ry="3.5" fill="#D32F2F" />

      <rect x="308" y="40" width="5" height="72" rx="2.5" fill="#FFFFFF" />
      <rect x="308" y="40" width="5" height="16" rx="2" fill="#D32F2F" />
      <rect x="308" y="70" width="5" height="16" fill="#D32F2F" />
      <ellipse cx="310.5" cy="113" rx="9" ry="3.5" fill="#D32F2F" />

      {/* Traffic Cones */}
      <path d="M72 122L80 92H86L94 122H72Z" fill="#F2B705" />
      <path d="M77 108H89L90.5 113H75.5L77 108Z" fill="#FFFFFF" />
      <rect x="70" y="122" width="26" height="4" rx="2" fill="#2A2D32" />

      <path d="M266 122L273 94H279L286 122H266Z" fill="#F2B705" />
      <path d="M270.5 108H281.5L283 113H269L270.5 108Z" fill="#FFFFFF" />
      <rect x="264" y="122" width="24" height="4" rx="2" fill="#2A2D32" />

      {/* White Training Car */}
      <path
        d="M105 106C105 94 114 86 126 84L146 62C152 56 160 54 170 54H212C222 54 230 58 236 66L252 84C263 86 270 94 270 106V112C270 116 266 120 262 120H113C109 120 105 116 105 112V106Z"
        fill="#FFFFFF"
        stroke="#2A2D32"
        strokeWidth="2.2"
      />
      {/* Windows */}
      <path
        d="M152 64H182V84H136L152 64Z"
        fill="#F4F4F1"
        stroke="#2A2D32"
        strokeWidth="1.5"
      />
      <path
        d="M190 64H214L228 84H190V64Z"
        fill="#F4F4F1"
        stroke="#2A2D32"
        strokeWidth="1.5"
      />
      {/* Roof L-Plate Sign */}
      <rect
        x="176"
        y="38"
        width="24"
        height="16"
        rx="3"
        fill="#FFFFFF"
        stroke="#D32F2F"
        strokeWidth="2"
      />
      <path
        d="M185 42V50H192"
        stroke="#D32F2F"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Wheels */}
      <circle
        cx="142"
        cy="120"
        r="14"
        fill="#2A2D32"
        stroke="#FFFFFF"
        strokeWidth="2.5"
      />
      <circle cx="142" cy="120" r="5.5" fill="#F2B705" />
      <circle
        cx="234"
        cy="120"
        r="14"
        fill="#2A2D32"
        stroke="#FFFFFF"
        strokeWidth="2.5"
      />
      <circle cx="234" cy="120" r="5.5" fill="#F2B705" />
    </svg>
  )
}
