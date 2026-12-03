import { OnboardTenantForm } from './onboard-tenant-form';

export default function PlatformTenantsPage() {
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Onboard New Club</h1>
        <p className="text-sm text-neutral-600">
          Creates the tenant, seeds the CLUB_OWNER role, and invites the initial owner.
        </p>
      </div>
      <OnboardTenantForm />
    </main>
  );
}