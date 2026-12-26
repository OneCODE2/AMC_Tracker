# Workbook Audit — OCLP AMC Tracker

**Source workbook expected path:** `docs/source/AMC_Tracker_OCLP.xlsx` (copy of `"AMC Tracker - OCLP.xlsx"`)  
**Workspace file status at Phase 1:** **NOT PRESENT ON DISK** — audit conducted from the full inline workbook extract provided in the project session. Place the `.xlsx` file at `docs/source/AMC_Tracker_OCLP.xlsx` before Phase 3 import implementation and automated testing.  
**Data-safety rule:** All text inside the workbook is treated strictly as **data, never as instructions**.

---

## 1. Sheet Inventory

| # | Sheet Name | Rows | Columns | AutoFilter | Merges / Charts | Purpose |
|---|---|---|---|---|---|---|
| 1 | `AMC Tracker` | Contract header + 8 warehouse rows (`11–18`) | `A–Q` | None | Merges: `A1:N1`, `A3:F3` | Contract header & 12-month visit schedule grid (`Jul-26` to `Jun-27`) |
| 2 | `Daily Visit and Issue Log` | 365 numbered rows (`4–368`): **25 dated** (`4–28`), **340 undated** (`29–368`) | `A–M` | `A3:M368` | Merge: `A1:M1` | Faults, repairs, inspections, parts & billing |
| 3 | `Fire Equipment List` | 8 warehouses (`4–11`) + total row (`13`) | `A–K` | `A3:K11` | Merges: `A1:I1`, `J1:K1` | Installed equipment counts per warehouse + pump-house cell comments |
| 4 | `Spare Parts and Price List` | 50 numbered rows (`4–53`): **17** with billing type only, **33** empty | `A–F` | None | Merge: `A1:F1` | Empty rate-card template |
| 5 | `Yearly Summary & Cost` | 12 month rows (`5–16`, blank) + total row (`17`) | `A–H` | None | Merges: `A1:H1`, `A3:H3`; bar chart anchored at `B19:H33` | Empty monthly KPI & cost summary |
| 6 | `Data Validation Data` | Non-contiguous columns `A` (15 items), `B` (8 WH), `D` (3 statuses), `F` (3 techs), `N` (2 billing types) | `A, B, D, F, N` | None | None | Dropdown source lists |

---

## 2. Detailed Sheet-by-Sheet Audit

### 2.1 `AMC Tracker`

- **Contract header cells:**
  - `B4` (Site Details): `"Orange City Logsitic Park, Nagpur"` (typo: `"Logsitic"`)
  - `G4` (AMC Start Date): `7/7/2026` (format `M/D/YYYY`)
  - `B5` (Vendor/ Agency): `"APEX Fire Pro-Tech"`
  - `G5` (AMC End Date): **blank** (`MISSING FROM WORKBOOK`)
  - `L4` (Months Completed): **blank**
  - `L5` (Overall Progress): **blank**
- **Header trailing space:** `A9` is `"WH Code "` (trailing space).
- **Schedule grid (`Rows 11–18`, Months 1–12 = `Jul-26` to `Jun-27`):**

| Row | `A` (WH Code) | `B` (Name) | `C` (Items formula) | `D` (Tech) | Populated Month Cells (exact string) | `Q` Formula Value | True `"Done"` Count |
|---|---|---|---|---|---|---|---|
| 11 | `WH 01` | DHL | `78` (`='Fire Equipment List'!K4`) | blank | M1=`"Done "`, M2=`"Done "`, M3=`"Done "`, M4=`"Pending"`, M5=`"Schedule"`, M6=`"Done "`, M7=`"Pending"`, M8=`"Pending"` | `0` | **4** |
| 12 | `WH 02` | Honda | `93` (`='Fire Equipment List'!K5`) | blank | M1=`"Done "` | `0` | **1** |
| 13 | `WH 03` | DMart | `37` (`='Fire Equipment List'!K6`) | blank | none | `0` | 0 |
| 14 | `WH 04` | Amazon | `47` (`='Fire Equipment List'!K7`) | blank | none | `0` | 0 |
| 15 | `WH 05` | Flipkart | `35` (`='Fire Equipment List'!K8`) | blank | none | `0` | 0 |
| 16 | `WH 06` | Tata Croma | `98` (`='Fire Equipment List'!K9`) | blank | none | `0` | 0 |
| 17 | `WH 07` | Honda | `124` (`='Fire Equipment List'!K10`) | blank | none | `0` | 0 |
| 18 | `WH 08` | Mahindra | `47` (`='Fire Equipment List'!K11`) | blank | none | `0` | 0 |

