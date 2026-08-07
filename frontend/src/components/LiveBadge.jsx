export const LiveBadge = ({ lastUpdated, testid = "live-badge" }) => (
  <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5" data-testid={testid}>
    <span className="relative flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
    </span>
    <span className="label-xs !text-primary">
      Live{lastUpdated ? ` · ${lastUpdated.toLocaleTimeString()}` : ""}
    </span>
  </div>
);
