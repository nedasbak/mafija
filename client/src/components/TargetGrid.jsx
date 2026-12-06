import Avatar from './Avatar.jsx';

// Žaidėjų pasirinkimo tinklelis (naktiniams veiksmams, siūlymams, balsavimui)
export default function TargetGrid({ players, selectedId, onSelect, disabled = false, badges = {} }) {
  return (
    <div className="target-grid" role="listbox">
      {players.map((p) => (
        <button
          key={p.id}
          role="option"
          aria-selected={selectedId === p.id}
          className={`target ${selectedId === p.id ? 'selected' : ''}`}
          disabled={disabled}
          onClick={() => onSelect(p.id)}
        >
          <Avatar player={p} size={48} />
          <span className="target-name">{p.name}</span>
          {badges[p.id] && <span className="target-badge">{badges[p.id]}</span>}
        </button>
      ))}
    </div>
  );
}
