export default function RootLoading() {
  return (
    <main id="main-content" className="container app-main" aria-busy="true" role="status">
      <span className="sr-only">Loading ListingCheck workspace...</span>
      <div className="skeleton" style={{ height: 32, width: "40%" }} aria-hidden="true" />
      <div className="card stack-md" aria-hidden="true">
        <div className="skeleton" style={{ height: 22, width: "60%" }} />
        <div className="skeleton" style={{ height: 22, width: "85%" }} />
        <div className="skeleton" style={{ height: 22, width: "50%" }} />
      </div>
    </main>
  );
}
