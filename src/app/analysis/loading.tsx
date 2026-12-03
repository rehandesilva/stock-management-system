export default function AnalysisLoading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="bg-slate-800 rounded-b-[28px] lg:rounded-3xl h-36" />
      <div className="px-4 lg:px-0 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl h-24 border border-slate-100" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl h-64 border border-slate-100" />
          <div className="bg-white rounded-2xl h-64 border border-slate-100" />
        </div>
      </div>
    </div>
  );
}
