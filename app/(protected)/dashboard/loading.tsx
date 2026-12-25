/** Ten bands that nobody is printed on yet. Also shown while the pages below load, so it says nothing about which list. */
export default function DashboardLoading() {
  return (
    <div role="status" aria-label="Loading" aria-busy="true" className="dash">
      <noscript><p className="px-(--gutter) py-6 text-xl">Turn on JavaScript to see your lists here.</p></noscript>
      <div className="dash-bar" />
      <div className="dash-head"><div className="loading-title" /></div>
      <div className="empty-lanes"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden><path d={Array.from({ length: 10 }, (_, i) => `M0 ${100 * i}H1000V${100 * i + 94}H0Z`).join("")} /></svg></div>
    </div>
  );
}
