# Entity-Relationship Diagram (Release 1)

Aligned 1:1 with [DATA_MODEL.md](file:///Users/growthjockey/Test/AMC_Tracker/docs/DATA_MODEL.md). Split into three clean diagrams for readability.

## 1. Organisation, Identity & RBAC

```mermaid
erDiagram
    COMPANY ||--|| COMPANY_SETTINGS : configures
    COMPANY ||--o{ SITE : owns
    SITE ||--o{ WAREHOUSE : contains
    WAREHOUSE ||--o{ OCCUPANCY : "occupancy history"
    COMPANY ||--o{ USER : employs
    COMPANY ||--o{ ROLE : defines
    ROLE ||--o{ ROLE_PERMISSION : grants
    PERMISSION ||--o{ ROLE_PERMISSION : assigned_to
    USER ||--o{ ROLE_ASSIGNMENT : holds
    ROLE ||--o{ ROLE_ASSIGNMENT : typed_by
    SITE ||--o{ ROLE_ASSIGNMENT : "optional scope"
    WAREHOUSE ||--o{ ROLE_ASSIGNMENT : "optional scope"
    EQUIPMENT_CATEGORY ||--o{ ROLE_ASSIGNMENT : "optional scope"
```

## 2. Catalog, Rate Card, Warehouse Equipment Registers & Shared Assets

```mermaid
erDiagram
    COMPANY ||--o{ EQUIPMENT_CATEGORY : owns
    COMPANY ||--o{ UNIT_OF_MEASURE : defines
    EQUIPMENT_CATEGORY ||--o{ EQUIPMENT_TYPE : classifies
    EQUIPMENT_TYPE ||--o{ EQUIPMENT_TYPE : "parent system"
    WAREHOUSE ||--o{ EQUIPMENT_TYPE : "optional local owner"
    UNIT_OF_MEASURE ||--o{ EQUIPMENT_TYPE : measures

    EQUIPMENT_CATEGORY ||--o{ ITEM : groups
    UNIT_OF_MEASURE ||--o{ ITEM : measures
    ITEM ||--o{ RATE_CARD_ENTRY : priced_by
    VENDOR ||--o{ RATE_CARD_ENTRY : quotes

    WAREHOUSE ||--o{ EQUIPMENT_LIST_VERSION : versions
    EQUIPMENT_LIST_VERSION ||--o{ EQUIPMENT_LIST_LINE : contains
    EQUIPMENT_TYPE ||--o{ EQUIPMENT_LIST_LINE : specifies
    WAREHOUSE ||--o{ WAREHOUSE_TYPE_OVERRIDE : customizes
    EQUIPMENT_TYPE ||--o{ WAREHOUSE_TYPE_OVERRIDE : overridden_by

    EQUIPMENT_LIST_LINE ||--o{ ASSET : tracks
    EQUIPMENT_TYPE ||--o{ ASSET : types
    WAREHOUSE ||--o{ ASSET : "home_warehouse (counted once)"
    ASSET ||--o{ ASSET_WAREHOUSE : serves
    WAREHOUSE ||--o{ ASSET_WAREHOUSE : served_by
```

## 3. AMC Contracts, Schedule, Visits, Work Orders, Compliance & Platform

```mermaid
erDiagram
    COMPANY ||--o{ VENDOR : contracts
    VENDOR ||--o{ AMC_CONTRACT : delivers
    SITE ||--o{ AMC_CONTRACT : covered_by
    AMC_CONTRACT ||--o{ CONTRACT_WAREHOUSE : scopes
    WAREHOUSE ||--o{ CONTRACT_WAREHOUSE : included_in
    CONTRACT_WAREHOUSE ||--o{ SCHEDULE_SLOT : "12 monthly slots"

    SCHEDULE_SLOT ||--o{ VISIT : fulfilled_by
    WAREHOUSE ||--o{ VISIT : hosts
    USER ||--o{ VISIT : technician

    WAREHOUSE ||--o{ WORK_ORDER : logs
    EQUIPMENT_LIST_LINE ||--o{ WORK_ORDER : "optional ref"
    ASSET ||--o{ WORK_ORDER : "optional ref"
    VISIT ||--o{ WORK_ORDER_VISIT : links
    WORK_ORDER ||--o{ WORK_ORDER_VISIT : spans
    WORK_ORDER ||--o{ WORK_ORDER_LINE : itemizes
    ITEM ||--o{ WORK_ORDER_LINE : "optional ref"

    VISIT ||--o{ INSPECTION : records
    INSPECTION ||--o{ INSPECTION_ITEM : checks
    INSPECTION_ITEM ||--o| WORK_ORDER : raises

    COMPLIANCE_RULE ||--o{ COMPLIANCE_ITEM : generates
    SITE ||--o{ COMPLIANCE_ITEM : tracks
    WAREHOUSE ||--o{ COMPLIANCE_ITEM : "optional scope"
    WAREHOUSE ||--o{ INCIDENT : reports

    IMPORT_JOB ||--o{ IMPORT_ROW_ERROR : logs
    IMPORT_JOB ||--o{ QUARANTINED_RECORD : isolates
    COMPANY ||--o{ AUDIT_LOG : records
    COMPANY ||--o{ ATTACHMENT : stores
    COMPANY ||--o{ DATA_QUALITY_FLAG : flags
```
