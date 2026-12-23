# Line Defect Map: Viewer

หน้าเว็บสำหรับดูปัญหา Defect สาเหตุ และมาตรการแก้ไข ของสาย GI และ PK-CR (ดูอย่างเดียว ไม่ต้องมีบัญชี)

- เว็บเผยแพร่ด้วย GitHub Pages จาก branch `main` โฟลเดอร์ root
- ข้อมูลทั้งหมดอยู่ใน `data.json` ห้ามแก้ด้วยมือ
- เมื่อกด Approve / Finalize ในหน้า Admin ระบบจะรัน `tools/update.cjs` กับไฟล์ล่าสุด แล้ว commit `data.json` ให้

คำแปลจีนที่ระบบแปลตอนรันอยู่ในไฟล์ `*_zh.json` ข้างไฟล์ LATEST ใน Drive ส่งเข้าด้วย `--zh <file>` หน้าภาษาจีนแสดงเป็นสีแดง

```
node tools/update.cjs gi <file.xlsx> --file "<ชื่อไฟล์ต้นฉบับ>" --final "GI_Defect_LATEST_<date_time>.xlsx" --at <ISO time>
node tools/update.cjs pkcr <file.xlsx> --file "<ชื่อไฟล์ต้นฉบับ>" --final "PK-CR_Defect_LATEST_<date_time>.xlsx" --at <ISO time>
```