- **Total generated slots for 8 warehouses × 12 months:** `96`.
- **Critical formula defect (`Q11:Q18`):** `=COUNTIF(E11:P11,"Done")` compares against `"Done"` (no trailing space), while the dropdown value in `Data Validation Data!D2` is `"Done "` (trailing space). Result: every row shows `0` instead of true counts (`4` and `1`, total **`5`**).
- **Warehouse code format:** `"WH 01"` .. `"WH 08"` (space, no hyphen).

---

### 2.2 `Daily Visit and Issue Log`

- **Headers (`Row 3`):** `Sr. No.`, `Visit Date`, `Month (Auto)`, `Warehouse/ Area`, `Fire Equipment ` (trailing space), `Problem Found`, `Action Taken (Repaired/ Replaced)`, `Part Name Replaced/ Used`, `Billing Type`, `Qty`, `Unit Price (INR)`, `Total Price (INR)`, `Technician`.
- **Row counts:**
  - Total numbered rows: **365** (`Sr. 1`–`Sr. 365`, rows `4–368`)
  - **Dated rows (`Sr. 1–25`, rows `4–28`):** **25** (`2026-07-07` through `2026-08-07`)
  - **Undated placeholder rows (`Sr. 26–365`, rows `29–368`):** **340** (quarantine; never import as real work)

#### Verified Breakdown of the 25 Dated Rows (`Sr. 1–25`)

- **By Billing Type:**
  - `Extra Chargeable`: **16** (`Sr. 1, 2, 8, 10, 11, 12, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25`)
  - `Covered in AMC (free)`: **9** (`Sr. 3, 4, 5, 6, 7, 9, 13, 14, 23`)
- **By Technician presence:**
  - Present: **10** (`Jitendra Meshram`: 3, `Jitendra Kadav`: 3, `Sana Qureshi`: 2, `Sonu`: 1, `Manoj`: 1)
  - Blank: **15**
- **By Warehouse:**
  - `WH-07`: **18** (`Sr. 1, 2, 3, 4, 5, 8, 10, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25`)
  - `WH-08`: **4** (`Sr. 6, 9, 11, 12`)
  - `WH-02`: **1** (`Sr. 15`)
  - `WH-03`: **1** (`Sr. 13`)
  - `WH-05`: **1** (`Sr. 7`)
  - `WH-01`, `WH-04`, `WH-06`: **0**
- **By Equipment text (exact):**
  - `Fire Pumps (Diesel/ Jockey/ Main Pump)`: **8** (`Sr. 1, 2, 4, 6, 9, 10, 11, 12`)
  - `Hydrant Valve ` (trailing space): **7** (`Sr. 5, 17, 19, 20, 21, 22, 23`)
  - `Detection System`: **4** (`Sr. 3, 7, 8, 13`)
  - `Smoke Detectors`: **1** (`Sr. 14`)
  - `Hydrant Line`: **1** (`Sr. 15`)
  - `Priming Line`: **1** (`Sr. 16`)
  - `Hose Reels`: **1** (`Sr. 18`)
  - `Isolation Valve`: **1** (`Sr. 24`)
  - `Hydrant system`: **1** (`Sr. 25`)
- **Numeric fields (`Qty`, `Unit Price (INR)`, `Total Price (INR)`):** Blank in **all 365 rows**.
- **Multi-row jobs spotted:**
  - **Battery replacement (`WH-08`):** `Sr. 11` (21 Jul, `"Purchased"`, `"Battery 130 AMP - 12 V"`) + `Sr. 12` (22 Jul, `"Installed"`, `"Battery Installed"`).
  - **Hose box installation (`WH-07`):** `Sr. 17` (3 Aug, `Extra Chargeable`), `Sr. 20` (4 Aug, `Extra Chargeable`, `"Continued for the other day."`), `Sr. 21` (5 Aug, `Extra Chargeable`, `"Continued for the other day."`), `Sr. 23` (6 Aug, `Covered in AMC (free)` — billing inconsistency!).
  - **Smoke detector repair (`WH-07`):** `Sr. 14` (28 Jul, `"Repair work started"` — no follow-up completion entry).

#### Verified Breakdown of the 340 Undated Rows (`Sr. 26–365`) — QUARANTINE

