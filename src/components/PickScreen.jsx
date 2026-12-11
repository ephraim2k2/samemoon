export function PickScreen({ found, onPick, onBack }) {
  return (
    <section id="pick" className="card">
      <h2>Which one are you?</h2>
      <p className="dim">This game already has two players. Pick your name to continue.</p>
      <div className="row">
        <button type="button" onClick={() => onPick('a')}>
          {found.a.name}
        </button>
        <button type="button" onClick={() => onPick('b')}>
          {found.b.name}
        </button>
      </div>
      <button type="button" className="link" onClick={onBack}>
        Back
      </button>
    </section>
  );
}
