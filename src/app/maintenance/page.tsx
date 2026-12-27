import { Wrench } from "lucide-react";

export default function MaintenancePage() {
  return (
    <div className="min-h-svh w-full flex items-center justify-center bg-ds-surface-sunken p-ds-space-300">
      <div className="max-w-md w-full rounded-ds-border-radius-300 border border-ds-border bg-ds-surface p-ds-space-400 text-center shadow-[var(--token--ds-shadow-overlay)] space-y-ds-space-150">
        <div className="h-12 w-12 mx-auto rounded-ds-border-radius-circle bg-ds-background-warning flex items-center justify-center">
          <Wrench className="h-6 w-6 text-ds-icon-warning" />
        </div>
        <h1 className="text-ds-font-heading-medium text-ds-text">Scheduled Maintenance</h1>
        <p className="text-[14px] text-ds-text-subtle">
          OCLP AMC Tracker is temporarily offline for planned database maintenance or upgrades. Please check back in a few
          minutes.
        </p>
      </div>
    </div>
  );
}
