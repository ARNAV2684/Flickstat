import { ProfileAvatar } from "./avatar";

/** Who is signed in, tinted in their league's colour, beside their club's crest. */
export function ProfileHeader({
  name,
  username,
  email,
  avatarUrl,
  leagueName,
  club,
}: {
  name: string;
  username: string | null;
  email: string | null;
  avatarUrl: string | null;
  leagueName: string | null;
  club: { name: string; badgeUrl: string | null } | null;
}) {
  const follows = [club?.name, leagueName].filter(Boolean).join(", ");

  return (
    <header className="flex items-center gap-4 rounded-[var(--radius-card)] border border-[var(--league-hairline)] bg-[var(--league-wash-lg)] p-5 sm:gap-6 sm:p-7">
      <ProfileAvatar
        avatarUrl={avatarUrl}
        name={name}
        size={72}
        className="ring-2 ring-league-primary ring-offset-2 ring-offset-bg-primary"
      />
      <div className="min-w-0 flex-1">
        <h1 className="line-clamp-2 text-h1 text-text-primary wrap-anywhere">{name}</h1>
        <p className="mt-1 truncate text-body-medium text-text-primary/70">
          {username ? `@${username}` : email}
        </p>
        {follows ? (
          <p className="text-body-medium text-text-primary/70">
            Follows {follows}
          </p>
        ) : null}
      </div>
      {club?.badgeUrl ? (
        // Not on a phone: the name needs the room, and the club card with the
        // same crest is right underneath.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={club.badgeUrl}
          alt=""
          className="hidden size-24 shrink-0 object-contain sm:block"
        />
      ) : null}
    </header>
  );
}
