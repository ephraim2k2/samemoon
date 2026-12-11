export function HeartsOverlay({ hearts }) {
  return (
    <>
      {hearts.map((h) => (
        <div
          key={h.id}
          className="heart"
          style={{ left: `${h.left}vw`, animationDelay: `${h.delay}s` }}
          aria-hidden="true"
        >
          ♥
        </div>
      ))}
    </>
  );
}
