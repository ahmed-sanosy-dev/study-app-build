'use client';

export default function RetryButton() {
  return (
    <button
      className="btn btn--primary btn--sm"
      type="button"
      onClick={() => {
        location.reload();
      }}
    >
      جرّب تاني
    </button>
  );
}