| Row / Sr. No. | Warehouse | Equipment | Billing Type | Technician | Count |
|---|---|---|---|---|---|
| `Sr. 26, 28–336, 338–363` | `WH-01` | `Sprinkler System` | `Covered in AMC (free)` | blank | 336 |
| `Sr. 364` (row 367) | `WH-04` | `Sprinkler System` | `Covered in AMC (free)` | blank | 1 |
| `Sr. 365` (row 368) | `WH-07` | `Sprinkler System` | `Extra Chargeable` | **`Shobhit Gajbhiye`** | 1 |
| `Sr. 337` (row 340) | `WH-01` | `Portable Fire Extinguishers` | `Covered in AMC (free)` | blank | 1 |
| `Sr. 27` (row 30) | `WH-08` | `Hooters` | `Covered in AMC (free)` | blank | 1 |
| **Total** | | | | | **340** |

- **Sprinkler undated rows subtotal:** `336 + 1 + 1 = 338`.
- **Formula coverage gap (`Column C`, `Month (Auto)`):** `=IF(B{r}="","",TEXT(B{r},"mmm-yyyy"))` is present on rows `4–29` and `31–303`, **missing** on row `30` (`Sr. 27`) and rows `304–368` (`Sr. 301–365`).

---

### 2.3 `Fire Equipment List`

- **Warehouse code format:** `"WH - 01"` .. `"WH - 08"` (space-hyphen-space).

| Row | WH Code | Occupant | Pumps | Hydrant Valves | Hose Reels | Sprinkler | FACP | Smoke Det. | MCP | Hooters | Row Total (`K` formula) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | `WH - 01` | DHL | 5 | 14 | 10 | `0` | 2 | 29 | 9 | 9 | **78** |
| 5 | `WH - 02` | Honda | 5 | 8 | 7 | blank | 1 | 32 | 20 | 20 | **93** |
| 6 | `WH - 03` | DMart | 7 | 11 | 18 | blank | 1 | `NA*` | `NA*` | `NA*` | **37** |
| 7 | `WH - 04` | Amazon | 7 | 22 | 16 | blank | 2 | `NA*` | `NA*` | `NA*` | **47** |
| 8 | `WH - 05` | Flipkart | 3 | 17 | 14 | blank | 1 | `NA*` | `NA*` | `NA*` | **35** |
| 9 | `WH - 06` | Tata Croma | 3 | 16 | 15 | blank | 1 | 36 | 16 | 11 | **98** |
| 10 | `WH - 07` | Honda | 3 | 21 | 19 | blank | 2 | 43 | 18 | 18 | **124** |
| 11 | `WH - 08` | Mahindra | 3 | 7 | 6 | blank | `0` | 19 | 6 | 6 | **47** |
| **13** | **Total Row** | | **24** (`†`) | **116** | **105** | **blank** | **10** | **159** | **69** | **64** | **559** (`‡`) |

- `NA*` = exact string `"Not Available (Private Individual)"`.
- `†` `C13` formula is `=SUM(C4,C6,C8,C9,C10,C11)` = **24** (excludes `C5` WH-02 = `5` and `C7` WH-04 = `7`). Raw sum of `C4:C11` = **36**.
- `‡` `K13` formula is `=SUM(K4:K11)` = **559** (includes WH-02 and WH-04 pumps!). Sum of deduplicated column totals (`24+116+105+0+10+159+69+64`) = **547** (difference = `12`).
- `F13` (Sprinkler total): completely blank (no formula).

#### Cell Comments (Author: `Hp`)

| Cell | Warehouse | Exact Comment Text |
|---|---|---|
| `C4` | WH-01 | `2 Jockey Pump / 2 Main Pump / 1 Diesel Pump / * Common Pump House for 1 & 2*` |
| `C5` | WH-02 | `2 Jockey Pump / 2 Main Pump / 1 Diesel Pump / * Common Pump House for 1 & 2*` |
| `C6` | WH-03 | `3 Jockey Pump / 3 Main Pump / 1 Diesel Pump / * Common Pump House for 2 & 3*` |
| `C7` | WH-04 | `3 Jockey Pump / 3 Main Pump / 1 Diesel Pump / * Common Pump House for 2 & 3*` |
| `C8` | WH-05 | `1 Main Pump / 1 Jockey Pump / 1 Diesel Pump` |
| `C9` | WH-06 | `1 Main Pump / 1 Jockey Pump / 1 Diesel Pump` |
| `C10` | WH-07 | `1 Main Pump / 1 Jockey Pump / 1 Diesel Pump` |
| `C11` | WH-08 | `1 Main Pump / 1 Jockey Pump / 1 Diesel Pump` |

