export default function LoadingPanel({ label }: { label: string }) {
  return <div className="panel-loading" role="status">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true"><i/><i/><i/></div>
  </div>;
}
