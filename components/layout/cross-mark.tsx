import { useId } from "react";

/**
 * Mezmur's mark: a simple Latin cross with rounded ends (crossbar at one third).
 * `variant="gold"` is the projector logo screen; the default uses `currentColor`.
 */
export function CrossMark({
  className,
  variant = "plain",
  title,
}: {
  className?: string;
  variant?: "plain" | "gold";
  title?: string;
}) {
  const gradientId = useId();
  const fill = variant === "gold" ? `url(#${gradientId})` : "currentColor";
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      data-testid="cross-mark"
    >
      {title ? <title>{title}</title> : null}
      {variant === "gold" ? (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3cf" />
            <stop offset="45%" stopColor="#e9c46a" />
            <stop offset="100%" stopColor="#b8862f" />
          </linearGradient>
        </defs>
      ) : null}
      <rect x="10.6" y="2" width="2.8" height="20" rx="1.4" fill={fill} />
      <rect x="5" y="7" width="14" height="2.8" rx="1.4" fill={fill} />
    </svg>
  );
}