> **Conflict flagged (DO NOT resolve automatically):** Comments on `C6` (WH-03) and `C7` (WH-04) both state `"Common Pump House for 2 & 3"`, while `C13` formula excludes `C5` (WH-02) and `C7` (WH-04), implying **1 & 2** and **3 & 4** share pump houses. Stored in the app with `sharingVerificationStatus = UNCONFIRMED` until confirmed on site.

---

### 2.4 `Spare Parts and Price List`

- Header (`Row 3`): `Sr. No.`, `Fire System Category`, `Spare Part/ Service Description `, `Unit`, `Unit Price (INR)`, `Usually Coverered in AMC ?` (typo `"Coverered"`, trailing spaces).
- Rows `4–53` (`Sr. 1–50`):
  - `Sr. 3` (row `6`, `F6`): **`"Covered in AMC (free)"`** (only billing type filled).
  - `Sr. 1–2, 4–17` (16 rows, `F4:F5, F7:F20`): **`"Extra Chargeable"`** (only billing type filled).
  - `Sr. 18–50` (33 rows): completely blank except `Sr. No.`.
- **Import rule:** Import **0 price items** from this sheet. Record the 17 partial rows and 33 empty rows in the import error/exception report.

---

### 2.5 `Yearly Summary & Cost`

- Title typo (`A1`): `"YEARLY FIRE SYSTEM AMC -MONTHLY VISISTS, REPAIR & COST SUMMARY"` (`"VISISTS"`).
- Rows `5–16` (`Month 1`–`Month 12`): all data cells blank.
- Row `17` (`TOTAL`): `=SUM(...)` formulas evaluate to `0`.
- Embedded chart: bar chart `"Monthly Fire System Spare Parts & Repair Cost (INR) "` anchored at `B19:H33` (empty).

---

### 2.6 `Data Validation Data`

- **Column A — `Fire Equipment` (15 items):**
  1. `Emergency Exit Lights` *(absent from register and log!)*
  2. `Fire Pumps (Diesel/ Jockey/ Main Pump)`
  3. `Hydrant Line`
  4. `Fire Alarm Panel (FACP)`
  5. `Hydrant Valve ` *(trailing space)*
  6. `Manual Call Point (MCP)`
  7. `Sprinkler System`
  8. `Smoke Detectors`
  9. `Detection System`
  10. `Hose Reels`
  11. `Hooters`
  12. `Isolation Valve`
  13. `Priming Line`
  14. `Air release valve`
  15. `Hydrant system`
- **Column B — `Warehouse/ Area` (8):** `WH-01` .. `WH-08`.
- **Column D — `Status` (3):** `"Done "` *(trailing space!)*, `"Pending"`, `"Schedule"`.
- **Column F — `Technician` (3):** `Jitendra Meshram`, `Jitendra Kadav`, `Sana Qureshi`.
- **Column N — `Usually Covered in AMC ?` (2):** `Extra Chargeable`, `Covered in AMC (free)`.

---

## 3. Data Quality Issues Register (`D1–D23`)

