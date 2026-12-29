import Link from "next/link";

export default function NotFound() {
  return (
    <div className="m-auto max-w-lg space-y-3 p-8 text-center">
      <h1 className="text-xl font-semibold">Page unavailable</h1>
      <p className="text-sm text-muted-foreground">
        The item may have been removed or your access may have changed.
      </p>
      <Link href="/boards" className="text-sm underline underline-offset-4">
        Back to boards
      </Link>
    </div>
  );
}
