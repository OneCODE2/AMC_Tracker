# Acceptance Tests Status Matrix (Release 1)

| ID | Acceptance Criterion | Verification Test / Evidence | Status |
|---|---|---|---|
| `AT-1` | Workbook import loads 8 warehouses, quarantines 340 undated rows, accepts 25 dated rows | `tests/unit/oclp-parser.test.ts` & `tests/integration/oclp-import.test.ts` | **PASS** |
| `AT-2` | Done slots = 5; generated slots = 96 (8 × 12) | `oclp-parser.test.ts`, `oclp-import.test.ts`, real DB `OCLP` count | **PASS** |
| `AT-3` | Equipment total shows 559 as listed and 547 with shared pumps counted once | `oclp-parser.test.ts`, `/compare` page & API | **PASS** |
| `AT-4` | WH-05 shows smoke detectors as `EXCLUDED_PRIVATE` and omits them from technician checklist | `oclp-parser.test.ts` (`buildChecklistFromLines`) | **PASS** |
| `AT-5` | Editing WH-07's list leaves WH-08 unchanged | `tests/integration/oclp-import.test.ts` | **PASS** |
| `AT-6` | New category & warehouse-only type can be added with no code change | `tests/integration/oclp-import.test.ts` + `/catalog` UI | **PASS** |
| `AT-7` | WH-01 user cannot read WH-02 data via page, API, export, or file URL (`404`) | `tests/unit/rbac.test.ts`, `tests/integration/phase5-compliance.test.ts`, live HTTP smoke test | **PASS** |
| `AT-8` | Fault saves without price; approval without price rejected (`422`); no self-approval | `tests/unit/work-orders.test.ts` & `tests/integration/phase4-workflow.test.ts` | **PASS** |
| `AT-9` | Importing same file twice creates zero duplicates | `scripts/import-oclp.ts` (executed 2× on real DB) & `oclp-import.test.ts` | **PASS** |
| `AT-10` | Backup restores into empty DB and record counts match | `./scripts/backup.sh MANUAL` (`counts match (4,19,193,53,160,19)`, `PASSED`) | **PASS** |
