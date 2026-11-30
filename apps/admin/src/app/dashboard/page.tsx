/**
 * Dashboard overview — placeholder.
 *
 * The old overview read the deleted `overview`/`gates`/`news` queries. This
 * shell marks where the new console home lands once queries are rebuilt
 * against `supabase/migrations/0001_init.sql`.
 */
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="display text-3xl text-slate-900">Overview</h1>
        <p className="mt-1 text-sm text-slate-500">
          The operations console is being rebuilt against the new database
          design.
        </p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-8">
        <p className="text-sm leading-6 text-slate-500">
          Fixtures, seating, gates, orders and staff screens return here one by
          one. Until then this page is the console&apos;s shell: sign-in, session
          handling and navigation are live.
        </p>
      </div>
    </div>
  );
}