export default function LoadingSkeleton({ rows = 4, className = '' }) {
  return (
    <div className={`skeleton-stack ${className}`} aria-label="Loading" role="status">
      {Array.from({ length: rows }, (_, index) => (
        <div className="skeleton-line" key={index} />
      ))}
    </div>
  );
}