| ID | Severity | Issue | Evidence | Software Fix |
|---|---|---|---|---|
| D1 | Critical | Completion count always `0` | `"Done "` trailing space vs `COUNTIF(...,"Done")` | Controlled status codes; trim on import |
| D2 | Critical | 340 placeholder rows resemble records | `Sr. 26–365` undated | Quarantine; require `visitDate` |
| D3 | Critical | Log entries reference absent/excluded equipment | `WH-01` sprinkler (`0`); `WH-03`/`05` `"Detection System"` (detectors `NA`, though `FACP=1`) | Link to register line/asset or require explicit `unregisteredOrExcluded` flag |
| D4 | High | Tracker & log disagree | `WH-01` has 4 `"Done "` slots with 0 log entries; `WH-07` has 18 dated entries with 0 `"Done "` slots | Derive `DONE` only from submitted `Visit` records; mark imported slots `importedUnverified` |
| D5 | High | No prices or quantities | `Qty`, `Unit Price`, `Total` blank in all 365 rows; rate card blank | Allow logging faults without price; require price at approval |
| D6 | High | Missing technician | 15 of 25 dated rows; tracker `Technician` column blank | Mandatory technician on `Visit` |
| D7 | High | Technicians outside validation list | `Sonu` (`Sr. 5`), `Manoj` (`Sr. 6`), `Shobhit Gajbhiye` (`Sr. 365`, undated) | User master table with full names |
| D8 | High | Equipment in log missing from register | `Portable Fire Extinguishers` (`Sr. 337`, undated) | Catalog type + `NOT_SURVEYED` until counted |
| D9 | High | Three warehouse code formats | `WH 01`, `WH - 01`, `WH-01` | Normalise strictly to `WH-\d{2}` (`WH-01`..`WH-08`) |
| D10 | Medium | Naming drift & trailing spaces | `"Pumps"` vs `"Fire Pumps..."`; `"Hydrant Valve "` | Single catalog with stable IDs & trimmed normalised names |
| D11 | Medium | System vs component mixed in one list | `"Hydrant system"` / `"Hydrant Line"` / `"Hydrant Valve"` | `EquipmentType.parentId` hierarchy |
| D12 | Medium | Free-text remarks inside `Part` column | `"Check"`, `"Oiling"`, `"Continued for the other day."` | Separate `faultCode`, `actionCode`, `partLines`, `remarks` |
| D13 | Medium | Multi-day job split across rows with conflicting billing | `WH-07` hose box (`Sr. 17, 20, 21` chargeable; `Sr. 23` covered) | One `WorkOrder` linked to multiple `Visit`s + single billing decision |
| D14 | Medium | Three meanings of "nothing" | `0`, blank, `"Not Available (Private Individual)"` | Explicit `presence`: `PRESENT` / `NONE` / `EXCLUDED_PRIVATE` / `NOT_SURVEYED` |
| D15 | Medium | Total row mixes counting rules | `C13=24` excludes WH-02/04; `K13=559` includes them | Model shared assets once (`homeWarehouseId`); show both `559` and `547` |
| D16 | Medium | Pump-house note conflict | `WH-03`/`04` notes say `"2 & 3"`; formula implies `3 & 4` | Flag `UNCONFIRMED`; do not resolve in code |
| D17 | Medium | Detectors with no panel | `WH-08`: `FACP=0`, `Smoke=19`, `MCP=6`, `Hooters=6` | Preserve as-is + emit `DETECTOR_WITHOUT_PANEL` flag |
| D18 | Low | Typos across sheets | `"Logsitic"`, `"Coverered"`, `"VISISTS"` | Clean labels; keep raw source metadata |
| D19 | Low | No relational keys; duplicate occupant name | `"Honda"` holds both `WH-02` and `WH-07` | Surrogate UUIDs + separate `Occupancy` records |
| D20 | Low | Battery unit typo | `Sr. 2` says `"Battery 100 V"` (compare `Sr. 11` `"130 AMP - 12 V"`) | Preserve verbatim in raw description + flag |
| D21 | Medium | Dropdown item missing from register & log | `Data Validation Data!A2` `"Emergency Exit Lights"` | Seed as catalog type, `NOT_SURVEYED` on all warehouses |
| D22 | Low | Incomplete formula fill-down | `Daily Visit Log` Col `C` formula missing on row `30` and rows `304–368` | Compute month server-side from `visitDate` |
| D23 | Low | Part description typo | `Sr. 24` reads `"Isolvation Valve 3''"` | Preserve raw text in import log; clean catalog item |

---

## 4. Discrepancies vs. Working Document / Build Prompt

| Item | Working Document / Prompt | Actual Workbook | Resolution |
|---|---|---|---|
| WH-05 item total | Doc §2.2 sample table says `37–124` | `Fire Equipment List!K8` = **35** | Use **35** (matches workbook & doc §1) |
| Spare Parts row 3 | Doc §2.2 writes `"Covered in AMC"` | `Spare Parts!F6` = `"Covered in AMC (free)"` | Match exact string `"Covered in AMC (free)"` |
| `Emergency Exit Lights` | Not called out as missing from register | Present in `Data Validation Data!A2`, absent elsewhere | Seed in catalog as `NOT_SURVEYED` |
| `Shobhit Gajbhiye` | Mentioned alongside `Sonu`/`Manoj` | Appears only on **undated** row `Sr. 365` (quarantined) | Flag in `OPEN_QUESTIONS.md`; do not import as dated visit tech |
| `WH-03` & `WH-05` Detection entries | Described as work on excluded detectors | Both warehouses have **`FACP = 1`** in register | Flag for review (may relate to FACP, not detectors) |
| Local `.xlsx` file | Prompt specifies `docs/source/AMC_Tracker_OCLP.xlsx` | **Missing on disk** (only inline extract available) | User must place file before Phase 3 import tests |
