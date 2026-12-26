# Open Questions & Assumptions Register

Every item missing from the workbook is labeled `MISSING FROM WORKBOOK`. Every inference is labeled `ASSUMPTION`. Nothing here is hardcoded into application logic; each default can be updated through configuration or UI data records.

---

## Top 5 Priority Questions for the First Business Meeting

1. **System owner (`OQ-01`):** Is this software for the park operator (customer of the AMC) or for APEX Fire Pro-Tech (vendor serving multiple customers)?
2. **January 2027 certificate (`OQ-12`):** Does the Maharashtra Fire Prevention and Life Safety Measures Act semi-annual maintenance certificate apply to Orange City Logistic Park, who holds the July 2026 certificate, and who files January 2027?
3. **Unrecorded visits (`OQ-14`):** The tracker marks only 5 visits done across Jul–Dec 2026 and the daily log stops on 7 August 2026. Did later visits happen, and where are the signed sheets?
4. **Excluded detection systems (`OQ-05`):** What does `"Not Available (Private Individual)"` mean at `WH-03`, `WH-04`, and `WH-05`? Who maintains those detectors/MCP/hooters, and were dated entries `Sr. 7` and `Sr. 13` performed on the `FACP`?
5. **Rate card & approval (`OQ-10`, `OQ-11`):** Can APEX supply descriptions, units, and prices for the 50 rate-card rows? Who approves chargeable work, with what spend limit, and who pays (park or occupant)?

---

## Complete Register (`OQ-01` – `OQ-16`)

