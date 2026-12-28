# Training & Maintenance Checklist

## Role-Based Training Checklist
- [ ] **Company / Facility Manager:** Sign in, switch light/dark mode, review Site Dashboard, Compare Matrix (`559` listed vs `547` deduplicated), resolve open data quality flags, publish a register version, approve a priced chargeable work order, generate compliance dates, and export Excel reports.
- [ ] **APEX Supervisor / Technician:** Record a draft visit on mobile viewport, submit visit to mark schedule slot `DONE`, log a fault without a price, link multiple visits to one work order, attach a photo/PDF.
- [ ] **Occupant Viewer (e.g., DHL / Honda):** Confirm login shows **only** assigned warehouse(s) and attempting another warehouse URL/export returns `404` / excludes unauthorized rows.
- [ ] **Auditor / Finance:** Review Approvals Inbox, Compliance Calendar (note `UNCONFIRMED` Jan/Jul rule), Append-only Audit Log, and Printable Register.

## Routine Maintenance Checklist
- **Daily:** Automated nightly backup (`./scripts/backup.sh NIGHTLY`) → verify `SUCCESS` and `restore_test_status = PASSED` on `/admin/backups`.
- **Weekly:** Review open Work Orders, overdue visits, and open Data Quality Flags.
- **Monthly:** Review Reports (`/reports`) and export monthly summary / chargeable statement.
- **Quarterly:** Confirm physical restore test on a separate host, rotate secrets if staff leave, review user role assignments.
- **Before Jan & Jul:** Verify licensed fire agency maintenance certificate status (`OQ-12`).
