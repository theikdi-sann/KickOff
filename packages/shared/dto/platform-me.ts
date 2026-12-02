import type { PlatformPermission, PlatformRole } from '../src/roles';

export interface PlatformMeResponse {
  staffId: string;
  profileId: string;
  email: string;
  fullName: string | null;
  role: PlatformRole;
  permissions: PlatformPermission[];
}