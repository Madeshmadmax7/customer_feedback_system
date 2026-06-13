# Dataset Schema Audit Report

**Audit Date**: 2026-06-13 15:50  
**Source Dataset File**: `data\raw\customer_feedback_raw.csv`  
**Initial Dimensions**: 1382 rows, 5 columns  

---

## 1. Schema & Column Mappings
The pipeline automatically audited the schema and mapped columns to the internal processing format:

| Raw Column Name | Mapped Standard Name | Status |
| :--- | :---: | :--- |
| `id` | `id` | Mapped successfully |
| `timestamp` | `timestamp` | Mapped successfully |
| `source` | `source` | Mapped successfully |
| `rating` | `rating` | Mapped successfully |
| `feedback_text` | `feedback_text` | Mapped successfully |

---

## 2. Null Value Profiling
Null counts for the mapped processing columns prior to sanitization:
- **`feedback_text`**: 0 missing entries (0.0%)
- **`rating`**: 0 missing entries (0.0%)
- **`timestamp`**: 179 missing entries (13.0%)
- **`source`**: 0 missing entries (0.0%)
- **`id`**: 0 missing entries (0.0%)

---

## 3. Heuristic Auto-Detection Execution
- **Text Feedback Column**: Detected via candidate matching or longest average string density.
- **Timestamp Parsing**: ISO 8601 standardized and fallback parsing applied for irregular datetime structures.
- **Rating Fields**: Standardized to string tokens `1-5` and empty placeholders.
