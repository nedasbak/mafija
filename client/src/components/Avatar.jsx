export default function Avatar({ player, size = 44, dead = false }) {
  const initial = (player.name || '?').trim().charAt(0).toUpperCase();
  return (
    <span
      className={`avatar ${dead ? 'avatar-dead' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.45, background: player.color }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
