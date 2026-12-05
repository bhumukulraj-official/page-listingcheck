export default function ListingsLoading() {
  return (
    <main id="main-content" className="container app-main" aria-busy="true" role="status">
      <span className="sr-only">Loading listing checks...</span>
      <div className="page-header" aria-hidden="true">
        <div className="skeleton" style={{ height: 34, width: 220 }} />
        <div className="skeleton" style={{ height: 44, width: 160 }} />
      </div>
      <div className="skeleton" style={{ height: 46, width: "100%" }} aria-hidden="true" />
      <div className="card stack-md" aria-hidden="true">
        <div className="skeleton" style={{ height: 28, width: "100%" }} />
        <div className="skeleton" style={{ height: 28, width: "100%" }} />
        <div className="skeleton" style={{ height: 28, width: "92%" }} />
      </div>
    </main>
  );
}
