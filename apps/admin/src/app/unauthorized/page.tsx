import Link from 'next/link';

export default function UnauthorizedPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Access denied</h1>
      <p className="text-sm text-neutral-600">
        Your account does not have permission to view this page.
      </p>
      <div className="flex gap-3">
        <Link href="/login" className="rounded border px-4 py-2 text-sm">
          Sign in with another account
        </Link>
        <Link href="/" className="rounded bg-black px-4 py-2 text-sm text-white">
          Go home
        </Link>
      </div>
    </main>
  );
}