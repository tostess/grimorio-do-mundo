import styles from './RitualMark.module.css';

// "R" dentro de um pentagrama: magia que pode ser conjurada como ritual. Vai na frente do nome.
export function RitualMark() {
  return (
    <svg className={styles.mark} viewBox="0 0 24 24" role="img" aria-label="Ritual">
      <title>Pode ser conjurada como ritual (sem gastar espaço, +10 minutos)</title>
      <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeWidth="1.1" />
      <polygon points="12,1.5 18.17,20.49 2.01,8.76 21.99,8.76 5.83,20.49" fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinejoin="round" />
      <text x="12" y="15.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor" fontFamily="Georgia, serif">R</text>
    </svg>
  );
}

// Nome da magia com a marca de ritual na frente (só se for ritual)
export function SpellName({ name, ritual }: { name: string; ritual: boolean }) {
  return <>{ritual && <RitualMark />}{name}</>;
}
