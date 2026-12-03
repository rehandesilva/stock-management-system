export default function Loading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="bg-slate-800 rounded-b-[28px] lg:rounded-3xl h-36" />
      <div className="px-4 lg:px-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl p-4 h-36 border border-slate-100" />
        ))}
      </div>
    </div>
  );
}
