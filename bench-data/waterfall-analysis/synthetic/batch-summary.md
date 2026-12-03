rows 40; distinct check values per entries: entry:622 m0,m1,m2:622,811,301

### worker entry batch

| side       | n   | cold ms med (min-max) | cold/main med (min-max)  | warm ms med (min-max) | warm/main med | local ms med | cold fetches med | warm fetches med |
| ---------- | --- | --------------------- | ------------------------ | --------------------- | ------------- | ------------ | ---------------- | ---------------- |
| main-batch | 5   | 2203 (2039-2311)      | NaN (Infinity--Infinity) | 295 (277-315)         | NaN           | 81           | 2745             | 2745             |
| p1-batch   | 5   | 774 (678-847)         | NaN (Infinity--Infinity) | 163 (148-188)         | NaN           | 83           | 1582             | 1559             |

### worker m0,m1,m2 batch

| side       | n   | cold ms med (min-max) | cold/main med (min-max)  | warm ms med (min-max) | warm/main med | local ms med | cold fetches med | warm fetches med |
| ---------- | --- | --------------------- | ------------------------ | --------------------- | ------------- | ------------ | ---------------- | ---------------- |
| main-batch | 5   | 1782 (1455-1964)      | NaN (Infinity--Infinity) | 268 (221-279)         | NaN           | 77           | 2655             | 2656             |
| p1-batch   | 5   | 767 (710-794)         | NaN (Infinity--Infinity) | 154 (128-206)         | NaN           | 78           | 1550             | 1523             |

### worker entry

| side | n   | cold ms med (min-max) | cold/main med (min-max) | warm ms med (min-max) | warm/main med | local ms med | cold fetches med | warm fetches med |
| ---- | --- | --------------------- | ----------------------- | --------------------- | ------------- | ------------ | ---------------- | ---------------- |
| p1   | 5   | 808 (725-837)         | 0.429 (0.351-0.483)     | 165 (138-206)         | 0.589         | 82           | 1584             | 1559             |
| main | 5   | 1885 (1645-2187)      | 1.000 (1.000-1.000)     | 273 (238-288)         | 1.000         | 81           | 2745             | 2745             |

### worker m0,m1,m2

| side | n   | cold ms med (min-max) | cold/main med (min-max) | warm ms med (min-max) | warm/main med | local ms med | cold fetches med | warm fetches med |
| ---- | --- | --------------------- | ----------------------- | --------------------- | ------------- | ------------ | ---------------- | ---------------- |
| p1   | 5   | 779 (649-806)         | 0.445 (0.431-0.503)     | 144 (129-145)         | 0.639         | 82           | 1560             | 1522             |
| main | 5   | 1602 (1459-1807)      | 1.000 (1.000-1.000)     | 224 (207-230)         | 1.000         | 84           | 2654             | 2652             |
