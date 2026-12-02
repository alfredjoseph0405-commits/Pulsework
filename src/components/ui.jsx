export function Button({
  children,
  className = "",
  variant = "primary",
  as: Component = "button",
  ...props
}) {
  return (
    <Component
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        variant === "secondary"
          ? "border border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800"
          : variant === "ghost"
            ? "text-slate-300 hover:bg-slate-800 hover:text-white"
            : variant === "danger"
              ? "border border-rose-900/70 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70"
              : "bg-teal-300 text-slate-950 hover:bg-teal-200"
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

export function Card({ children, className = "", ...props }) {
  return (
    <section
      className={`rounded-2xl border border-slate-800 bg-slate-900/70 shadow-xl shadow-black/10 ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}

export function Input({ className = "", ...props }) {
  return (
    <input
      className={`w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-teal-300 focus:ring-2 focus:ring-teal-300/15 ${className}`}
      {...props}
    />
  );
}

export function Label({ children, className = "", ...props }) {
  return (
    <label
      className={`mb-2 block text-sm font-medium text-slate-200 ${className}`}
      {...props}
    >
      {children}
    </label>
  );
}
