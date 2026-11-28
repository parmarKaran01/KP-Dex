import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);

  return (
    <div className="counter">
      <h2>Counter</h2>
      <p className="counter-value">{count}</p>
      <div className="counter-controls">
        <button
          className="counter-button"
          onClick={() => setCount((c) => c - 1)}
          aria-label="Decrement counter"
        >
          −
        </button>
        <button
          className="counter-button counter-button--primary"
          onClick={() => setCount((c) => c + 1)}
          aria-label="Increment counter"
        >
          +
        </button>
        <button
          className="counter-button counter-button--ghost"
          onClick={() => setCount(0)}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

export default Counter;
