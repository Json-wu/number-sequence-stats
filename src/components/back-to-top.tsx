"use client";

export function BackToTop() {
  return (
    <button
      type="button"
      aria-label="回到顶部"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="fixed right-4 bottom-5 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-card text-muted shadow-sm transition hover:text-ink sm:right-6"
    >
      <svg
        viewBox="0 0 20 20"
        className="h-4 w-4"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 16V4" />
        <path d="M4.5 9.5 10 4l5.5 5.5" />
      </svg>
    </button>
  );
}
