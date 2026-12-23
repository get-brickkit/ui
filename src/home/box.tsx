/** Holds the place of a component until there is one to show here. */
export function Box({ number }: { number: number }) {
  return (
    <div className="box" data-box={number}>
      <span>Box {number}</span>
    </div>
  );
}
