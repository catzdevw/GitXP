export function Track({ value, big = false }: { value: number; big?: boolean }) {
  return (
    <span className={big ? "dTrack" : "dLine"}>
      <i style={{ width: `${value}%` }} />
    </span>
  );
}
