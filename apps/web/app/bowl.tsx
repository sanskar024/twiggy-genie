export default function Bowl({ seed }: { seed: number }) {
  const colors = ["#bc4818", "#ec9f2c", "#548244", "#b53618"];
  return (
    <svg
      viewBox="0 0 220 130"
      role="img"
      aria-label="Illustrative dish"
      style={{ background: ["#ecd6ae", "#dce5c4", "#f6c5a5"][seed % 3] }}
    >
      <path
        d="M-20 124L90 -20M0 140L110 -4M157 160L250 26"
        stroke="#fff"
        opacity=".36"
        strokeWidth="9"
      />
      <ellipse cx="116" cy="79" rx="80" ry="62" fill="#502907" opacity=".18" />
      <ellipse
        cx="110"
        cy="67"
        rx="79"
        ry="60"
        fill="#fff7e6"
        stroke="#fff"
        strokeWidth="4"
      />
      <ellipse
        cx="110"
        cy="67"
        rx="68"
        ry="51"
        fill={colors[seed % 4]}
        stroke="#7f3518"
        strokeWidth="3"
      />
      {Array.from({ length: 113 }, (_, i) => {
        let r = Math.sqrt(i / 114) * 58,
          a = i * 2.4 + seed,
          x = 110 + r * Math.cos(a),
          y = 67 + r * 0.73 * Math.sin(a);
        return (
          <g
            key={i}
            transform={"translate(" + x + " " + y + ") rotate(" + i * 137 + ")"}
          >
            {i % 7 === 0 ? (
              <rect
                x="-8"
                y="-7"
                width="17"
                height="15"
                rx="4"
                fill="#ffc669"
                stroke="#993808"
                strokeWidth="2"
              />
            ) : (
              <ellipse
                rx={i % 5 ? 5 : 9}
                ry={i % 5 ? 1.7 : 4}
                fill={i % 5 ? (i % 3 ? "#ffe1a1" : "#e8711f") : "#285e29"}
              />
            )}
          </g>
        );
      })}
      <path
        d="M73 63 Q105 28 141 62 T96 87"
        stroke="#fff0cc"
        fill="none"
        strokeWidth="3"
        opacity=".8"
      />
      <g transform="translate(165 32)">
        <circle r="18" fill="#fff7c7" stroke="#548244" strokeWidth="3" />
        {[0, 60, 120, 180, 240, 300].map((i) => (
          <path
            key={i}
            transform={"rotate(" + i + ")"}
            d="M2 1L14 2Q15 9 9 12Z"
            fill="#c4ce48"
          />
        ))}
      </g>
    </svg>
  );
}