| ID | Label | Status | Question | Default Used | How to Change It |
|---|---|---|---|---|---|
| `OQ-01` | `ASSUMPTION` | Open | Who owns the system: Park Operator (single/multi-site) or APEX Fire Pro-Tech (multi-customer)? | Park Operator (`Company`: `"Orange City Logistic Park (Operator - TBD)"`); APEX seeded as `Vendor` | Edit Company name in Settings; schema supports multiple companies |
| `OQ-02` | `ASSUMPTION` | Open | Where do Vendor Supervisor and Warehouse Occupant fit in the 7 roles? | Vendor Supervisor → `Inspector/Technician` + work-order management permissions; Occupant → `Auditor/Viewer` scoped to own warehouse(s) | Update `Role`, `RolePermission`, and `RoleAssignment` in Admin UI |
| `OQ-03` | `MISSING FROM WORKBOOK` | Open | Exact AMC contract end date, annual fee, visit frequency, breakdown SLA, penalties | End date = `2027-07-06` (12 months from `2026-07-07`); fee = `null`; frequency = 1 visit/warehouse/month; SLA = `null` | Edit Contract record in UI |
| `OQ-04` | `MISSING FROM WORKBOOK` | Open | Which warehouses share each pump house? `WH-03`/`04` notes say `"2 & 3"` while formula excludes `WH-02` & `WH-04` | Store **559** (as listed) AND **547** (deduplicated view) with `sharingVerificationStatus = UNCONFIRMED` on shared pump assets | Verify on site; edit `AssetWarehouse` links and mark `CONFIRMED` |
| `OQ-05` | `ASSUMPTION` | Open | Meaning of `"Not Available (Private Individual)"` at `WH-03`, `04`, `05` for Smoke Detectors, MCP, Hooters | `presence = EXCLUDED_PRIVATE`, `quantity = NULL`; excluded from checklists; logged work flagged `unregisteredOrExcluded` | Publish new `EquipmentListVersion` for the warehouse |
| `OQ-06` | `MISSING FROM WORKBOOK` | Open | Are sprinklers installed at `WH-02`–`08` (blank in workbook)? `WH-01` shows `0`. | `WH-01` = `NONE` (`qty = 0`); `WH-02`–`08` = `NOT_SURVEYED` (`qty = NULL`) | Survey and publish new `EquipmentListVersion` |
| `OQ-07` | `MISSING FROM WORKBOOK` | Open | Why does `WH-08` have 19 smoke detectors, 6 MCP, 6 hooters, and `0` FACP? | Preserve `FACP = NONE (0)` and create `DataQualityFlag` (`DETECTOR_WITHOUT_PANEL`) | Update list version or link shared FACP asset |
| `OQ-08` | `MISSING FROM WORKBOOK` | Open | Counts, types, capacities, and refill dates for `Portable Fire Extinguishers` and `Emergency Exit Lights` | Seed both as catalog types; mark `NOT_SURVEYED` across all 8 warehouses; quarantine undated row `Sr. 337` | Survey and add lines via Equipment List Editor |
| `OQ-09` | `MISSING FROM WORKBOOK` | Open | Full names, contact details, and employment status of `Sonu`, `Manoj`, and `Shobhit Gajbhiye` | `Sonu` (`Sr. 5`) & `Manoj` (`Sr. 6`) recorded as unverified technician references on dated visits; `Shobhit Gajbhiye` noted only from quarantined row `Sr. 365` | Create full `User` records and link historical visits in Admin UI |
| `OQ-10` | `MISSING FROM WORKBOOK` | Open | All 50 Spare Parts rows lack description, unit, price, and tax; all 365 log rows lack qty and price | Import **0** price items; report 17 partial rows (16 `Extra Chargeable`, 1 `Covered in AMC (free)`) + 33 blank rows; keep `unitPrice = null` on historical work orders | Populate Rate Card via UI or Excel import |
| `OQ-11` | `MISSING FROM WORKBOOK` | Open | Who approves chargeable work, what spending limits apply, and who pays extras (park vs. occupant)? | `requireApprovalForChargeable = true` in `CompanySettings`; `Warehouse Manager` approves; no spend limit; `payerType = UNSPECIFIED` | Update `CompanySettings` and `RolePermission` in UI |
| `OQ-12` | `MISSING FROM WORKBOOK` | Open | Does Maharashtra Fire Act semi-annual certificate (Jan & Jul) legally apply to this site, and who files it? | Seed configurable semi-annual rule (Jan & Jul; reminders at 60/30/7 days) with `verificationStatus = UNCONFIRMED` | Edit Compliance Rule after legal/safety confirmation |
| `OQ-13` | `MISSING FROM WORKBOOK` | Open | Do `WH-02` and `WH-07` (both `"Honda"`) share contacts, billing, or reporting? | Separate `Warehouse` and `Occupancy` records for each | Assign same occupant `User` to both warehouses if shared |
| `OQ-14` | `MISSING FROM WORKBOOK` | Open | Meaning of `"Pending"` / `"Schedule"`; why `WH-01` marks Dec `"Done "` while Oct is `"Pending"` and Nov is `"Schedule"` | Map trimmed statuses verbatim (`DONE`, `PENDING`, `SCHEDULED`), set `importedUnverified = true`, emit `DONE_WITHOUT_VISIT_LOG` flag | Reconcile against signed visit sheets and submit visits |
| `OQ-15` | `ASSUMPTION` | Open | Does the business hold spare-part stock on site? | **No** — Release 2 Inventory is out of scope until explicitly confirmed | Approve separate Release 2 plan if stock is held |
| `OQ-16` | `MISSING FROM WORKBOOK` | Open | Exact spelling of site name (`"Logsitic"` in workbook vs. `"Logistic"` in working doc) | Use `"Orange City Logistic Park, Nagpur"` and retain raw workbook string in import metadata | Edit Site name in UI |

---

## Additional Operational Gaps (`MISSING FROM WORKBOOK`)

- **Organisation:** Company legal name, GST/address, site address, user emails/phones, occupant contacts.
- **Equipment details:** Serial numbers, asset tags, make, model, capacity, floor/zone location, installation dates, condition ratings.
- **Fire items:** Extinguisher counts/types, sprinkler counts, emergency exit light counts, isolation/air-release valve counts, water tank capacity.
- **Commercial:** Tax/GST rules, quotations, purchase orders, invoices, approval history.
- **Compliance:** Fire agency license number, prior certificates (July 2026), hydro-test dates, refill dates.
- **Evidence:** Visit photos, technician/occupant signatures, visit start/end times.
- **Events:** Fire incidents, false alarms, safety drills, safety audits.
- **Currency (`ASSUMPTION`):** INR (₹).
- **Audit retention (`ASSUMPTION`):** 7 years, append-only.
- **Alert offsets (`ASSUMPTION`):** 60, 30, and 7 days before due date.
