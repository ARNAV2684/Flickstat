import Image from "next/image";

/**
 * Round profile avatar — the Google photo when present, otherwise a coloured
 * initial. Shared by the header account nav and the profile page so both stay
 * visually consistent. `className` is for ring/hover styling on the outer circle.
 */
export function ProfileAvatar({
  avatarUrl,
  name,
  size = 36,
  className = "",
}: {
  avatarUrl: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "U";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt=""
          width={size}
          height={size}
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center bg-orange-100 dark:bg-orange-500/15 text-label-medium text-orange-500"
          style={{ fontSize: Math.round(size * 0.42) }}
        >
          {initial}
        </span>
      )}
    </span>
  );
}
